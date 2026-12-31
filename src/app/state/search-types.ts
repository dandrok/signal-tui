import type { TextSelection } from "../../domain/text-edit";
import type { ConversationId, Message, MessageId } from "../../domain/types";

/**
 * Search mode state and the pending scroll-jump target left behind when a hit is opened.
 *
 * Split from `types.ts` alongside `prompt-types.ts` to keep the vocabulary modular and within
 * the per-file line budget.
 */

/** Search is a mode, not a pane: while it is open the keyboard belongs to it. */
export interface SearchState {
	readonly query: string;
	/** Cursor and selection in `query` when not collapsed at the end. */
	readonly selection?: TextSelection;
	readonly results: readonly Message[];
	readonly selectedIndex: number;
	/** True once a query has been run, so "no results" is distinguishable. */
	readonly ran: boolean;
}

/** A search result waiting for its thread slice to load so the pane can point at it. */
export interface JumpTarget {
	readonly conversationId: ConversationId;
	readonly messageId: MessageId;
	readonly sentAt: number;
}
