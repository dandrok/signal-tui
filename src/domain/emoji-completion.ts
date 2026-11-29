import { type EmojiEntry, searchEmoji } from "./emoji-catalog";
import { clampBoundary, hasSelection, type TextBuffer } from "./text-edit";

/** Active `:query` span immediately before the cursor in an editable buffer. */
export interface EmojiToken {
	/** UTF-16 offset of the leading `:`. */
	readonly start: number;
	/** UTF-16 offset at `buffer.cursor`. */
	readonly end: number;
	/** Query substring after `:` up to `cursor`. */
	readonly query: string;
}

export interface EmojiCompletion extends EmojiToken {
	readonly suggestions: readonly EmojiEntry[];
}

const QUERY_CHAR = /[a-zA-Z0-9_+-]/;
const MAX_EMOJI_QUERY = 48;

/**
 * Finds an inline `:query` token ending at `buffer.cursor`.
 *
 * Bounded by start-of-string or whitespace before `:` so timestamps (`12:30`) and URLs
 * (`https://`) never trigger, and bounded to 48 code units backward so huge drafts stay O(1).
 */
export function emojiTokenAt(buffer: TextBuffer): EmojiToken | null {
	if (hasSelection(buffer) || buffer.cursor <= 0) {
		return null;
	}
	const next = buffer.text[buffer.cursor];
	if (next !== undefined && QUERY_CHAR.test(next)) {
		return null;
	}
	const floor = Math.max(0, buffer.cursor - 1 - MAX_EMOJI_QUERY);
	for (let pos = buffer.cursor - 1; pos >= floor; pos--) {
		const char = buffer.text[pos];
		if (char === undefined) {
			return null;
		}
		if (char === ":") {
			const prev = pos === 0 ? undefined : buffer.text[pos - 1];
			if (prev !== undefined && !/\s/.test(prev)) {
				return null;
			}
			return {
				start: pos,
				end: buffer.cursor,
				query: buffer.text.slice(pos + 1, buffer.cursor),
			};
		}
		if (!QUERY_CHAR.test(char)) {
			return null;
		}
	}
	return null;
}

/** Active emoji suggestions at `buffer.cursor`, or `null` when dismissed or empty. */
export function emojiCompletionFor(
	buffer: TextBuffer,
	dismissedStart: number | null = null,
): EmojiCompletion | null {
	const token = emojiTokenAt(buffer);
	if (token === null || token.start === dismissedStart) {
		return null;
	}
	const suggestions = searchEmoji(token.query);
	return suggestions.length === 0 ? null : { ...token, suggestions };
}

/** True when `colonOffset` still starts a `:token` and cursor/selection stay inside it. */
export function isInsideEmojiToken(buffer: TextBuffer, colonOffset: number): boolean {
	if (colonOffset < 0 || colonOffset >= buffer.text.length || buffer.text[colonOffset] !== ":") {
		return false;
	}
	const prev = colonOffset === 0 ? undefined : buffer.text[colonOffset - 1];
	if (prev !== undefined && !/\s/.test(prev)) {
		return false;
	}
	const limit = Math.min(buffer.text.length, colonOffset + 1 + MAX_EMOJI_QUERY);
	let end = colonOffset + 1;
	while (end < limit && QUERY_CHAR.test(buffer.text[end] ?? "")) {
		end += 1;
	}
	return (
		buffer.cursor > colonOffset &&
		buffer.cursor <= end &&
		buffer.anchor > colonOffset &&
		buffer.anchor <= end
	);
}

/** Normalises `pick` cleanly within `[0, count - 1]`. */
export function clampEmojiPick(pick: number, count: number): number {
	if (count <= 0) {
		return 0;
	}
	return Math.min(Math.max(0, pick), count - 1);
}

/** Replaces the active `:query` token with the chosen emoji (and a trailing space when needed). */
export function acceptEmojiCompletion(
	buffer: TextBuffer,
	completion: EmojiCompletion,
	pick: number,
): TextBuffer {
	const index = clampEmojiPick(pick, completion.suggestions.length);
	const chosen = completion.suggestions[index];
	if (chosen === undefined) {
		return buffer;
	}
	const nextChar = buffer.text[completion.end];
	const suffix = nextChar !== undefined && /\s/.test(nextChar) ? "" : " ";
	const inserted = `${chosen.emoji}${suffix}`;
	const text = `${buffer.text.slice(0, completion.start)}${inserted}${buffer.text.slice(completion.end)}`;
	const cursor = clampBoundary(text, completion.start + inserted.length);
	return { text, cursor, anchor: cursor };
}
