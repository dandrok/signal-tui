import { Box, Text } from "ink";
import { displayLine } from "../domain/display";
import type { EmojiEntry } from "../domain/emoji-catalog";
import type { Clock } from "../domain/format";
import { truncate } from "../domain/format";
import { quoteBlockFor } from "../domain/rows";
import { type TextSelection, textBuffer } from "../domain/text-edit";
import type { Message } from "../domain/types";
import { EmojiStrip } from "./EmojiStrip";
import { InputLine } from "./InputLine";

export interface ComposerEmoji {
	readonly suggestions: readonly EmojiEntry[];
	readonly picked: number;
}

export interface ComposerProps {
	readonly draft: string;
	readonly selection?: TextSelection | undefined;
	readonly isFocused: boolean;
	/** Total pane width, borders included. */
	readonly width?: number;
	/** The message this draft answers, drawn above the input row. */
	readonly replyTo?: Message | undefined;
	readonly clock?: Clock;
	/** Who is writing in this thread, or null. Fills the empty row, and nothing else. */
	readonly typing?: string | null;
	/** Active inline `:<emoji>` completions shown below the input row. */
	readonly emoji?: ComposerEmoji | undefined;
}

/** Frame plus one typing line. Fixed so the pane stack above it never jumps. */
export const COMPOSER_HEIGHT = 3;

/** One more row while a reply is being written: the quoted block sits above the prompt. */
export const REPLYING_COMPOSER_HEIGHT = COMPOSER_HEIGHT + 1;

/** Total rendered height of the composer for its active decorations. */
export function composerHeightFor(hasReply: boolean, hasEmoji: boolean): number {
	return COMPOSER_HEIGHT + (hasReply ? 1 : 0) + (hasEmoji ? 1 : 0);
}

/** `› ` prompt, the block cursor, and reserved typing cell width. */
const PROMPT_CELLS = 2;
const CURSOR_CELLS = 1;

/** `Mum is typing…` fitted to the row: the verb survives, the name is what gets cut. */
function typingLine(author: string, cells: number): string {
	const suffix = " is typing…";
	const name = displayLine(author);
	return cells <= suffix.length
		? truncate(`${name}${suffix}`, cells)
		: `${truncate(name, cells - suffix.length)}${suffix}`;
}

/**
 * The input box. Focus is shown three ways — border colour, the `›` prompt and
 * the block cursor — because a terminal gives no caret to rely on.
 *
 * Only the tail of a long draft is drawn: the box is one row, so rendering the
 * whole draft would wrap, overflow and scroll the cursor out of sight.
 */
export function Composer({
	draft,
	selection,
	isFocused,
	width = 80,
	replyTo,
	clock,
	typing = null,
	emoji,
}: ComposerProps) {
	const empty = draft.length === 0;
	const inner = Math.max(8, width - 4);
	const inputWidth = Math.max(2, inner - PROMPT_CELLS);
	const room = Math.max(1, inputWidth - CURSOR_CELLS);
	const buffer = textBuffer(draft, selection);
	// One composition for the quoted block, shared with the pane: the composer resolves the
	// target it already holds, so the line says the same thing the thread does.
	const quote =
		replyTo === undefined || clock === undefined
			? undefined
			: quoteBlockFor(
					{ sentAt: replyTo.sentAt, authorId: replyTo.authorId ?? null },
					() => replyTo,
					clock,
					inner,
				);

	return (
		<Box
			flexDirection="column"
			borderStyle="round"
			borderColor={isFocused ? "green" : "gray"}
			paddingX={1}
			height={composerHeightFor(quote !== undefined, emoji !== undefined)}
		>
			{quote === undefined ? null : <Text dimColor>{quote.text}</Text>}
			<Box>
				<Text color={isFocused ? "green" : "gray"}>{isFocused ? "› " : "  "}</Text>
				<InputLine
					buffer={buffer}
					width={inputWidth}
					isFocused={isFocused}
					accent="green"
					dimWhenUnfocused
				/>
				{/* The empty row says who is writing before it says how to write: while someone
				    else is mid-sentence that is the more useful fact, and the composer is the one
				    place a terminal has for it without spending a row of the thread. */}
				{empty && typing !== null ? (
					<Text dimColor>{typingLine(typing, room)}</Text>
				) : !isFocused && empty ? (
					<Text dimColor>i to write</Text>
				) : null}
			</Box>
			{emoji === undefined ? null : (
				<EmojiStrip suggestions={emoji.suggestions} picked={emoji.picked} maxCells={inner} />
			)}
		</Box>
	);
}
