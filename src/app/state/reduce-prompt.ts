import { sameSelection, selectionOf, type TextSelection, textBuffer } from "../../domain/text-edit";
import type { Contact } from "../../domain/types";
import type { AttachCandidate } from "../usecases/attach";
import { forwardMatches } from "../usecases/forward";
import { newChatRows } from "../usecases/new-chat";
import { reactionSuggestions } from "../usecases/react";
import { sameEmojiState, syncEmojiState } from "./reduce-emoji";
import type { AppState, PromptState } from "./types";

/**
 * The prompt: reaction, edit, delete-for-everyone, forward, attach.
 *
 * Nothing is sent here. The reducer decides that a prompt exists, what it points at and what
 * has been typed; the wiring resolves the target again before the send, so a row that was
 * deleted while the prompt was open is refused by the same predicate the key used.
 */

export function changePrompt(
	state: AppState,
	value: string,
	selection?: TextSelection,
	paths?: readonly AttachCandidate[],
): AppState {
	const prompt = state.prompt;
	if (prompt === null) {
		return state;
	}
	const nextSelection = selectionOf(textBuffer(value, selection));
	const textChanged = prompt.draft !== value;
	const nextEmoji =
		prompt.kind === "edit"
			? syncEmojiState(prompt.draft, prompt.selection, value, nextSelection, prompt.emoji)
			: prompt.emoji;
	if (
		!textChanged &&
		sameSelection(prompt.selection, nextSelection) &&
		sameEmojiState(prompt.emoji, nextEmoji) &&
		(paths === undefined || paths === prompt.paths)
	) {
		return state;
	}
	const { selection: _dropped, emoji: _droppedEmoji, ...base } = prompt;
	// Typing re-ranks suggestions so highlight resets to 0; cursor moves preserve pick.
	return {
		...state,
		prompt: {
			...base,
			draft: value,
			pick: textChanged ? 0 : prompt.pick,
			...(nextSelection === undefined ? {} : { selection: nextSelection }),
			...(paths === undefined ? {} : { paths }),
			...(nextEmoji === undefined ? {} : { emoji: nextEmoji }),
		},
	};
}

/**
 * What the arrow keys can walk in the open prompt, or 0 when the prompt has no list.
 *
 * The reaction prompt's list is emoji; the forward prompt's is the conversations it froze when
 * it opened; the attach prompt's is the directory listing the keystroke brought with it.
 * Reading the count from the same value the pane draws with is what keeps a highlight from
 * pointing past the end of a filter that just shrank.
 */
function pickableCount(prompt: PromptState): number {
	switch (prompt.kind) {
		case "reaction":
			return reactionSuggestions(prompt.draft, prompt.pick).emoji.length;
		case "forward":
			return forwardMatches(prompt.chats ?? [], prompt.draft, prompt.pick).matches.length;
		case "attach":
			return prompt.paths?.length ?? 0;
		case "open":
			return prompt.files?.length ?? 0;
		case "new":
			return newChatRows(prompt.contacts ?? [], prompt.draft).length;
		default:
			return 0;
	}
}

/** Arrow keys and tab walk the suggestions; a text field with no list ignores them. */
export function movePrompt(state: AppState, delta: number): AppState {
	const prompt = state.prompt;
	if (prompt === null) {
		return state;
	}
	const count = pickableCount(prompt);
	if (count === 0) {
		return state;
	}
	// Wrapping, because a five-item list is shorter than anyone's patience for clamping.
	const pick = (prompt.pick + delta + count) % count;
	return { ...state, prompt: { ...prompt, pick } };
}

/**
 * The contacts a `new` prompt asked for, arriving after the prompt opened.
 *
 * The draft is kept as it is: a keystroke typed while the read was in flight is the user narrowing
 * a list they expected to be there, and dropping it would make the picker ignore the first letters
 * typed. A prompt that closed in the meantime is not reopened by a late answer.
 */
export function attachContacts(state: AppState, contacts: readonly Contact[]): AppState {
	const prompt = state.prompt;
	if (prompt === null || prompt.kind !== "new") {
		return state;
	}
	return { ...state, prompt: { ...prompt, contacts } };
}

export function cancelPrompt(state: AppState): AppState {
	return state.prompt === null ? state : { ...state, prompt: null };
}

/**
 * Consent to launch files, granted by the first confirmed open and kept for the run.
 *
 * Returns the same object when it is already true, like every other no-op path here: a state
 * that changes identity for nothing re-renders the panes and re-runs the effects that depend
 * on it.
 */
export function allowFiles(state: AppState): AppState {
	return state.filesMayOpen === true ? state : { ...state, filesMayOpen: true };
}

/**
 * Closing the prompt is all the reducer does: the send is a side effect, and only the wiring
 * knows the session. A prompt whose draft turned out to be unusable is closed the same way,
 * with a notice from the wiring — and a directory in an attach prompt never reaches here,
 * because the keymap descends into it instead.
 */
export function submitPrompt(state: AppState): AppState {
	return state.prompt === null ? state : { ...state, prompt: null };
}
