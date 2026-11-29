import { describe, expect, test } from "bun:test";
import { displayWidth, inputWindow } from "../src/domain/rows";
import {
	clampBoundary,
	deleteBackward,
	deleteForward,
	deleteToEnd,
	deleteToStart,
	deleteWordBackward,
	deleteWordForward,
	insertText,
	moveCursor,
	nextGraphemeOffset,
	nextWordOffset,
	prevGraphemeOffset,
	prevWordOffset,
	selectionOf,
	textBuffer,
} from "../src/domain/text-edit";
import { applyTextKey } from "../src/ui/keys/text-input";

describe("textBuffer & boundaries", () => {
	test("steps by grapheme cluster across ZWJ emojis", () => {
		const emoji = "👨‍👩‍👧‍👦";
		const text = `a${emoji}b`;
		expect(emoji.length).toBe(11);

		let buf = textBuffer(text);
		expect(buf.cursor).toBe(13);

		buf = moveCursor(buf, prevGraphemeOffset(buf.text, buf.cursor), false);
		expect(buf.cursor).toBe(12);

		buf = moveCursor(buf, prevGraphemeOffset(buf.text, buf.cursor), false);
		expect(buf.cursor).toBe(1);

		const deleted = deleteForward(buf);
		expect(deleted.text).toBe("ab");
		expect(deleted.cursor).toBe(1);

		const steppedRight = moveCursor(
			textBuffer(text, { cursor: 1, anchor: 1 }),
			nextGraphemeOffset(text, 1),
			false,
		);
		expect(steppedRight.cursor).toBe(12);
	});

	test("jumps across words and punctuation symmetrically", () => {
		const text = "hello, world! foo";
		expect(prevWordOffset(text, text.length)).toBe(14);
		expect(prevWordOffset(text, 14)).toBe(12);
		expect(prevWordOffset(text, 12)).toBe(7);
		expect(prevWordOffset(text, 7)).toBe(5);
		expect(prevWordOffset(text, 5)).toBe(0);

		expect(nextWordOffset(text, 0)).toBe(5);
		expect(nextWordOffset(text, 5)).toBe(6);
		expect(nextWordOffset(text, 6)).toBe(12);
		expect(nextWordOffset(text, 12)).toBe(13);
		expect(nextWordOffset(text, 13)).toBe(17);
	});

	test("selection replaces on insert or delete and collapses on plain arrow", () => {
		let buf = textBuffer("hello world");
		buf = moveCursor(buf, prevWordOffset(buf.text, buf.cursor), true);
		expect(buf.cursor).toBe(6);
		expect(buf.anchor).toBe(11);

		const collapsedLeft = applyTextKey(buf, "", { leftArrow: true });
		expect(collapsedLeft).toEqual({ text: "hello world", cursor: 6, anchor: 6 });

		const collapsedRight = applyTextKey(buf, "", { rightArrow: true });
		expect(collapsedRight).toEqual({ text: "hello world", cursor: 11, anchor: 11 });

		const replaced = insertText(buf, "team");
		expect(replaced).toEqual({ text: "hello team", cursor: 10, anchor: 10 });

		const cleared = deleteBackward(buf);
		expect(cleared).toEqual({ text: "hello ", cursor: 6, anchor: 6 });
	});

	test("deleteForward, deleteWordBackward, deleteWordForward, deleteToStart, deleteToEnd", () => {
		const mid = textBuffer("one two three", { cursor: 4, anchor: 4 });
		expect(deleteForward(mid)).toEqual({ text: "one wo three", cursor: 4, anchor: 4 });
		expect(deleteWordBackward(mid)).toEqual({ text: "two three", cursor: 0, anchor: 0 });
		expect(deleteWordForward(mid)).toEqual({ text: "one  three", cursor: 4, anchor: 4 });
		expect(deleteToStart(mid)).toEqual({ text: "two three", cursor: 0, anchor: 0 });
		expect(deleteToEnd(mid)).toEqual({ text: "one ", cursor: 4, anchor: 4 });
	});

	test("canonical selectionOf omits undefined when collapsed at end", () => {
		expect(selectionOf(textBuffer("abc"))).toBeUndefined();
		expect(selectionOf(textBuffer("abc", { cursor: 2, anchor: 2 }))).toEqual({
			cursor: 2,
			anchor: 2,
		});
	});
});

describe("applyTextKey shortcuts", () => {
	test("supports Ctrl/Shift/Home/End/Alt shortcuts and never leaks modified letters", () => {
		let buf = textBuffer("one two three");

		// Ctrl+Shift+Left selects "three"
		buf = applyTextKey(buf, "", { leftArrow: true, ctrl: true, shift: true }) ?? buf;
		expect(buf).toEqual({ text: "one two three", cursor: 8, anchor: 13 });

		// Typing replaces selection
		buf = applyTextKey(buf, "3", {}) ?? buf;
		expect(buf).toEqual({ text: "one two 3", cursor: 9, anchor: 9 });

		// Ctrl+a moves to start without typing "a"
		buf = applyTextKey(buf, "a", { ctrl: true }) ?? buf;
		expect(buf).toEqual({ text: "one two 3", cursor: 0, anchor: 0 });

		// Shift+Right selects "o", Ctrl+Shift+Right extends to "one"
		buf = applyTextKey(buf, "", { rightArrow: true, shift: true }) ?? buf;
		expect(buf).toEqual({ text: "one two 3", cursor: 1, anchor: 0 });
		buf = applyTextKey(buf, "", { rightArrow: true, ctrl: true, shift: true }) ?? buf;
		expect(buf).toEqual({ text: "one two 3", cursor: 3, anchor: 0 });

		// Unmapped Ctrl+z / Alt+x / release events do nothing
		expect(applyTextKey(buf, "z", { ctrl: true })).toBeNull();
		expect(applyTextKey(buf, "x", { meta: true })).toBeNull();
		expect(applyTextKey(buf, "x", { eventType: "release" })).toBeNull();

		// Ctrl+e jumps to end; Ctrl+w deletes last word; Ctrl+u clears to start
		buf = applyTextKey(buf, "e", { ctrl: true }) ?? buf;
		expect(buf.cursor).toBe(9);
		buf = applyTextKey(buf, "w", { ctrl: true }) ?? buf;
		expect(buf.text).toBe("one two ");
		buf = applyTextKey(buf, "u", { ctrl: true }) ?? buf;
		expect(buf).toEqual({ text: "", cursor: 0, anchor: 0 });
	});

	test("supports Home, End, Shift+Home, Shift+End, Alt+b/f, Ctrl+k, and Delete", () => {
		let buf = textBuffer("alpha beta gamma", { cursor: 6, anchor: 6 });

		buf = applyTextKey(buf, "", { home: true }) ?? buf;
		expect(buf.cursor).toBe(0);

		buf = applyTextKey(buf, "", { end: true, shift: true }) ?? buf;
		expect(buf).toEqual({ text: "alpha beta gamma", cursor: 16, anchor: 0 });

		buf = applyTextKey(buf, "b", { meta: true }) ?? buf;
		expect(buf).toEqual({ text: "alpha beta gamma", cursor: 11, anchor: 11 });

		buf = applyTextKey(buf, "", { delete: true }) ?? buf;
		expect(buf.text).toBe("alpha beta amma");

		buf = applyTextKey(buf, "k", { ctrl: true }) ?? buf;
		expect(buf).toEqual({ text: "alpha beta ", cursor: 11, anchor: 11 });
	});
	test("handles regional-indicator parity and long combining clusters across slice boundaries", () => {
		const flags = `${"🇺🇸".repeat(19)}🏳️‍🌈`;
		expect(flags.length).toBe(82);
		expect(prevGraphemeOffset(flags, 82)).toBe(76);

		const oddRi = "🇺".repeat(41);
		expect(oddRi.length).toBe(82);
		expect(prevGraphemeOffset(oddRi, 82)).toBe(80);

		const longCluster = `a${"\u0301".repeat(80)}bc`;
		expect(clampBoundary(longCluster, 70)).toBe(0);
		expect(clampBoundary(longCluster, 81)).toBe(81);
		expect(prevGraphemeOffset(longCluster, 81)).toBe(0);
	});

	test("rejects super and hyper modifiers before shortcuts while keeping ctrl+k", () => {
		const buf = textBuffer("alpha beta", { cursor: 5, anchor: 5 });
		expect(applyTextKey(buf, "k", { ctrl: true, super: true })).toBeNull();
		expect(applyTextKey(buf, "k", { ctrl: true, hyper: true })).toBeNull();
		expect(applyTextKey(buf, "", { leftArrow: true, super: true })).toBeNull();
		expect(applyTextKey(buf, "k", { ctrl: true })).toEqual({
			text: "alpha",
			cursor: 5,
			anchor: 5,
		});
	});
});

const windowWidth = (win: ReturnType<typeof inputWindow>): number =>
	(win.clippedLeft ? 1 : 0) +
	displayWidth(win.before + win.selected + win.cursorChar + win.after) +
	(win.clippedRight ? 1 : 0) +
	(win.cursorAtEnd ? 1 : 0);

describe("inputWindow viewport", () => {
	test("keeps cursor visible at start, middle, and end of long text", () => {
		const text = "0123456789abcdefghij";

		const atStart = inputWindow(textBuffer(text, { cursor: 0, anchor: 0 }), 10, true);
		expect(atStart.clippedLeft).toBe(false);
		expect(atStart.clippedRight).toBe(true);
		expect(atStart.cursorChar).toBe("0");
		expect(atStart.after).toBe("12345678");

		const atMid = inputWindow(textBuffer(text, { cursor: 10, anchor: 10 }), 10, true);
		expect(atMid.clippedLeft).toBe(true);
		expect(atMid.clippedRight).toBe(true);
		expect(atMid.cursorChar).toBe("a");

		const atEnd = inputWindow(textBuffer(text), 10, true);
		expect(atEnd.clippedLeft).toBe(true);
		expect(atEnd.clippedRight).toBe(false);
		expect(atEnd.cursorAtEnd).toBe(true);
		expect(atEnd.before).toBe("cdefghij");
	});

	test("shows active selection slice inside bounded window", () => {
		const win = inputWindow(textBuffer("hello world", { cursor: 6, anchor: 11 }), 20, true);
		expect(win.before).toBe("hello ");
		expect(win.selected).toBe("world");
		expect(win.cursorChar).toBe("");
		expect(win.after).toBe("");
	});

	test("stays bounded on a 1 MiB draft anywhere in the text", () => {
		const draft = `HEAD${"x".repeat(500_000)}MID${"y".repeat(500_000)}END`;
		const started = Bun.nanoseconds();
		const win = inputWindow(textBuffer(draft, { cursor: 500_005, anchor: 500_005 }), 40, true);
		const elapsedMs = (Bun.nanoseconds() - started) / 1e6;

		const rendered = win.before + win.cursorChar + win.after;
		expect(win.clippedLeft).toBe(true);
		expect(win.clippedRight).toBe(true);
		expect(rendered).toContain("MID");
		expect(windowWidth(win)).toBeLessThanOrEqual(40);
		expect(elapsedMs).toBeLessThan(50);
	});

	test("preserves ZWJ emoji clusters and never exceeds narrow cell budgets", () => {
		const family = "👨‍👩‍👧‍👦";
		const win = inputWindow(textBuffer(`hi ${family} ok`, { cursor: 3, anchor: 3 }), 12, true);
		expect(win.cursorChar).toBe(family);
		expect(displayWidth(family)).toBe(2);
		expect(windowWidth(win)).toBeLessThanOrEqual(12);

		for (const width of [1, 2, 3]) {
			const narrowAscii = inputWindow(textBuffer("abc", { cursor: 1, anchor: 1 }), width, true);
			expect(windowWidth(narrowAscii)).toBeLessThanOrEqual(width);

			const narrowEmoji = inputWindow(
				textBuffer(`a${family}b`, { cursor: 1, anchor: 1 }),
				width,
				true,
			);
			expect(windowWidth(narrowEmoji)).toBeLessThanOrEqual(width);
		}
	});
});
