import { Text } from "ink";
import { inputWindow } from "../domain/rows";
import type { TextBuffer } from "../domain/text-edit";

export interface InputLineProps {
	readonly buffer: TextBuffer;
	readonly width: number;
	readonly isFocused: boolean;
	readonly accent: "green" | "cyan";
	readonly dimWhenUnfocused?: boolean;
}

/**
 * Single-line editable input rendering with cursor-centered windowing, selection highlight,
 * and terminal block cursor.
 */
export function InputLine({
	buffer,
	width,
	isFocused,
	accent,
	dimWhenUnfocused = false,
}: InputLineProps) {
	const win = inputWindow(buffer, width, isFocused);
	const dim = !isFocused && dimWhenUnfocused;

	return (
		<>
			{win.clippedLeft ? <Text dimColor>…</Text> : null}
			{win.before.length > 0 ? <Text dimColor={dim}>{win.before}</Text> : null}
			{win.selected.length > 0 ? (
				<Text inverse color={accent}>
					{win.selected}
				</Text>
			) : null}
			{win.cursorChar.length > 0 ? (
				<Text inverse color={accent}>
					{win.cursorChar}
				</Text>
			) : null}
			{win.after.length > 0 ? <Text dimColor={dim}>{win.after}</Text> : null}
			{win.clippedRight ? <Text dimColor>…</Text> : null}
			{win.cursorAtEnd && isFocused ? <Text color={accent}>▌</Text> : null}
		</>
	);
}
