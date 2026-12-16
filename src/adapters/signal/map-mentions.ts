import type { Mention } from "./schemas";

const clean = (value: string | null | undefined): string | null => {
	const trimmed = (value ?? "").trim();
	return trimmed.length === 0 ? null : trimmed;
};

const formatHandle = (value: string): string => (value.startsWith("@") ? value : `@${value}`);

const mentionLabel = (mention: Mention): string =>
	formatHandle(clean(mention.name) ?? clean(mention.number) ?? clean(mention.uuid) ?? "unknown");

const isHighSurrogate = (code: number): boolean => code >= 0xd800 && code <= 0xdbff;
const isLowSurrogate = (code: number): boolean => code >= 0xdc00 && code <= 0xdfff;

/** True when slicing at `index` would tear a UTF-16 surrogate pair in half. */
const isSurrogateBoundary = (text: string, index: number): boolean => {
	if (index <= 0 || index >= text.length) {
		return false;
	}
	return isHighSurrogate(text.charCodeAt(index - 1)) && isLowSurrogate(text.charCodeAt(index));
};

const isValidSpan = (text: string, start: number, length: number): boolean => {
	if (!Number.isInteger(start) || !Number.isInteger(length) || start < 0 || length <= 0) {
		return false;
	}
	const end = start + length;
	return end <= text.length && !isSurrogateBoundary(text, start) && !isSurrogateBoundary(text, end);
};

/**
 * Replaces Signal's inline mention spans (typically `\uFFFC`) with readable `@name` handles.
 *
 * Signal indexes `start` and `length` in UTF-16 code units, matching JavaScript strings.
 * Valid spans are applied left-to-right so overlaps and out-of-range offsets never corrupt text.
 */
export function resolveMentions(text: string, mentions: readonly Mention[] | undefined): string {
	if (text.length === 0 || mentions === undefined || mentions.length === 0) {
		return text;
	}

	const valid = mentions
		.filter((mention) => isValidSpan(text, mention.start, mention.length))
		.toSorted((left, right) => left.start - right.start || left.length - right.length);
	if (valid.length === 0) {
		return text;
	}

	const parts: string[] = [];
	let cursor = 0;
	for (const mention of valid) {
		if (mention.start < cursor) {
			continue;
		}
		if (mention.start > cursor) {
			parts.push(text.slice(cursor, mention.start));
		}
		parts.push(mentionLabel(mention));
		cursor = mention.start + mention.length;
	}
	if (cursor < text.length) {
		parts.push(text.slice(cursor));
	}
	return parts.join("");
}
