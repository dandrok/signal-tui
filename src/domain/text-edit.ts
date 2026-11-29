import {
	clampBoundary,
	nextGraphemeOffset,
	nextWordOffset,
	prevGraphemeOffset,
	prevWordOffset,
} from "./text-boundaries";

/**
 * Pure grapheme-aware editable text buffer and cursor/selection operations.
 *
 * Offsets (`cursor` and `anchor`) are UTF-16 code-unit indices on UAX #29 grapheme boundaries.
 * Slicing at `cursor` stays O(1) while selection operations collapse or replace spans uniformly.
 */

export interface TextSelection {
	readonly cursor: number;
	readonly anchor: number;
}

export interface TextBuffer {
	readonly text: string;
	readonly cursor: number;
	readonly anchor: number;
}

export {
	clampBoundary,
	nextGraphemeOffset,
	nextWordOffset,
	prevGraphemeOffset,
	prevWordOffset,
} from "./text-boundaries";

/** Creates a valid `TextBuffer`, defaulting collapsed at the end when `selection` is omitted. */
export function textBuffer(text: string, selection?: TextSelection): TextBuffer {
	if (selection === undefined) {
		return { text, cursor: text.length, anchor: text.length };
	}
	return {
		text,
		cursor: clampBoundary(text, selection.cursor),
		anchor: clampBoundary(text, selection.anchor),
	};
}

/** Canonical optional selection: omitted when collapsed at the end of `buffer.text`. */
export function selectionOf(buffer: TextBuffer): TextSelection | undefined {
	return buffer.cursor === buffer.text.length && buffer.anchor === buffer.text.length
		? undefined
		: { cursor: buffer.cursor, anchor: buffer.anchor };
}

export function sameSelection(
	left: TextSelection | undefined,
	right: TextSelection | undefined,
): boolean {
	if (left === right) {
		return true;
	}
	if (left === undefined || right === undefined) {
		return false;
	}
	return left.cursor === right.cursor && left.anchor === right.anchor;
}

export function hasSelection(buffer: TextBuffer): boolean {
	return buffer.cursor !== buffer.anchor;
}

export function selectionRange(buffer: TextBuffer): readonly [number, number] {
	return buffer.cursor <= buffer.anchor
		? [buffer.cursor, buffer.anchor]
		: [buffer.anchor, buffer.cursor];
}

export function moveCursor(buffer: TextBuffer, target: number, extend: boolean): TextBuffer {
	const cursor = clampBoundary(buffer.text, target);
	const anchor = extend ? buffer.anchor : cursor;
	if (cursor === buffer.cursor && anchor === buffer.anchor) {
		return buffer;
	}
	return { text: buffer.text, cursor, anchor };
}

function replaceSpan(
	buffer: TextBuffer,
	start: number,
	end: number,
	replacement: string,
): TextBuffer {
	if (start === end && replacement.length === 0) {
		return buffer;
	}
	const text = `${buffer.text.slice(0, start)}${replacement}${buffer.text.slice(end)}`;
	const cursor = clampBoundary(text, start + replacement.length);
	return { text, cursor, anchor: cursor };
}

function deleteSelectedOr(buffer: TextBuffer, span: () => readonly [number, number]): TextBuffer {
	if (hasSelection(buffer)) {
		const [start, end] = selectionRange(buffer);
		return replaceSpan(buffer, start, end, "");
	}
	const [start, end] = span();
	return replaceSpan(buffer, start, end, "");
}

export function insertText(buffer: TextBuffer, input: string): TextBuffer {
	if (input.length === 0) {
		return buffer;
	}
	const [start, end] = selectionRange(buffer);
	return replaceSpan(buffer, start, end, input);
}

export function deleteBackward(buffer: TextBuffer): TextBuffer {
	return deleteSelectedOr(buffer, () =>
		buffer.cursor <= 0 ? [0, 0] : [prevGraphemeOffset(buffer.text, buffer.cursor), buffer.cursor],
	);
}

export function deleteForward(buffer: TextBuffer): TextBuffer {
	return deleteSelectedOr(buffer, () =>
		buffer.cursor >= buffer.text.length
			? [buffer.cursor, buffer.cursor]
			: [buffer.cursor, nextGraphemeOffset(buffer.text, buffer.cursor)],
	);
}

export function deleteWordBackward(buffer: TextBuffer): TextBuffer {
	return deleteSelectedOr(buffer, () => [
		prevWordOffset(buffer.text, buffer.cursor),
		buffer.cursor,
	]);
}

export function deleteWordForward(buffer: TextBuffer): TextBuffer {
	return deleteSelectedOr(buffer, () => [
		buffer.cursor,
		nextWordOffset(buffer.text, buffer.cursor),
	]);
}

export function deleteToStart(buffer: TextBuffer): TextBuffer {
	return replaceSpan(buffer, 0, buffer.cursor, "");
}

export function deleteToEnd(buffer: TextBuffer): TextBuffer {
	return replaceSpan(buffer, buffer.cursor, buffer.text.length, "");
}
