import { describe, expect, test } from "bun:test";
import { resolveMentions } from "../src/adapters/signal/map-mentions";
import { textOf } from "../src/adapters/signal/text";

describe("resolveMentions", () => {
	test("replaces Signal placeholder characters with @name handles", () => {
		expect(
			resolveMentions("Hey \uFFFC, look at this", [
				{ start: 4, length: 1, name: "Alice", number: "+10000000001", uuid: "uuid-alice" },
			]),
		).toBe("Hey @Alice, look at this");
	});

	test("handles unsorted and adjacent mentions without index drift", () => {
		expect(
			resolveMentions("\uFFFC\uFFFC and \uFFFC!", [
				{ start: 7, length: 1, name: "Cara" },
				{ start: 1, length: 1, name: "Bob" },
				{ start: 0, length: 1, name: "Alice" },
			]),
		).toBe("@Alice@Bob and @Cara!");
	});

	test("falls back from trimmed name to number, uuid, and unknown", () => {
		expect(
			resolveMentions("\uFFFC \uFFFC \uFFFC \uFFFC \uFFFC", [
				{ start: 0, length: 1, name: " Alice " },
				{ start: 2, length: 1, name: "@handle" },
				{ start: 4, length: 1, name: "   ", number: "+10000000001", uuid: "uuid-1" },
				{ start: 6, length: 1, name: null, number: null, uuid: "uuid-2" },
				{ start: 8, length: 1, name: null, number: null, uuid: null },
			]),
		).toBe("@Alice @handle @+10000000001 @uuid-2 @unknown");
	});

	test("supports multi-code-unit spans such as CLI mentions", () => {
		expect(
			resolveMentions("Hello @mention, check this", [{ start: 6, length: 8, name: "Alice" }]),
		).toBe("Hello @Alice, check this");
	});

	test("uses UTF-16 code-unit offsets around surrogate-pair emoji", () => {
		// "😀" occupies 2 UTF-16 code units, so the placeholder sits at index 3.
		expect(resolveMentions("😀 \uFFFC 🎉", [{ start: 3, length: 1, name: "Alice" }])).toBe(
			"😀 @Alice 🎉",
		);
	});

	test("skips out-of-range, non-integer, and surrogate-splitting spans without corrupting text", () => {
		const emojiText = "😀 \uFFFC 🎉";
		// Exercise boundary/surrogate rejection on its own so a shorter valid span at the same
		// start index cannot mask a broken guard via overlap skipping.
		expect(resolveMentions(emojiText, [{ start: 3, length: 3, name: "EndsMidLowEmoji" }])).toBe(
			emojiText,
		);
		expect(resolveMentions(emojiText, [{ start: 3, length: 10, name: "PastEnd" }])).toBe(emojiText);
		expect(
			resolveMentions(emojiText, [
				{ start: -1, length: 1, name: "NegStart" },
				{ start: 0, length: 0, name: "ZeroLen" },
				{ start: 1.5, length: 1, name: "Fraction" },
				{ start: 1, length: 1, name: "SplitsHighEmoji" },
				{ start: 3, length: 10, name: "PastEnd" },
				{ start: 3, length: 3, name: "EndsMidLowEmoji" },
				{ start: 3, length: 1, name: "Alice" },
			]),
		).toBe("😀 @Alice 🎉");
	});

	test("skips overlapping mentions after the earlier span wins", () => {
		expect(
			resolveMentions("ab\uFFFCcd", [
				{ start: 2, length: 2, name: "First" },
				{ start: 3, length: 1, name: "Second" },
			]),
		).toBe("ab@Firstd");
	});

	test("returns text unchanged when all mentions are invalid", () => {
		const raw = "😀";
		expect(resolveMentions(raw, [{ start: 1, length: 1, name: "Bad" }])).toBe(raw);
	});
});

describe("textOf mentions", () => {
	test("does not apply dataMessage mentions onto attachment captions when message is null", () => {
		expect(
			textOf({
				message: null,
				attachments: [{ caption: "see \uFFFC" }],
				mentions: [{ start: 4, length: 1, name: "Alice" }],
			}),
		).toBe("see \uFFFC");
	});
});
