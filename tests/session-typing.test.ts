import { describe, expect, test } from "bun:test";
import { createSession } from "../src/app/session";
import { createOutgoingTyping, TYPING_REFRESH_MS } from "../src/app/session/outgoing-typing";
import { TYPING_TTL_MS } from "../src/app/session/typing";
import { FakeBackend, RecordingStore } from "./helpers/session-fakes";
import { waitFor } from "./helpers/wait";

/**
 * Typing lives in the session and nowhere else: no queue, no store, no cache. That is the whole
 * point — a notice about the present must not survive a restart, or the client opens tomorrow
 * showing someone composing a message they sent last night.
 */

const CONVERSATION = "uuid-mum";

const started = {
	kind: "typing",
	conversationId: CONVERSATION,
	author: "Mum",
	isTyping: true,
} as const;
const stopped = { ...started, isTyping: false } as const;

const setup = () => {
	let clock = 1_000_000;
	const store = new RecordingStore();
	const backend = new FakeBackend();
	const session = createSession({ store, backend, clock: () => clock });
	let changes = 0;
	session.onChange(() => {
		changes += 1;
	});
	return {
		session,
		store,
		backend,
		advance: (by: number) => {
			clock += by;
		},
		changes: () => changes,
	};
};

describe("typing in the session", () => {
	test("a notice shows an author and writes nothing at all", async () => {
		const { session, backend, store } = setup();

		expect(session.typingIn(CONVERSATION)).toBeNull();
		backend.emit(started);

		expect(session.typingIn(CONVERSATION)).toBe("Mum");
		// The store saw nothing: not a conversation, not a message, not an unread count.
		expect(store.ops).toEqual([]);
		await session.flush();
		expect(store.ops).toEqual([]);
	});

	test("STOPPED takes the line away immediately", () => {
		const { session, backend } = setup();

		backend.emit(started);
		backend.emit(stopped);

		expect(session.typingIn(CONVERSATION)).toBeNull();
	});

	test("a notice that is never followed by STOPPED fades on its own", () => {
		// A peer who walks away mid-sentence sends STARTED and nothing else, so the deadline is
		// the only thing that ends it.
		const { session, backend, advance } = setup();

		backend.emit(started);
		advance(TYPING_TTL_MS - 1);
		expect(session.typingIn(CONVERSATION)).toBe("Mum");

		advance(1);
		expect(session.typingIn(CONVERSATION)).toBeNull();
	});

	test("a repeated notice does not redraw, and a STOPPED for nothing is not news", () => {
		const { backend, changes } = setup();

		backend.emit(stopped);
		expect(changes()).toBe(0);

		backend.emit(started);
		expect(changes()).toBe(1);

		// The same author, still writing: the line on screen would not change.
		backend.emit(started);
		expect(changes()).toBe(1);

		backend.emit(stopped);
		expect(changes()).toBe(2);
	});

	test("each conversation keeps its own author", () => {
		const { session, backend } = setup();

		backend.emit(started);
		backend.emit({ kind: "typing", conversationId: "uuid-dad", author: "Dad", isTyping: true });

		expect(session.typingIn(CONVERSATION)).toBe("Mum");
		expect(session.typingIn("uuid-dad")).toBe("Dad");
		expect(session.typingIn("uuid-nobody")).toBeNull();
	});
});

describe("outgoing typing in the session", () => {
	test("throttles repeated STARTED updates until the refresh interval elapses", async () => {
		const { session, backend, advance } = setup();

		await session.sendTyping(CONVERSATION, true);
		advance(TYPING_REFRESH_MS - 1);
		await session.sendTyping(CONVERSATION, true);
		expect(backend.typingCalls).toEqual([{ conversationId: CONVERSATION, isTyping: true }]);

		advance(1);
		await session.sendTyping(CONVERSATION, true);
		expect(backend.typingCalls).toEqual([
			{ conversationId: CONVERSATION, isTyping: true },
			{ conversationId: CONVERSATION, isTyping: true },
		]);
	});

	test("sends STOPPED once when clearing an active thread and ignores idle stops", async () => {
		const { session, backend } = setup();

		await session.sendTyping(CONVERSATION, false);
		expect(backend.typingCalls).toEqual([]);

		await session.sendTyping(CONVERSATION, true);
		await session.sendTyping(CONVERSATION, false);
		await session.sendTyping(CONVERSATION, false);
		expect(backend.typingCalls).toEqual([
			{ conversationId: CONVERSATION, isTyping: true },
			{ conversationId: CONVERSATION, isTyping: false },
		]);
	});

	test("stops the previous conversation before starting typing in a different one", async () => {
		const { session, backend } = setup();

		await session.sendTyping(CONVERSATION, true);
		await session.sendTyping("uuid-dad", true);

		expect(backend.typingCalls).toEqual([
			{ conversationId: CONVERSATION, isTyping: true },
			{ conversationId: CONVERSATION, isTyping: false },
			{ conversationId: "uuid-dad", isTyping: true },
		]);
	});

	test("suppresses trailing STOP after sending a message in that conversation", async () => {
		const { session, backend } = setup();

		await session.sendTyping(CONVERSATION, true);
		await session.send(CONVERSATION, "on my way");
		await session.sendTyping(CONVERSATION, false);
		await session.stop();

		expect(backend.typingCalls).toEqual([{ conversationId: CONVERSATION, isTyping: true }]);
	});

	test("flushes an explicit STOP on session shutdown", async () => {
		const { session, backend } = setup();

		await session.sendTyping(CONVERSATION, true);
		await session.stop();

		expect(backend.typingCalls).toEqual([
			{ conversationId: CONVERSATION, isTyping: true },
			{ conversationId: CONVERSATION, isTyping: false },
		]);
		expect(backend.stopped).toBe(1);
	});

	test("records typing errors without throwing back to the UI", async () => {
		const { session, backend } = setup();
		backend.failTyping = true;

		await session.sendTyping(CONVERSATION, true);

		expect(session.errors).toEqual(["typing: typing rejected"]);
	});

	test("drops a pending switch START if stopped while awaiting the previous thread STOP", async () => {
		const { session, backend } = setup();
		await session.sendTyping(CONVERSATION, true);

		const stopEntered = Promise.withResolvers<void>();
		const releaseStop = Promise.withResolvers<void>();
		const baseSendTyping = backend.sendTyping.bind(backend);
		backend.sendTyping = async (conversationId, isTyping) => {
			if (conversationId === CONVERSATION && !isTyping) {
				stopEntered.resolve();
				await releaseStop.promise;
			}
			await baseSendTyping(conversationId, isTyping);
		};

		const switching = session.sendTyping("uuid-dad", true);
		await stopEntered.promise;
		const stopping = session.sendTyping("uuid-dad", false);
		releaseStop.resolve();
		await Promise.all([switching, stopping]);

		expect(backend.typingCalls).toEqual([
			{ conversationId: CONVERSATION, isTyping: true },
			{ conversationId: CONVERSATION, isTyping: false },
			{ conversationId: "uuid-dad", isTyping: false },
		]);
	});

	test("sends STOP when send fails without emitting a premature STOP mid-flight", async () => {
		const { session, backend } = setup();
		await session.sendTyping(CONVERSATION, true);

		const sendGate = Promise.withResolvers<{ timestamp: number | undefined }>();
		backend.sendMessage = () => sendGate.promise;

		const pendingSend = session.send(CONVERSATION, "on my way");
		// Simulates the composer effect clearing `draft` to "" right after submit while send is pending.
		await session.sendTyping(CONVERSATION, false);
		expect(backend.typingCalls).toEqual([{ conversationId: CONVERSATION, isTyping: true }]);

		sendGate.reject(new Error("send rejected"));
		await expect(pendingSend).rejects.toThrow("send rejected");
		await waitFor(() => backend.typingCalls.length === 2, "STOP emitted after send failure");
		expect(backend.typingCalls).toEqual([
			{ conversationId: CONVERSATION, isTyping: true },
			{ conversationId: CONVERSATION, isTyping: false },
		]);
	});

	test("does not emit STOP on failed send if the user already resumed typing in that thread", async () => {
		const { session, backend } = setup();
		await session.sendTyping(CONVERSATION, true);

		const sendGate = Promise.withResolvers<{ timestamp: number | undefined }>();
		backend.sendMessage = () => sendGate.promise;

		const pendingSend = session.send(CONVERSATION, "first try");
		await session.sendTyping(CONVERSATION, true);
		sendGate.reject(new Error("send rejected"));

		await expect(pendingSend).rejects.toThrow("send rejected");
		// Flushes the typing queue and confirms only this explicit STOP runs, not one from send #1.
		await session.sendTyping(CONVERSATION, false);
		expect(backend.typingCalls).toEqual([
			{ conversationId: CONVERSATION, isTyping: true },
			{ conversationId: CONVERSATION, isTyping: true },
			{ conversationId: CONVERSATION, isTyping: false },
		]);
	});

	test("flushes STOP on shutdown when a send is still pending without duplicating it on reject", async () => {
		const { session, backend } = setup();
		await session.sendTyping(CONVERSATION, true);

		const sendGate = Promise.withResolvers<{ timestamp: number | undefined }>();
		backend.sendMessage = () => sendGate.promise;

		const pendingSend = session.send(CONVERSATION, "closing mid-send");
		await session.stop();

		expect(backend.typingCalls).toEqual([
			{ conversationId: CONVERSATION, isTyping: true },
			{ conversationId: CONVERSATION, isTyping: false },
		]);
		expect(backend.stopped).toBe(1);

		sendGate.reject(new Error("transport closed"));
		await expect(pendingSend).rejects.toThrow("transport closed");
		expect(backend.typingCalls).toEqual([
			{ conversationId: CONVERSATION, isTyping: true },
			{ conversationId: CONVERSATION, isTyping: false },
		]);
	});

	test("stopAll returns within stopTimeoutMs when an in-flight typing RPC stalls", async () => {
		const startEntered = Promise.withResolvers<void>();
		const releaseStart = Promise.withResolvers<void>();
		const calls: Array<{ conversationId: string; isTyping: boolean }> = [];
		const outgoing = createOutgoingTyping({
			now: () => 1_000,
			send: async (conversationId, isTyping) => {
				calls.push({ conversationId, isTyping });
				if (isTyping) {
					startEntered.resolve();
					await releaseStart.promise;
				}
			},
			record: () => undefined,
			stopTimeoutMs: 20,
		});

		void outgoing.update(CONVERSATION, true);
		await startEntered.promise;
		expect(calls).toEqual([{ conversationId: CONVERSATION, isTyping: true }]);

		const startedAt = performance.now();
		await outgoing.stopAll();
		expect(performance.now() - startedAt).toBeLessThan(250);
		expect(calls).toEqual([{ conversationId: CONVERSATION, isTyping: true }]);

		releaseStart.resolve();
		await waitFor(() => calls.length === 2, "queued STOP after stalled START settles");
		expect(calls).toEqual([
			{ conversationId: CONVERSATION, isTyping: true },
			{ conversationId: CONVERSATION, isTyping: false },
		]);
	});
});
