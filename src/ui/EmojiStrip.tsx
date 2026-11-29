import { Box, Text } from "ink";
import type { EmojiEntry } from "../domain/emoji-catalog";
import { emojiStripChips } from "../domain/rows";

export interface EmojiStripProps {
	readonly suggestions: readonly EmojiEntry[];
	readonly picked: number;
	/** Available content width inside the bordered composer/prompt box. */
	readonly maxCells: number;
}

/**
 * Single-row inline `:<emoji>` completion bar, measured via `emojiStripChips` so chips never
 * wrap past `maxCells` and desync Ink's frame height arithmetic.
 */
export function EmojiStrip({ suggestions, picked, maxCells }: EmojiStripProps) {
	const chips = emojiStripChips(suggestions, picked, maxCells);
	if (chips.length === 0) {
		return null;
	}
	return (
		<Box>
			{chips.map((chip) => (
				<Text key={chip.emoji} {...(chip.isPicked ? { inverse: true } : { dimColor: true })}>
					{chip.text}
				</Text>
			))}
		</Box>
	);
}
