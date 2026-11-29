/**
 * Fitting content into a pane measured in rows.
 *
 * One concern per file, because they answer different questions: `text` measures a string,
 * `body` cuts a message's body, `attachments` budgets file lines, `quote` composes the one
 * row a reply spends on what it answers, `message` adds a message's rows up and `draft`
 * keeps the composer's cursor on screen. They have to agree — a window fitted with one
 * arithmetic and drawn with another clips a message — so every function here measures the
 * string the pane draws, and `format.ts` stays the only place those strings are composed.
 *
 * Callers outside `domain/rows/` enter through this file; the split is internal.
 */

export { attachmentsForDisplay, type DisplayAttachments } from "./attachments";
export { bodyForDisplay } from "./body";
export { dayDividerLine } from "./divider";
export { type DraftTail, draftTail } from "./draft";
export { type EmojiStripChip, emojiStripChips, emojiStripLabel } from "./emoji-strip";
export { displayWidth, type InputWindow, inputWindow } from "./input";
export { messageOverheadRows, messageRowCount } from "./message";
export { QUOTE_NOT_LOADED, type QuoteLookup, quoteBlockFor, quoteForDisplay } from "./quote";
export { CONTINUED_RUN_MS, continuesAuthorRun, headerTextFor } from "./run";
export {
	NO_SEPARATOR,
	type Separator,
	separatorFor,
	separatorRows,
} from "./separator";
export { type DisplayBody, textForDisplay, wrappedRows, wrapToWidth } from "./text";
