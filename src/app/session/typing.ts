import type { ConversationId } from "../../domain/types";

/**
 * Who is writing, right now — the one piece of session state that must never reach the cache.
 *
 * A typing notice is an assertion about the present, and a present that has passed is not worth
 * keeping: a client that stored it would open tomorrow showing someone composing a message they
 * sent last night. So this is a map and a deadline per entry, kept in memory, dropped on stop,
 * and swept by the clock the session already has.
 *
 * The TTL exists because the wire has no "gave up" message: a client that walks away mid-sentence
 * sends STARTED and then nothing, and the notice has to fade on its own. Signal's own clients
 * treat a typing notice as good for about ten seconds; eight leaves room for a slow envelope
 * without leaving a stale line on screen.
 */

export const TYPING_TTL_MS = 8_000;

export interface TypingNotice {
	readonly conversationId: ConversationId;
	readonly author: string;
	readonly isTyping: boolean;
}

export interface TypingState {
	/** Applies a notice and answers whether anything visible changed. */
	readonly apply: (notice: TypingNotice) => boolean;
	/** Who is writing in that conversation right now, or null. Forgets what expired. */
	readonly authorIn: (conversationId: ConversationId) => string | null;
}

export function createTyping(now: () => number): TypingState {
	const untilByConversation = new Map<ConversationId, { author: string; until: number }>();

	const live = (conversationId: ConversationId): { author: string; until: number } | undefined => {
		const entry = untilByConversation.get(conversationId);
		if (entry === undefined) {
			return undefined;
		}
		if (entry.until <= now()) {
			untilByConversation.delete(conversationId);
			return undefined;
		}
		return entry;
	};

	return {
		apply: (notice) => {
			const current = live(notice.conversationId);
			if (!notice.isTyping) {
				// STOPPED is only news when something was showing; otherwise every keystroke
				// that ended would redraw the pane for nothing.
				if (current === undefined) {
					return false;
				}
				untilByConversation.delete(notice.conversationId);
				return true;
			}
			const until = now() + TYPING_TTL_MS;
			// The label can change mid-sentence only if the envelope's name did; either way a
			// second STARTED is a redraw only when it says something different.
			const changed = current === undefined || current.author !== notice.author;
			untilByConversation.set(notice.conversationId, { author: notice.author, until });
			return changed;
		},
		authorIn: (conversationId) => live(conversationId)?.author ?? null,
	};
}

/** How long before active typing re-emits STARTED so peers do not let our indicator expire. */
export const TYPING_REFRESH_MS = 6_000;

export interface OutgoingTypingDeps {
	readonly now: () => number;
	readonly send: (conversationId: ConversationId, isTyping: boolean) => Promise<void>;
	readonly record: (error: unknown) => void;
}

export interface OutgoingTyping {
	/** Sends STARTED (throttled within `TYPING_REFRESH_MS`) or clears an active indicator with STOP. */
	readonly update: (conversationId: ConversationId, isTyping: boolean) => Promise<void>;
	/**
	 * Clears active state while a send is in flight so post-submit draft resets omit STOP,
	 * then emits a best-effort STOP if that send fails and typing did not resume in the meantime.
	 */
	readonly clearSent: (conversationId: ConversationId) => (succeeded: boolean) => Promise<void>;
	/** Sends a best-effort STOP for whichever conversation is active and flushes pending emits. */
	readonly stopAll: () => Promise<void>;
}

/**
 * Throttles outgoing typing notifications without blocking the session write queue or throwing
 * transient protocol errors back into the UI composer.
 */
export function createOutgoingTyping(deps: OutgoingTypingDeps): OutgoingTyping {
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
			await enqueue(async () => {
				for (const target of targets) {
					await emit(target, false);
				}
			});
		},
	};
}
