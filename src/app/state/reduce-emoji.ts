import {
	acceptEmojiCompletion,
	clampEmojiPick,
	type EmojiCompletion,
	emojiCompletionFor,
	emojiTokenAt,
	isInsideEmojiToken,
} from "../../domain/emoji-completion";
import {
	selectionOf,
	type TextBuffer,
	type TextSelection,
	textBuffer,
} from "../../domain/text-edit";
import type { Action, AppState, EmojiPickerState } from "./types";

/** Resolved active inline emoji completion target (either the composer or an `edit` prompt). */
export interface EmojiTarget {
	readonly kind: "composer" | "edit";
	readonly buffer: TextBuffer;
	readonly completion: EmojiCompletion;
	readonly pick: number;
}

type EmojiAction = Extract<Action, { type: "emoji-moved" | "emoji-accepted" | "emoji-dismissed" }>;

export function sameEmojiState(
	left: EmojiPickerState | undefined,
	right: EmojiPickerState | undefined,
): boolean {
	if (left === right) {
		return true;
	}
	if (left === undefined || right === undefined) {
		return false;
	}
	return left.pick === right.pick && left.dismissedAt === right.dismissedAt;
}

/** Keeps dismissal per-token and clears or resets pick across text edits and cursor moves. */
export function syncEmojiState(
	prevText: string,
	prevSelection: TextSelection | undefined,
	nextText: string,
	nextSelection: TextSelection | undefined,
	prevEmoji: EmojiPickerState | undefined,
): EmojiPickerState | undefined {
	const prevToken = emojiTokenAt(textBuffer(prevText, prevSelection));
	const nextBuffer = textBuffer(nextText, nextSelection);
	const nextToken = emojiTokenAt(nextBuffer);
	if (nextToken === null) {
		if (
			prevEmoji?.dismissedAt !== undefined &&
			isInsideEmojiToken(nextBuffer, prevEmoji.dismissedAt)
		) {
			return prevEmoji;
		}
		return undefined;
	}
	if (prevEmoji?.dismissedAt === nextToken.start) {
		return { pick: 0, dismissedAt: nextToken.start };
	}
	if (prevText === nextText && prevToken?.start === nextToken.start) {
		return prevEmoji;
	}
	return undefined;
}

/** Active inline emoji completion context for whichever editable field currently owns keys. */
export function activeEmojiTarget(state: AppState): EmojiTarget | null {
	if (state.search !== null) {
		return null;
	}
	if (state.prompt !== null) {
		if (state.prompt.kind !== "edit") {
			return null;
		}
		const buffer = textBuffer(state.prompt.draft, state.prompt.selection);
		const completion = emojiCompletionFor(buffer, state.prompt.emoji?.dismissedAt ?? null);
		if (completion === null) {
			return null;
		}
		return {
			kind: "edit",
			buffer,
			completion,
			pick: clampEmojiPick(state.prompt.emoji?.pick ?? 0, completion.suggestions.length),
		};
	}
	if (state.focus !== "composer") {
		return null;
	}
	const buffer = textBuffer(state.draft, state.draftSelection);
	const completion = emojiCompletionFor(buffer, state.emoji?.dismissedAt ?? null);
	if (completion === null) {
		return null;
	}
	return {
		kind: "composer",
		buffer,
		completion,
		pick: clampEmojiPick(state.emoji?.pick ?? 0, completion.suggestions.length),
	};
}

function setTargetEmoji(
	state: AppState,
	target: EmojiTarget,
	emoji: EmojiPickerState | undefined,
): AppState {
	if (target.kind === "edit") {
		const prompt = state.prompt;
		if (prompt === null) {
			return state;
		}
		const { emoji: _dropped, ...base } = prompt;
		return {
			...state,
			prompt: { ...base, ...(emoji === undefined ? {} : { emoji }) },
		};
	}
	const { emoji: _dropped, ...rest } = state;
	return { ...rest, ...(emoji === undefined ? {} : { emoji }) };
}

export function reduceEmoji(state: AppState, action: EmojiAction): AppState {
	const target = activeEmojiTarget(state);
	if (target === null) {
		return state;
	}
	switch (action.type) {
		case "emoji-moved": {
			const count = target.completion.suggestions.length;
			const pick = (((target.pick + action.delta) % count) + count) % count;
			if (pick === target.pick) {
				return state;
			}
			return setTargetEmoji(state, target, pick === 0 ? undefined : { pick });
		}
		case "emoji-dismissed":
			return setTargetEmoji(state, target, { pick: 0, dismissedAt: target.completion.start });
		case "emoji-accepted": {
			const next = acceptEmojiCompletion(target.buffer, target.completion, target.pick);
			const nextSelection = selectionOf(next);
			if (target.kind === "edit") {
				const prompt = state.prompt;
				if (prompt === null) {
					return state;
				}
				const { selection: _sel, emoji: _emoji, ...base } = prompt;
				return {
					...state,
					prompt: {
						...base,
						draft: next.text,
						pick: 0,
						...(nextSelection === undefined ? {} : { selection: nextSelection }),
					},
				};
			}
			const { draftSelection: _sel, emoji: _emoji, ...rest } = state;
			return {
				...rest,
				draft: next.text,
				...(nextSelection === undefined ? {} : { draftSelection: nextSelection }),
				notice: state.notice?.kind === "queued" ? null : state.notice,
			};
		}
	}
}
