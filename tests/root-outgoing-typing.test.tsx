import { describe, expect, test } from "bun:test";
import { render } from "ink-testing-library";
import { InMemoryStore } from "../src/adapters/memory/store";
import { createSession } from "../src/app/session";
import { Root } from "../src/ui/Root";
import { plain } from "./helpers/frame";
import { FakeBackend } from "./helpers/session-fakes";
import { waitFor } from "./helpers/wait";

const ALICE = "4b1c9f1e-0000-4000-8000-000000000001";
const BOB = "4b1c9f1e-0000-4000-8000-000000000002";

const setup = async () => {
	const store = new InMemoryStore({ seed: false });
	await store.upsertConversation({
		id: ALICE,
		name: "Alice",
		unreadCount: 0,
		lastActivityAt: 200,
	});
	await store.upsertConversation({
		id: BOB,
		name: "Bob",
		unreadCount: 0,
		lastActivityAt: 100,
	});
	const backend = new FakeBackend();
	const session = createSession({ store, backend });
	const view = render(<Root store={store} session={session} />);
	await waitFor(() => plain(view.lastFrame() ?? "").includes("▸ Alice"), "conversations loaded");
	return { ...view, backend, session };
};

describe("Root outgoing typing", () => {
	test("starts typing only after text is entered, throttles, and stops when cleared", async () => {
		const { stdin, backend, lastFrame, unmount } = await setup();

		// Simply focusing the composer must not broadcast typing.
		stdin.write("i");
		await waitFor(() => plain(lastFrame() ?? "").includes("⏎ send · esc back"), "composer focused");
		expect(backend.typingCalls).toEqual([]);

		stdin.write("h");
		await waitFor(() => backend.typingCalls.length === 1, "STARTED on first character");
		stdin.write("i");
		await waitFor(() => plain(lastFrame() ?? "").includes("hi"), "second character rendered");
		expect(backend.typingCalls).toHaveLength(1);

		// Erase back to empty -> explicit STOP.
		stdin.write("\x7f\x7f");
		await waitFor(() => backend.typingCalls.length === 2, "STOPPED when draft is cleared");
		expect(backend.typingCalls).toEqual([
			{ conversationId: ALICE, isTyping: true },
			{ conversationId: ALICE, isTyping: false },
		]);

		unmount();
	});

	test("stops typing on Escape and does not emit phantom typing when focusing another thread", async () => {
		const { stdin, backend, lastFrame, unmount } = await setup();

		stdin.write("i");
		await waitFor(() => plain(lastFrame() ?? "").includes("⏎ send · esc back"), "composer focused");
		stdin.write("h");
		await waitFor(() => backend.typingCalls.length === 1, "STARTED for Alice");

		stdin.write("\x1b");
		await waitFor(() => backend.typingCalls.length === 2, "STOPPED on blur");
		expect(backend.typingCalls).toEqual([
			{ conversationId: ALICE, isTyping: true },
			{ conversationId: ALICE, isTyping: false },
		]);

		// Cycle messages -> composer -> conversations, switch to Bob, then focus composer.
		stdin.write("\t");
		await waitFor(
			() => plain(lastFrame() ?? "").includes("⏎ send · esc back"),
			"re-focused composer",
		);
		stdin.write("\t");
		await waitFor(() => plain(lastFrame() ?? "").includes("j/k move"), "conversations focused");
		stdin.write("j");
		await waitFor(() => plain(lastFrame() ?? "").includes("▸ Bob"), "Bob selected");
		stdin.write("i");
		await waitFor(
			() => plain(lastFrame() ?? "").includes("⏎ send · esc back"),
			"Bob composer open",
		);

		// Stale draft alone must not broadcast typing to Bob until edited there.
		expect(backend.typingCalls).toHaveLength(2);

		stdin.write("!");
		await waitFor(() => backend.typingCalls.length === 3, "STARTED for Bob once edited");
		expect(backend.typingCalls.at(-1)).toEqual({ conversationId: BOB, isTyping: true });

		unmount();
	});

	test("does not follow a sent message with a redundant STOP", async () => {
		const { stdin, backend, lastFrame, unmount } = await setup();

		stdin.write("i");
		await waitFor(() => plain(lastFrame() ?? "").includes("⏎ send · esc back"), "composer focused");
		stdin.write("h");
		await waitFor(() => backend.typingCalls.length === 1, "STARTED before send");

		stdin.write("\r");
		await waitFor(() => backend.sent.length === 1, "message sent");
		expect(backend.typingCalls).toEqual([{ conversationId: ALICE, isTyping: true }]);

		unmount();
	});

	test("sends STOP when unmounted mid-draft", async () => {
		const { stdin, backend, lastFrame, unmount } = await setup();

		stdin.write("i");
		await waitFor(() => plain(lastFrame() ?? "").includes("⏎ send · esc back"), "composer focused");
		stdin.write("h");
		await waitFor(() => backend.typingCalls.length === 1, "STARTED before unmount");

		unmount();
		await waitFor(() => backend.typingCalls.length === 2, "STOPPED on unmount");
		expect(backend.typingCalls).toEqual([
			{ conversationId: ALICE, isTyping: true },
			{ conversationId: ALICE, isTyping: false },
		]);
	});
});
