import { useEffect, useRef } from "react";
import type { Session } from "../../app/session";
import type { ConversationId } from "../../domain/types";

/**
 * Broadcasts our own typing state for the active composer without leaking phantom notices on
 * thread switches or focusing a pre-existing stale draft.
 */
export function useOutgoingTyping(
	session: Session | undefined,
	conversationId: ConversationId | undefined,
	isComposing: boolean,
	draft: string,
): void {
	const prevRef = useRef<{
		readonly session: Session | undefined;
		readonly conversationId: ConversationId | undefined;
		readonly isComposing: boolean;
		readonly draft: string;
	}>({ session, conversationId, isComposing, draft });
	const latestRef = useRef({ session, conversationId });
	latestRef.current = { session, conversationId };

	useEffect(() => {
		const prev = prevRef.current;
		prevRef.current = { session, conversationId, isComposing, draft };

		if (
			prev.session !== undefined &&
			prev.conversationId !== undefined &&
			(prev.session !== session || prev.conversationId !== conversationId || !isComposing)
		) {
			void prev.session.sendTyping(prev.conversationId, false);
		}

		if (session === undefined || conversationId === undefined || !isComposing) {
			return;
		}

		const sameThread = prev.session === session && prev.conversationId === conversationId;
		if (!sameThread || prev.draft === draft) {
			return;
		}

		void session.sendTyping(conversationId, draft.trim().length > 0);
	}, [session, conversationId, isComposing, draft]);

	useEffect(() => {
		return () => {
			const { session: currentSession, conversationId: currentId } = latestRef.current;
			if (currentSession !== undefined && currentId !== undefined) {
				void currentSession.sendTyping(currentId, false);
			}
		};
	}, []);
}
