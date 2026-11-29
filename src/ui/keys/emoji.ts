import { type AppState, activeEmojiTarget } from "../../app/state";
import { action, type KeyLike, type KeyResult } from "./types";

/**
 * Keyboard precedence while inline `:<emoji>` completion is open in the composer or edit prompt.
 *
 * Returning `null` lets regular typing and cursor movement keep editing `:query`; `↑`/`↓` toggle
 * suggestions, `Tab`/`⏎` accept, and `Esc` dismisses the picker before any outer cancel or focus
 * transition runs.
 */
export function emojiKey(state: AppState, key: KeyLike): KeyResult {
	if (activeEmojiTarget(state) === null) {
		return null;
	}
	if (key.upArrow === true) {
		return action({ type: "emoji-moved", delta: -1 });
	}
	if (key.downArrow === true) {
		return action({ type: "emoji-moved", delta: 1 });
	}
	if (key.tab === true) {
		return action(
			key.shift === true ? { type: "emoji-moved", delta: -1 } : { type: "emoji-accepted" },
		);
	}
	if (key.return === true) {
		return action({ type: "emoji-accepted" });
	}
	if (key.escape === true) {
		return action({ type: "emoji-dismissed" });
	}
	return null;
}
