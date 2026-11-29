import type { AppState } from "../../app/state";
import { selectionOf, textBuffer } from "../../domain/text-edit";
import { applyTextKey } from "./text-input";
import { action, type KeyLike, type KeyResult } from "./types";

/**
 * Search owns the keyboard while it is open: `applyTextKey` handles query edits and cursor
 * navigation, and the vertical arrows move through what came back.
 */
export function searchKey(state: AppState, input: string, key: KeyLike): KeyResult {
	if (key.escape === true) {
		return action({ type: "search-closed" });
	}
	if (key.return === true) {
		return action({ type: "search-selected" });
	}
	if (key.upArrow === true) {
		return action({ type: "search-moved", delta: -1 });
	}
	if (key.downArrow === true) {
		return action({ type: "search-moved", delta: 1 });
	}
	const next = applyTextKey(
		textBuffer(state.search?.query ?? "", state.search?.selection),
		input,
		key,
	);
	if (next === null) {
		return null;
	}
	const selection = selectionOf(next);
	return action({
		type: "search-changed",
		query: next.text,
		...(selection === undefined ? {} : { selection }),
	});
}
