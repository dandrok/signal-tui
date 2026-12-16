import { describe, expect, test } from "bun:test";
import { render } from "ink-testing-library";
import { InMemoryStore } from "../src/adapters/memory/store";
import type { Session } from "../src/app/session";
import { emptyState, reduce } from "../src/app/state";
import type { MessageRef } from "../src/domain/message-ref";
import { SELF_AUTHOR_ID } from "../src/domain/types";
import { keyAction } from "../src/ui/keys";
import { PromptBar } from "../src/ui/PromptBar";
import { Root } from "../src/ui/Root";
import { frameOf, plain } from "./helpers/frame";

const tick = (ms = 120): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

describe("cursor editing across modes", () => {
	test("moving cursor in search does not wipe search results", () => {
		let state = reduce(emptyState, { type: "search-opened" });
		state = reduce(state, { type: "search-changed", query: "dinner" });
		state = reduce(state, {
			type: "search-results",
			results: [
				{
					id: "c:1",
					conversationId: "c",
					author: "Alice",
					body: "dinner",
					sentAt: 1,
					isOutgoing: false,
					isDeleted: false,
				},
			],
		});

		const moveLeft = keyAction(state, "", { leftArrow: true });
		expect(moveLeft?.kind).toBe("action");
		if (moveLeft?.kind !== "action") {
			throw new Error("expected action");
		}
		const after = reduce(state, moveLeft.action);
		expect(after.search?.results).toHaveLength(1);
		expect(after.search?.ran).toBe(true);
		expect(after.search?.selection).toEqual({ cursor: 5, anchor: 5 });
	});

	test("moving cursor in attach prompt keeps the picked item", () => {
		const paths = [
			{ name: "a.txt", path: "/a.txt", isDirectory: false, size: 10 },
			{ name: "b.txt", path: "/b.txt", isDirectory: false, size: 20 },
		];
		let state = reduce(
			{
				...emptyState,
				conversations: [{ id: "c", name: "Alice", unreadCount: 0, lastActivityAt: 1 }],
				selectedId: "c",
			},
			{ type: "prompt-opened", kind: "attach", paths },
		);
		state = reduce(state, { type: "prompt-changed", value: "ab", paths });
		state = reduce(state, { type: "prompt-moved", delta: 1 });
		expect(state.prompt?.pick).toBe(1);

		const moveLeft = keyAction(state, "", { leftArrow: true });
		expect(moveLeft?.kind).toBe("action");
		if (moveLeft?.kind !== "action") {
			throw new Error("expected action");
		}
		const after = reduce(state, moveLeft.action);
		expect(after.prompt?.pick).toBe(1);
		expect(after.prompt?.selection).toEqual({ cursor: 1, anchor: 1 });
	});

	test("composer and edit prompt support real terminal cursor/ctrl/shift ANSI sequences", async () => {
		const sent: string[] = [];
		const edits: Array<{ target: MessageRef; body: string }> = [];
		const store = new InMemoryStore({ seed: false });
		const conv = "4b1c9f1e-0000-4000-8000-000000000000";
		await store.upsertConversation({
			id: conv,
			name: "Amber",
			unreadCount: 0,
			lastActivityAt: 1_000,
		});
		await store.saveMessage({
			id: `${conv}:1000`,
			conversationId: conv,
			author: "You",
			authorId: SELF_AUTHOR_ID,
			body: "hello world",
			sentAt: 1_000,
			isOutgoing: true,
			isDeleted: false,
			attachments: [],
		});

		const session: Session = {
			start: async () => undefined,
			startDirect: async () => undefined,
			listContacts: async () => [],
			stop: async () => undefined,
			send: async (_cid, body) => {
				sent.push(body);
			},
			markRead: async () => undefined,
			typingIn: () => null,
			sendTyping: async () => undefined,
			react: async () => undefined,
			edit: async (_cid, target, body) => {
				edits.push({ target, body });
			},
			remove: async () => undefined,
			hide: async () => undefined,
			flush: async () => undefined,
			onChange: () => () => undefined,
			onIncoming: () => () => undefined,
			errors: [],
		};

		const { stdin, lastFrame, unmount } = render(<Root store={store} session={session} />);
		await tick();

		// Focus composer via `i`, type "helo world", move cursor left by word and letter, fix typo
		stdin.write("i");
		await tick();
		stdin.write("helo world");
		await tick();
		// Ctrl+Left lands at "world" (5), Left lands on space (4), Left lands on 'o' (3)
		stdin.write("\u001b[1;5D");
		stdin.write("\u001b[D");
		stdin.write("\u001b[D");
		stdin.write("l");
		await tick();
		expect(plain(lastFrame() ?? "")).toContain("hello world");
		stdin.write("\r");
		await tick();
		expect(sent).toEqual(["hello world"]);

		// Leave composer (`Esc`), open edit on "hello world", Ctrl+Shift+Left selects "world", replace with "team"
		stdin.write("\u001b");
		await tick();
		stdin.write("e");
		await tick();
		expect(plain(lastFrame() ?? "")).toContain("edit › hello world");

		stdin.write("\u001b[1;6D");
		await tick();
		stdin.write("team");
		await tick();
		expect(plain(lastFrame() ?? "")).toContain("edit › hello team");
		stdin.write("\r");
		await tick();

		expect(edits).toEqual([
			{ target: { sentAt: 1_000, authorId: SELF_AUTHOR_ID }, body: "hello team" },
		]);

		// Verify Home, Delete, Ctrl+e, Ctrl+w in composer via real ANSI sequences
		stdin.write("i");
		await tick();
		stdin.write("xabc one");
		await tick();
		stdin.write("\u001b[H"); // Home
		stdin.write("\u001b[3~"); // Delete 'x'
		stdin.write("\u0005"); // Ctrl+e (End)
		stdin.write("\u0017"); // Ctrl+w (delete "one")
		stdin.write("two");
		await tick();
		expect(plain(lastFrame() ?? "")).toContain("abc two");
		stdin.write("\r");
		await tick();
		expect(sent).toEqual(["hello world", "abc two"]);
		unmount();
	});

	test("PromptBar staticText reserves ellipsis cell on narrow delete confirmation", () => {
		const frame = frameOf(
			<PromptBar prompt={{ kind: "delete", targetId: "c:1", draft: "", pick: 0 }} width={24} />,
		);
		const lines = frame.split("\n").filter((line) => line.length > 0);
		expect(lines).toHaveLength(3);
		expect(frame).toContain("…");
	});
});
