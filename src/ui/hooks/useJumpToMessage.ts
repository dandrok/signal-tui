import { useEffect } from "react";
import type { Action, JumpTarget } from "../../app/state";
import type { MessageStore } from "../../ports/store";
import { MESSAGE_PAGE } from "./useThreadMessages";

const describe = (error: unknown): string =>
	error instanceof Error ? error.message : String(error);

/**
 * Loads the thread slice covering a selected search hit (`sentAt` onward plus one
 * preceding context page) so the message pane can jump directly to historical results.
 */
export function useJumpToMessage(
	store: MessageStore,
	jumpTarget: JumpTarget | undefined,
	dispatch: (action: Action) => void,
): void {
	const conversationId = jumpTarget?.conversationId;
	const messageId = jumpTarget?.messageId;
	const sentAt = jumpTarget?.sentAt;

	useEffect(() => {
		if (conversationId === undefined || messageId === undefined || sentAt === undefined) {
			return;
		}
		let cancelled = false;
		void store
			.listMessagesFrom(conversationId, sentAt, MESSAGE_PAGE)
			.then(({ messages, hasMore }) => {
				if (!cancelled) {
					dispatch({
						type: "jump-loaded",
						conversationId,
						messageId,
						messages,
						hasMore,
					});
				}
			})
			.catch((error: unknown) => {
				if (cancelled) {
					return;
				}
				dispatch({ type: "jump-failed", conversationId, messageId });
				dispatch({
					type: "notice",
					notice: { kind: "info", text: `cannot open message: ${describe(error)}` },
				});
			});
		return () => {
			cancelled = true;
		};
	}, [store, conversationId, messageId, sentAt, dispatch]);
}
