import { describe, expect, test } from "bun:test";
import { render } from "ink-testing-library";
import { InMemoryStore } from "../src/adapters/memory/store";
import type { Session } from "../src/app/session";
import { type AppState, emptyState, reduce } from "../src/app/state";
import { EMOJI_CATALOG, searchEmoji } from "../src/domain/emoji-catalog";
import {
	acceptEmojiCompletion,
	emojiCompletionFor,
	emojiTokenAt,
} from "../src/domain/emoji-completion";
import { displayWidth, emojiStripChips } from "../src/domain/rows";
import { textBuffer } from "../src/domain/text-edit";
import { SELF_AUTHOR_ID } from "../src/domain/types";
import { App } from "../src/ui/App";
import { Composer } from "../src/ui/Composer";
import { keyAction } from "../src/ui/keys";
import { PromptBar } from "../src/ui/PromptBar";
import { Root } from "../src/ui/Root";
import { frameOf, plain } from "./helpers/frame";

const tick = (ms = 120): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

describe("inline emoji token detection", () => {
	test("detects bare colon and query at start or after whitespace", () => {
		expect(emojiTokenAt(textBuffer(":"))).toEqual({ start: 0, end: 1, query: "" });
		expect(emojiTokenAt(textBuffer("hey :fi"))).toEqual({ start: 4, end: 7, query: "fi" });
		expect(emojiTokenAt(textBuffer("hey :thumbs_up"))).toEqual({
			start: 4,
			end: 14,
			query: "thumbs_up",
		});
		expect(emojiTokenAt(textBuffer("hey :fi there", { cursor: 7, anchor: 7 }))).toEqual({
			start: 4,
			end: 7,
			query: "fi",
		});
	});

	test("ignores timestamps, URLs, double colons, active selections, and mid-word cursors", () => {
		expect(emojiTokenAt(textBuffer("12:30"))).toBeNull();
		expect(emojiTokenAt(textBuffer("https://example.com"))).toBeNull();
		expect(emojiTokenAt(textBuffer("foo:bar"))).toBeNull();
		expect(emojiTokenAt(textBuffer("::"))).toBeNull();
		expect(emojiTokenAt(textBuffer("hey :fire "))).toBeNull();
		expect(emojiTokenAt(textBuffer("hey :fire", { cursor: 6, anchor: 6 }))).toBeNull();
		expect(emojiTokenAt(textBuffer("hey :fire", { cursor: 9, anchor: 4 }))).toBeNull();
	});

	test("returns null when dismissed at start offset or when nothing matches", () => {
		expect(emojiCompletionFor(textBuffer("hey :fi"), 4)).toBeNull();
		expect(emojiCompletionFor(textBuffer("hey :zzzz"), null)).toBeNull();
	});

	test("stays O(1) bounded on a 1 MiB draft", () => {
		const big = `${"x".repeat(1_048_576)} :fi`;
		const start = performance.now();
		const hit = emojiCompletionFor(textBuffer(big));
		const elapsed = performance.now() - start;

		expect(hit?.query).toBe("fi");
		expect(hit?.suggestions[0]?.emoji).toBe("🔥");
		expect(elapsed).toBeLessThan(20);
	});

	test("acceptEmojiCompletion inserts emoji with trailing space unless whitespace follows", () => {
		const endBuf = textBuffer("hey :fi");
		const endHit = emojiCompletionFor(endBuf);
		if (endHit === null) throw new Error("expected completion");
		expect(acceptEmojiCompletion(endBuf, endHit, 0)).toEqual({
			text: "hey 🔥 ",
			cursor: 7,
			anchor: 7,
		});

		const midBuf = textBuffer("hey :fi world", { cursor: 7, anchor: 7 });
		const midHit = emojiCompletionFor(midBuf);
		if (midHit === null) throw new Error("expected completion");
		expect(acceptEmojiCompletion(midBuf, midHit, 0)).toEqual({
			text: "hey 🔥 world",
			cursor: 6,
			anchor: 6,
		});
	});
});

describe("emojiStripChips", () => {
	test("never exceeds narrow or standard cell budgets and keeps picked chip visible", () => {
		const suggestions = searchEmoji("");
		for (const width of [10, 20, 40, 52, 80]) {
			for (let pick = 0; pick < suggestions.length; pick++) {
				const chips = emojiStripChips(suggestions, pick, width);
				const total = chips.reduce((sum, chip) => sum + displayWidth(chip.text), 0);
				expect(total).toBeLessThanOrEqual(width);
				expect(chips.some((chip) => chip.isPicked)).toBe(true);
			}
		}
		const zwj = EMOJI_CATALOG.filter((entry) => entry.emoji === "❤️‍🔥");
		const clipped = emojiStripChips(zwj, 0, 8);
		expect(displayWidth(clipped[0]?.text ?? "")).toBeLessThanOrEqual(8);
	});
});

describe("emoji completion keymap and reducer", () => {
	test("Tab and Enter accept emoji while open, arrows toggle, Esc dismisses cleanly", () => {
		let state: AppState = {
			...emptyState,
			focus: "composer",
			replyToId: "c1:1",
			draft: "hi :",
		};

		const down = keyAction(state, "", { downArrow: true });
		expect(down).toEqual({ kind: "action", action: { type: "emoji-moved", delta: 1 } });
		if (down?.kind !== "action") throw new Error("expected action");
		state = reduce(state, down.action);
		expect(state.emoji?.pick).toBe(1);

		// Narrowing query resets pick to 0.
		state = reduce(state, { type: "draft-changed", value: "hi :fi" });
		expect(state.emoji).toBeUndefined();

		// Tab inserts instead of switching panes; Enter afterwards submits.
		const tab = keyAction(state, "", { tab: true });
		expect(tab).toEqual({ kind: "action", action: { type: "emoji-accepted" } });
		if (tab?.kind !== "action") throw new Error("expected action");
		state = reduce(state, tab.action);
		expect(state.draft).toBe("hi 🔥 ");
		expect(state.focus).toBe("composer");

		expect(keyAction(state, "", { return: true })).toEqual({
			kind: "action",
			action: { type: "draft-submitted" },
		});
		expect(keyAction(state, "", { tab: true })).toEqual({
			kind: "action",
			action: { type: "focus-next" },
		});
	});

	test("Esc dismisses without cancelling reply or composer focus, and clears after exiting token", () => {
		let state: AppState = {
			...emptyState,
			focus: "composer",
			replyToId: "c1:1",
			draft: "hi :fi",
		};
		const esc = keyAction(state, "", { escape: true });
		expect(esc).toEqual({ kind: "action", action: { type: "emoji-dismissed" } });
		if (esc?.kind !== "action") throw new Error("expected action");
		state = reduce(state, esc.action);
		expect(state.replyToId).toBe("c1:1");
		expect(state.focus).toBe("composer");
		expect(state.emoji?.dismissedAt).toBe(3);

		// Typing further inside the same token keeps it dismissed, so Enter submits normally.
		state = reduce(state, { type: "draft-changed", value: "hi :fir" });
		expect(state.emoji?.dismissedAt).toBe(3);
		expect(keyAction(state, "", { return: true })).toEqual({
			kind: "action",
			action: { type: "draft-submitted" },
		});

		// Stepping left or selecting inside the dismissed token keeps dismissedAt; moving back to end stays hidden.
		state = reduce(state, {
			type: "draft-changed",
			value: "hi :fir",
			selection: { cursor: 5, anchor: 5 },
		});
		expect(state.emoji?.dismissedAt).toBe(3);
		state = reduce(state, {
			type: "draft-changed",
			value: "hi :fir",
			selection: { cursor: 5, anchor: 7 },
		});
		expect(state.emoji?.dismissedAt).toBe(3);
		state = reduce(state, { type: "draft-changed", value: "hi :fir" });
		expect(state.emoji?.dismissedAt).toBe(3);

		// Same dismissal persistence in the edit prompt when stepping mid-token.
		let editState: AppState = {
			...emptyState,
			prompt: { kind: "edit", targetId: "m1", draft: "hi :fi", pick: 0 },
		};
		editState = reduce(editState, { type: "emoji-dismissed" });
		editState = reduce(editState, {
			type: "prompt-changed",
			value: "hi :fire",
			selection: { cursor: 6, anchor: 6 },
		});
		expect(editState.prompt?.emoji?.dismissedAt).toBe(3);
		editState = reduce(editState, { type: "prompt-changed", value: "hi :fire" });
		expect(editState.prompt?.emoji?.dismissedAt).toBe(3);
		expect(keyAction(editState, "", { return: true })).toEqual({
			kind: "action",
			action: { type: "prompt-submitted" },
		});

		// Exiting the token clears dismissal so a new colon opens again.
		state = reduce(state, { type: "draft-changed", value: "hi :fir " });
		expect(state.emoji).toBeUndefined();
	});
});

describe("Composer, PromptBar, and App frame height with emoji strip", () => {
	const countRows = (out: string): number =>
		out.split("\n").filter((line) => line.trim().length > 0).length;

	test("Composer and PromptBar grow by exactly one row while strip is active", () => {
		const suggestions = searchEmoji("fi");
		const plainComp = frameOf(<Composer draft="hey :fi" isFocused={true} width={60} />);
		const emojiComp = frameOf(
			<Composer draft="hey :fi" isFocused={true} width={60} emoji={{ suggestions, picked: 0 }} />,
		);
		expect(countRows(emojiComp)).toBe(countRows(plainComp) + 1);
		expect(emojiComp).toContain(":fire");

		const plainEdit = frameOf(
			<PromptBar prompt={{ kind: "edit", targetId: "m1", draft: "hey :fi", pick: 0 }} width={60} />,
		);
		const emojiEdit = frameOf(
			<PromptBar
				prompt={{ kind: "edit", targetId: "m1", draft: "hey :fi", pick: 0 }}
				width={60}
				emoji={{ suggestions, picked: 0 }}
			/>,
		);
		expect(countRows(emojiEdit)).toBe(countRows(plainEdit) + 1);
		expect(emojiEdit).toContain(":fire");
		expect(emojiEdit).not.toContain("⏎ save");
		expect(plainEdit).toContain("⏎ save");
	});

	test("App keeps exact terminal frame dimensions with emoji completion open", () => {
		const origCols = Object.getOwnPropertyDescriptor(process.stdout, "columns");
		const origRows = Object.getOwnPropertyDescriptor(process.stdout, "rows");
		Object.defineProperty(process.stdout, "columns", { value: 100, configurable: true });
		Object.defineProperty(process.stdout, "rows", { value: 24, configurable: true });
		try {
			const state: AppState = {
				...emptyState,
				focus: "composer",
				draft: "hey :fi",
				conversations: [{ id: "c1", name: "Madzia", unreadCount: 0, lastActivityAt: 1000 }],
				selectedId: "c1",
			};
			const { lastFrame, unmount } = render(<App state={state} dispatch={() => undefined} />);
			const frame = plain(lastFrame() ?? "");
			unmount();
			const lines = frame.split("\n");
			expect(lines.length).toBe(24);
			expect(Math.max(...lines.map((line) => displayWidth(line)))).toBeLessThanOrEqual(100);
			expect(frame).toContain("🔥 :fire");
		} finally {
			if (origCols) {
				Object.defineProperty(process.stdout, "columns", origCols);
			} else {
				Reflect.deleteProperty(process.stdout, "columns");
			}
			if (origRows) {
				Object.defineProperty(process.stdout, "rows", origRows);
			} else {
				Reflect.deleteProperty(process.stdout, "rows");
			}
		}
	});
});

describe("Root E2E inline emoji completion in composer and edit prompt", () => {
	test("completes emojis in composer and edit prompt through real keystrokes", async () => {
		const sent: string[] = [];
		const edits: string[] = [];
		const store = new InMemoryStore({ seed: false });
		const conv = "4b1c9f1e-0000-4000-8000-000000000001";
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
			body: "hello",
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
			edit: async (_cid, _target, body) => {
				edits.push(body);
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

		// 1. Composer: open with `i`, type `hey :`, toggle down to ❤️, insert via Tab, then Enter sends.
		stdin.write("i");
		await tick();
		stdin.write("hey :");
		await tick();
		expect(plain(lastFrame() ?? "")).toContain(":thumbsup");
		stdin.write("\u001B[B"); // Down arrow -> ❤️
		await tick();
		stdin.write("\t");
		await tick();
		stdin.write("\r");
		await tick();
		expect(sent).toEqual(["hey ❤️"]);

		// 2. Edit prompt: switch to messages (`Esc`), open `e`, type ` :fi`, Enter accepts 🔥, Enter saves.
		stdin.write("\u001B");
		await tick();
		stdin.write("e");
		await tick();
		stdin.write(" :fi");
		await tick();
		expect(plain(lastFrame() ?? "")).toContain("🔥 :fire");
		stdin.write("\r");
		await tick();
		expect(edits).toEqual([]);
		stdin.write("\r");
		await tick();
		expect(edits).toEqual(["hello 🔥"]);

		unmount();
	});
});
