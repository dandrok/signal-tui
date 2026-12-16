import type { ConversationId } from "../../domain/types";

/** How long before active typing re-emits STARTED so peers do not let our indicator expire. */
export const TYPING_REFRESH_MS = 6_000;
const DEFAULT_STOP_TIMEOUT_MS = 500;

export interface OutgoingTypingDeps {
	readonly now: () => number;
	readonly send: (conversationId: ConversationId, isTyping: boolean) => Promise<void>;
	readonly record: (error: unknown) => void;
	/** Max wait on shutdown before abandoning a hung typing RPC. */
	readonly stopTimeoutMs?: number;
}

export interface OutgoingTyping {
	/** Sends STARTED (throttled within `TYPING_REFRESH_MS`) or clears an active indicator with STOP. */
	readonly update: (conversationId: ConversationId, isTyping: boolean) => Promise<void>;
	/**
	 * Clears active state while a send is in flight so post-submit draft resets omit STOP,
	 * then emits a best-effort STOP if that send fails and typing did not resume in the meantime.
	 */
	readonly clearSent: (conversationId: ConversationId) => (succeeded: boolean) => Promise<void>;
	/** Sends a best-effort STOP for active or pending-send threads, bounded by `stopTimeoutMs`. */
	readonly stopAll: () => Promise<void>;
}

/**
 * Throttles outgoing typing notifications without blocking the session write queue or throwing
 * transient protocol errors back into the UI composer.
 */
export function createOutgoingTyping(deps: OutgoingTypingDeps): OutgoingTyping {
	const stopTimeoutMs = deps.stopTimeoutMs ?? DEFAULT_STOP_TIMEOUT_MS;
	let active: { conversationId: ConversationId; lastSentAt: number } | null = null;
	let generation = 0;
	let nextSendToken = 0;
	const pendingSends = new Map<number, ConversationId>();
	let tail: Promise<void> = Promise.resolve();

	const emit = async (conversationId: ConversationId, isTyping: boolean): Promise<void> => {
		try {
			await deps.send(conversationId, isTyping);
		} catch (error) {
			deps.record(error instanceof Error ? `typing: ${error.message}` : String(error));
		}
	};

	const enqueue = (work: () => Promise<void>): Promise<void> => {
		const run = tail.then(work);
		tail = run.catch(() => undefined);
		return run;
	};

	const withDeadline = async (work: Promise<void>): Promise<void> => {
		if (stopTimeoutMs <= 0) {
			await work;
			return;
		}
		let timer: ReturnType<typeof setTimeout> | undefined;
		const timeout = new Promise<void>((resolve) => {
			timer = setTimeout(resolve, stopTimeoutMs);
		});
		try {
			await Promise.race([work, timeout]);
		} finally {
			if (timer !== undefined) {
				clearTimeout(timer);
			}
		}
	};

	return {
		update: async (conversationId, isTyping) => {
			if (!isTyping) {
				if (active === null || active.conversationId !== conversationId) {
					return;
				}
				active = null;
				generation += 1;
				await enqueue(() => emit(conversationId, false));
				return;
			}
			const timestamp = deps.now();
			if (active !== null && active.conversationId === conversationId) {
				if (timestamp - active.lastSentAt < TYPING_REFRESH_MS) {
					return;
				}
				active = { conversationId, lastSentAt: timestamp };
				generation += 1;
				const claimed = generation;
				await enqueue(async () => {
					if (generation === claimed) {
						await emit(conversationId, true);
					}
				});
				return;
			}
			const previous = active?.conversationId ?? null;
			active = { conversationId, lastSentAt: timestamp };
			generation += 1;
			const claimed = generation;
			await enqueue(async () => {
				if (previous !== null) {
					await emit(previous, false);
				}
				if (generation === claimed) {
					await emit(conversationId, true);
				}
			});
		},
		clearSent: (conversationId) => {
			const hadActive = active?.conversationId === conversationId;
			let token: number | null = null;
			if (hadActive) {
				active = null;
				generation += 1;
				token = ++nextSendToken;
				pendingSends.set(token, conversationId);
			}
			return async (succeeded: boolean): Promise<void> => {
				if (token === null || !pendingSends.delete(token) || succeeded) {
					return;
				}
				await enqueue(async () => {
					if (active?.conversationId === conversationId) {
						return;
					}
					await emit(conversationId, false);
				});
			};
		},
		stopAll: async () => {
			const targets = new Set(pendingSends.values());
			pendingSends.clear();
			if (active !== null) {
				targets.add(active.conversationId);
				active = null;
				generation += 1;
			}
			await withDeadline(
				enqueue(async () => {
					for (const target of targets) {
						await emit(target, false);
					}
				}),
			);
		},
	};
}
