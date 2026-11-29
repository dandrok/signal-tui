import type { EmojiEntry } from "../emoji-catalog";
import { clampEmojiPick } from "../emoji-completion";
import { displayWidth } from "./input";

/** One rendered chip in the 1-line inline emoji suggestion strip. */
export interface EmojiStripChip {
	readonly emoji: string;
	readonly text: string;
	readonly isPicked: boolean;
}

const SEGMENTER = new Intl.Segmenter("en", { granularity: "grapheme" });

function fitToCells(text: string, maxCells: number): string {
	if (maxCells <= 0) {
		return "";
	}
	if (displayWidth(text) <= maxCells) {
		return text;
	}
	if (maxCells === 1) {
		return "…";
	}
	let out = "";
	let width = 0;
	for (const { segment } of SEGMENTER.segment(text)) {
		const nextW = displayWidth(segment);
		if (width + nextW > maxCells - 1) {
			break;
		}
		out += segment;
		width += nextW;
	}
	return `${out}…`;
}

/** Compact `:token` label matching how inline search normalises multi-word names. */
export function emojiStripLabel(entry: EmojiEntry): string {
	return `:${(entry.names[0] ?? "").replace(/\s+/g, "")}`;
}

/**
 * Slices emoji suggestions into a width-bounded horizontal strip guaranteed never to exceed
 * `maxCells`, keeping the `picked` chip visible when stepping past the initial window.
 */
export function emojiStripChips(
	suggestions: readonly EmojiEntry[],
	picked: number,
	maxCells: number,
): readonly EmojiStripChip[] {
	if (suggestions.length === 0 || maxCells <= 0) {
		return [];
	}
	const active = clampEmojiPick(picked, suggestions.length);
	const items = suggestions.map((entry) => {
		const raw = ` ${entry.emoji} ${emojiStripLabel(entry)} `;
		return { emoji: entry.emoji, raw, width: displayWidth(raw) };
	});
	const activeItem = items[active];
	if (activeItem === undefined) {
		return [];
	}
	if (activeItem.width > maxCells) {
		return [
			{ emoji: activeItem.emoji, text: fitToCells(activeItem.raw, maxCells), isPicked: true },
		];
	}

	let start = 0;
	let used = 0;
	for (let i = 0; i <= active; i++) {
		used += items[i]?.width ?? 0;
	}
	while (start < active && used > maxCells) {
		used -= items[start]?.width ?? 0;
		start += 1;
	}
	let end = active;
	while (end + 1 < items.length) {
		const nextW = items[end + 1]?.width ?? 0;
		if (used + nextW > maxCells) {
			break;
		}
		used += nextW;
		end += 1;
	}

	return items.slice(start, end + 1).map((item, offset) => ({
		emoji: item.emoji,
		text: item.raw,
		isPicked: start + offset === active,
	}));
}
