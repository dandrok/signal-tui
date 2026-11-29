import type { AttachCandidate } from "../usecases/attach";
import { forwardTargets } from "../usecases/forward";
import type { OpenFile } from "../usecases/open";
import { refusalFor } from "./prompt-refusals";
import { pointedMessage, selectedConversation } from "./selectors";
import type { AppState, PromptKind } from "./types";

/**
 * Opens a prompt.
 *
 * An edit starts from the body it would replace — pressing `e` and typing should change the
 * text, not retype it — while a reaction and a forward start empty: the first because there is
 * nothing to prefill, the second because an empty filter is every conversation.
 *
 * An attach prompt is the one that names no row: a file goes to the conversation, so it opens
 * with the listing the caller already read (`paths`) and no target.
 */
export function openPrompt(
	state: AppState,
	kind: PromptKind,
	paths?: readonly AttachCandidate[],
	files?: readonly OpenFile[],
): AppState {
	// The one prompt that is not about the thread on screen: starting a conversation is what you do
	// when the thread you want does not exist yet, and the list may be empty on a fresh account.
	if (kind === "new") {
		return { ...state, prompt: { kind, targetId: null, draft: "", pick: 0 } };
	}
	const conversation = selectedConversation(state);
	if (conversation === undefined) {
		return state;
	}
	if (kind === "attach") {
		return {
			...state,
			prompt: {
				kind,
				targetId: null,
				draft: "",
				pick: 0,
				...(paths === undefined ? {} : { paths }),
			},
		};
	}

	const target = pointedMessage(state);
	if (target === undefined) {
		return state;
	}
	const refusal = refusalFor(kind, target, conversation.id);
	if (refusal !== null) {
		// A prompt that does not open has to say so: the key was pressed on a message the
		// status line had just stopped advertising, and silence reads as a broken key.
		return { ...state, notice: { kind: "info", text: refusal } };
	}
	return {
		...state,
		// An edit starts from the body it replaces; a reaction starts with the picker on its
		// best suggestion, so `x` then `⏎` is a complete action. A forward freezes the list it
		// offers, so the row that is highlighted now is the row the confirm sends to — and an
		// open freezes the files it was handed for the same reason: `⏎` opens what is on screen.
		prompt: {
			kind,
			targetId: target.id,
			draft: kind === "edit" ? target.body : "",
			pick: 0,
			...(kind === "forward"
				? { chats: forwardTargets(state.conversations, conversation.id) }
				: {}),
			...(kind === "open" && files !== undefined ? { files } : {}),
		},
	};
}
