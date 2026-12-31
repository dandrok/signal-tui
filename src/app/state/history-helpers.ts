import type { ConversationId, Message, MessageId } from "../../domain/types";
import { canAnswerIn } from "../reply";
import type { AppState, JumpTarget } from "./types";

/**
 * Pure helpers shared across history, search, and selection transitions.
 *
 * Kept separate from `reduce-history.ts` so every reducer slice stays well below the
 * per-file line budget and no transition duplicates target matching, scroll anchoring,
 * reply validation, or completion-flag bookkeeping.
 */

/** Drops any pending `jumpTarget` without copying when none is present. */
export function withoutJump(state: AppState): AppState {
	if (state.jumpTarget === undefined) {
		return state;
	}
	const { jumpTarget: _dropped, ...rest } = state;
	return rest;
}

/** True when `target` identifies `(conversationId, messageId)`. */
export function matchesJumpTarget(
	target: JumpTarget | undefined,
	conversationId: ConversationId,
	messageId: MessageId,
): boolean {
	return (
		target !== undefined &&
		target.conversationId === conversationId &&
		target.messageId === messageId
	);
}

/** Resolves the scroll offset keeping `targetId` pointed at, or clamps `fallback`. */
export function anchorScroll(
	messages: readonly Message[],
	targetId: MessageId | undefined,
	fallback: number,
): number {
	const index = targetId === undefined ? -1 : messages.findIndex((entry) => entry.id === targetId);
	return index !== -1
		? messages.length - 1 - index
		: Math.min(Math.max(0, fallback), Math.max(0, messages.length - 1));
}

/** Keeps `replyToId` only when it remains present and answerable in `messages`. */
export function validReplyToId(
	replyToId: MessageId | null,
	messages: readonly Message[],
	conversationId: ConversationId,
): MessageId | null {
	if (replyToId === null) {
		return null;
	}
	return messages.some(
		(message) => message.id === replyToId && canAnswerIn(message, conversationId),
	)
		? replyToId
		: null;
}

/** Sets or clears `historyComplete[conversationId]` without unnecessary copies. */
export function updateHistoryComplete(
	marks: Readonly<Record<string, true>>,
	conversationId: ConversationId,
	complete: boolean,
): Readonly<Record<string, true>> {
	if (complete) {
		return marks[conversationId] === true ? marks : { ...marks, [conversationId]: true };
	}
	if (marks[conversationId] !== true) {
		return marks;
	}
	const { [conversationId]: _dropped, ...rest } = marks;
	return rest;
}
