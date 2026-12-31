import { sameSelection, selectionOf, textBuffer } from "../../domain/text-edit";
import { anchorScroll } from "./reduce-history";
import type { Action, AppState } from "./types";

/**
 * Search is a mode, not a pane: while it is open the keyboard belongs to it.
 *
 * The query is local FTS, so every keystroke runs one; a new query clears the previous hits
 * because showing them would suggest they answer what is being typed now.
 */

type SearchAction = Extract<
	Action,
	{
		type:
			| "search-opened"
			| "search-closed"
			| "search-changed"
			| "search-results"
			| "search-moved"
			| "search-selected";
	}
>;

export function reduceSearch(state: AppState, action: SearchAction): AppState {
	switch (action.type) {
		case "search-opened": {
			const { jumpTarget: _dropped, ...rest } = state;
			return {
				...rest,
				focus: "conversations",
				search: { query: "", results: [], selectedIndex: 0, ran: false },
			};
		}
		case "search-closed":
			return state.search === null ? state : { ...state, search: null };
		case "search-changed": {
			if (state.search === null) {
				return state;
			}
			const nextSelection = selectionOf(textBuffer(action.query, action.selection));
			const textChanged = state.search.query !== action.query;
			if (!textChanged && sameSelection(state.search.selection, nextSelection)) {
				return state;
			}
			const { selection: _dropped, ...base } = state.search;
			return {
				...state,
				search: textChanged
					? {
							query: action.query,
							...(nextSelection === undefined ? {} : { selection: nextSelection }),
							results: [],
							selectedIndex: 0,
							ran: false,
						}
					: {
							...base,
							...(nextSelection === undefined ? {} : { selection: nextSelection }),
						},
			};
		}
		case "search-results": {
			if (state.search === null) {
				return state;
			}
			const last = Math.max(0, action.results.length - 1);
			return {
				...state,
				search: {
					...state.search,
					results: action.results,
					selectedIndex: Math.min(state.search.selectedIndex, last),
					ran: true,
				},
			};
		}
		case "search-moved": {
			if (state.search === null || state.search.results.length === 0) {
				return state;
			}
			const last = state.search.results.length - 1;
			const next = Math.min(last, Math.max(0, state.search.selectedIndex + action.delta));
			return next === state.search.selectedIndex
				? state
				: { ...state, search: { ...state.search, selectedIndex: next } };
		}
		case "search-selected": {
			const hit =
				state.search === null ? undefined : state.search.results[state.search.selectedIndex];
			if (hit === undefined) {
				return state;
			}
			// Jump by conversation, not by row: the hit's conversation is what the user picked,
			// and an index would go stale the moment the list reorders.
			const known = state.conversations.some((entry) => entry.id === hit.conversationId);
			const nextSelectedId = known ? hit.conversationId : state.selectedId;
			const { jumpTarget: _dropped, ...base } = state;
			if (!known || nextSelectedId === null) {
				return {
					...base,
					search: null,
					selectedId: nextSelectedId,
					scroll: 0,
					focus: "conversations",
				};
			}
			const loaded = state.messagesByConversation[nextSelectedId] ?? [];
			const alreadyLoaded = loaded.some((entry) => entry.id === hit.id);
			const switched = nextSelectedId !== state.selectedId;
			return {
				...base,
				search: null,
				selectedId: nextSelectedId,
				scroll: alreadyLoaded ? anchorScroll(loaded, hit.id, 0) : 0,
				focus: "messages",
				replyToId: switched ? null : state.replyToId,
				prompt: switched ? null : state.prompt,
				olderRequested: false,
				...(alreadyLoaded && !switched
					? {}
					: {
							jumpTarget: {
								conversationId: nextSelectedId,
								messageId: hit.id,
								sentAt: hit.sentAt,
							},
						}),
			};
		}
		default:
			return state;
	}
}
