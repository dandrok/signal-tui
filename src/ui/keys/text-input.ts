import {
	deleteBackward,
	deleteForward,
	deleteToEnd,
	deleteToStart,
	deleteWordBackward,
	deleteWordForward,
	hasSelection,
	insertText,
	moveCursor,
	nextGraphemeOffset,
	nextWordOffset,
	prevGraphemeOffset,
	prevWordOffset,
	selectionRange,
	type TextBuffer,
} from "../../domain/text-edit";
import type { KeyLike } from "./types";

/**
 * Shared key handling for every editable single-line field (composer, prompts, search).
 *
 * Returns `null` when a key is not an edit/navigation gesture or leaves the buffer unchanged,
 * and rejects modified non-shortcut keys (`ctrl`, `meta`) so shortcuts never leak literal letters.
 */

// biome-ignore lint/suspicious/noControlCharactersInRegex: stripping stray control bytes from input
const STRAY_CONTROLS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

function cleanInput(raw: string): string {
	return raw.replace(/\r\n?/g, "\n").replace(STRAY_CONTROLS, "");
}

function moveHorizontal(
	buffer: TextBuffer,
	forward: boolean,
	word: boolean,
	extend: boolean,
): TextBuffer {
	if (word) {
		const target = forward
			? nextWordOffset(buffer.text, buffer.cursor)
			: prevWordOffset(buffer.text, buffer.cursor);
		return moveCursor(buffer, target, extend);
	}
	if (!extend && hasSelection(buffer)) {
		const [start, end] = selectionRange(buffer);
		return moveCursor(buffer, forward ? end : start, false);
	}
	const target = forward
		? nextGraphemeOffset(buffer.text, buffer.cursor)
		: prevGraphemeOffset(buffer.text, buffer.cursor);
	return moveCursor(buffer, target, extend);
}

function resolveKey(buffer: TextBuffer, input: string, key: KeyLike): TextBuffer | null {
	if (key.eventType === "release") {
		return null;
	}
	const extend = key.shift === true;
	const wordMod = key.ctrl === true || key.meta === true;
	const lower = input.toLowerCase();

	if (key.leftArrow === true || key.rightArrow === true) {
		return moveHorizontal(buffer, key.rightArrow === true, wordMod, extend);
	}
	if (key.home === true) {
		return moveCursor(buffer, 0, extend);
	}
	if (key.end === true) {
		return moveCursor(buffer, buffer.text.length, extend);
	}
	if (wordMod && key.backspace === true) {
		return deleteWordBackward(buffer);
	}
	if (wordMod && key.delete === true) {
		return deleteWordForward(buffer);
	}
	if (key.ctrl === true && key.meta !== true) {
		switch (lower) {
			case "a":
				return moveCursor(buffer, 0, extend);
			case "e":
				return moveCursor(buffer, buffer.text.length, extend);
			case "b":
			case "f":
				return moveHorizontal(buffer, lower === "f", false, extend);
			case "w":
				return deleteWordBackward(buffer);
			case "u":
				return deleteToStart(buffer);
			case "k":
				return deleteToEnd(buffer);
			case "d":
				return deleteForward(buffer);
			case "h":
				return deleteBackward(buffer);
			default:
				return null;
		}
	}
	if (key.meta === true) {
		switch (lower) {
			case "b":
			case "f":
				return moveHorizontal(buffer, lower === "f", true, extend);
			case "d":
				return deleteWordForward(buffer);
			default:
				return null;
		}
	}
	if (key.backspace === true) {
		return deleteBackward(buffer);
	}
	if (key.delete === true) {
		return deleteForward(buffer);
	}
	if (
		key.super === true ||
		key.hyper === true ||
		key.tab === true ||
		key.escape === true ||
		key.return === true ||
		key.upArrow === true ||
		key.downArrow === true ||
		key.pageUp === true ||
		key.pageDown === true
	) {
		return null;
	}

	const text = cleanInput(input);
	return text.length > 0 ? insertText(buffer, text) : null;
}

export function applyTextKey(buffer: TextBuffer, input: string, key: KeyLike): TextBuffer | null {
	const next = resolveKey(buffer, input, key);
	if (
		next === null ||
		(next.text === buffer.text && next.cursor === buffer.cursor && next.anchor === buffer.anchor)
	) {
		return null;
	}
	return next;
}
