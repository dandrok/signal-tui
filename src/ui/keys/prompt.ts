import type { AppState } from "../../app/state";
import { selectionOf, textBuffer } from "../../domain/text-edit";
import { applyTextKey } from "./text-input";
import { action, type KeyLike, type KeyResult } from "./types";

/**
 * The open prompt, whatever it is asking.
 *
 * A delete is confirmed rather than typed; `open` has only a list and no field; all editable
 * prompts (`reaction`, `edit`, `forward`, `attach`, `new`) share `applyTextKey` for cursor
 * navigation, selection and shortcuts.
 */
export function promptKey(state: AppState, input: string, key: KeyLike): KeyResult {
	const prompt = state.prompt;
	if (prompt === null) {
		return null;
	}
	if (key.escape === true) {
		return action({ type: "prompt-cancelled" });
	}
	if (
		prompt.kind === "reaction" ||
		prompt.kind === "forward" ||
		prompt.kind === "attach" ||
		prompt.kind === "new" ||
		prompt.kind === "open"
	) {
		if (key.tab === true) {
			return action({ type: "prompt-moved", delta: key.shift === true ? -1 : 1 });
		}
		if (key.upArrow === true) {
			return action({ type: "prompt-moved", delta: -1 });
		}
		if (key.downArrow === true) {
			return action({ type: "prompt-moved", delta: 1 });
		}
	}
	if (prompt.kind === "open") {
		return key.return === true ? action({ type: "prompt-submitted" }) : null;
	}
	if (prompt.kind === "delete") {
		if (key.return === true || input === "y") {
			return action({ type: "prompt-submitted" });
		}
		return input === "n" ? action({ type: "prompt-cancelled" }) : null;
	}
	if (prompt.kind === "attach" && key.return === true) {
		const picked = prompt.paths?.[prompt.pick];
		return action(
			picked?.isDirectory === true
				? { type: "prompt-changed", value: `${picked.path}/` }
				: { type: "prompt-submitted" },
		);
	}
	if (key.return === true) {
		return action({ type: "prompt-submitted" });
	}
	const next = applyTextKey(textBuffer(prompt.draft, prompt.selection), input, key);
	if (next === null) {
		return null;
	}
	const selection = selectionOf(next);
	return action({
		type: "prompt-changed",
		value: next.text,
		...(selection === undefined ? {} : { selection }),
	});
}
