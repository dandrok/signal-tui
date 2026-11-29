import type { AppState } from "../../app/state";
import { selectionOf, textBuffer } from "../../domain/text-edit";
import { applyTextKey } from "./text-input";
import { action, type KeyLike, type KeyResult } from "./types";

/**
 * The composer: printable keys and editing shortcuts mutate the draft buffer, `⏎` sends it,
 * and escape steps back out of the box — or drops a reply target first.
 */
export function composerKey(state: AppState, input: string, key: KeyLike): KeyResult {
	if (key.return === true) {
		return action({ type: "draft-submitted" });
	}
	if (key.escape === true) {
		return action(
			state.replyToId === null ? { type: "focus", focus: "messages" } : { type: "reply-cancelled" },
		);
	}
	const next = applyTextKey(textBuffer(state.draft, state.draftSelection), input, key);
	if (next === null) {
		return null;
	}
	const selection = selectionOf(next);
	return action({
		type: "draft-changed",
		value: next.text,
		...(selection === undefined ? {} : { selection }),
	});
}
