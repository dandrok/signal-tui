import type { TextSelection } from "../../domain/text-edit";
import type { Contact, Conversation, ConversationId, Message, MessageId } from "../../domain/types";
import type { AttachCandidate } from "../usecases/attach";
import type { OpenFile } from "../usecases/open";
import type { EmojiPickerState, PromptKind, PromptState } from "./prompt-types";
import type { JumpTarget, SearchState } from "./search-types";

/**
 * The shape of app state, and the vocabulary its transitions speak.
 *
 * Split from `state.ts` when the reducer passed the file cap. Types only, so the module
 * graph stays one-directional at runtime: nothing here can call into the reducer.
 */

export type Focus = "conversations" | "messages" | "composer";

/** Notices are typed so a transient send confirmation is never confused with an error. */
export type NoticeKind = "queued" | "info";

export interface Notice {
	readonly kind: NoticeKind;
	readonly text: string;
}

export type { EmojiPickerState, JumpTarget, PromptKind, PromptState, SearchState };

export interface AppState {
	readonly conversations: readonly Conversation[];
	readonly messagesByConversation: Readonly<Record<ConversationId, readonly Message[]>>;
	/**
	 * Which conversation is selected, by id rather than by its row in the list.
	 *
	 * The list is ordered by activity, so it reorders whenever a message arrives or is
	 * sent: an index would then point at whoever moved into that row, and the message
	 * pane would silently switch to a different person. The selection is about a
	 * conversation, so it has to survive the list moving.
	 */
	readonly selectedId: ConversationId | null;
	readonly focus: Focus;
	/** Messages hidden above the window; `0` is pinned to the newest. */
	readonly scroll: number;
	readonly draft: string;
	/** Cursor and selection in `draft` when not collapsed at the end. */
	readonly draftSelection?: TextSelection;
	/** Ephemeral inline `:<emoji>` completion state for the composer draft. */
	readonly emoji?: EmojiPickerState;
	/**
	 * The message the draft answers, if any. An id rather than the message: the row it
	 * names can be edited or deleted while the reply is being written, and the pane must
	 * then show what actually happened to it.
	 */
	readonly replyToId: MessageId | null;
	/**
	 * True while the pane is waiting for the page above the oldest message it has. Set by
	 * the key that walks back, cleared by the load — one request at a time, so holding the
	 * key cannot queue a read per repeat.
	 */
	readonly olderRequested: boolean;
	/**
	 * Conversations whose history has been walked to the beginning. Absent means "there may
	 * be more": the pane cannot know until a page comes back short.
	 */
	readonly historyComplete: Readonly<Record<ConversationId, true>>;
	readonly notice: Notice | null;
	readonly search: SearchState | null;
	readonly jumpTarget?: JumpTarget;
	readonly prompt: PromptState | null;
	/**
	 * True once the user confirmed that `o` may launch a file, for the rest of this run.
	 *
	 * Asked once rather than every time: the question is about the *client's* behaviour, not
	 * about one file, and a confirm on every press would make the key not worth having. It is
	 * deliberately not a preference — nothing is written to the config, so a new shell starts
	 * by asking again, and consent given in a demo mode never outlives the session.
	 */
	readonly filesMayOpen?: true;
}

export type Action =
	| { readonly type: "conversations-loaded"; readonly conversations: readonly Conversation[] }
	| {
			readonly type: "messages-loaded";
			readonly conversationId: ConversationId;
			readonly messages: readonly Message[];
	  }
	| { readonly type: "move-selection"; readonly delta: number }
	| { readonly type: "focus"; readonly focus: Focus }
	| { readonly type: "focus-next" }
	| { readonly type: "focus-prev" }
	| { readonly type: "scroll-moved"; readonly delta: number }
	| {
			readonly type: "draft-changed";
			readonly value: string;
			readonly selection?: TextSelection;
	  }
	| { readonly type: "draft-submitted" }
	/**
	 * The composer's contents went out another way — a file sent with the words already typed.
	 * Nothing is sent by this action: it only stops the composer from still holding text that
	 * has already left.
	 */
	| { readonly type: "composer-cleared" }
	/**
	 * A send failed, so the words that went with it come back — into an empty box only, because
	 * anything typed since is newer than what failed.
	 */
	| {
			readonly type: "composer-restored";
			readonly draft: string;
			readonly replyToId: MessageId | null;
	  }
	/** Asks for the page above the oldest loaded message. */
	| { readonly type: "older-requested" }
	/** The read failed: the pane must be able to ask again after a transient error. */
	| { readonly type: "older-failed" }
	/** A message older than the loaded history arrived: the thread may have more behind it. */
	| { readonly type: "history-invalidated"; readonly conversationId: ConversationId }
	| {
			readonly type: "older-loaded";
			readonly conversationId: ConversationId;
			readonly messages: readonly Message[];
			/** False when the store returned a short page: that was the beginning. */
			readonly hasMore: boolean;
	  }
	/** Answers the message the pane is pointing at; the reducer resolves which one. */
	| { readonly type: "reply-started" }
	| { readonly type: "reply-cancelled" }
	| { readonly type: "emoji-moved"; readonly delta: number }
	| { readonly type: "emoji-accepted" }
	| { readonly type: "emoji-dismissed" }
	/** Opens a prompt on the message the pane points at, if that message can take one. */
	| {
			readonly type: "prompt-opened";
			readonly kind: PromptKind;
			/** The listing the attach prompt starts with, read from the input, not here. */
			readonly paths?: readonly AttachCandidate[];
			/** The files an open prompt offers, read from the disk by the wiring before this. */
			readonly files?: readonly OpenFile[];
	  }
	| { readonly type: "prompt-cancelled" }
	| {
			readonly type: "prompt-changed";
			readonly value: string;
			readonly selection?: TextSelection;
			/** What the new draft matches, for the one prompt whose list is a directory. */
			readonly paths?: readonly AttachCandidate[];
	  }
	/** Moves the highlight through what is suggested for the current draft. */
	| { readonly type: "prompt-moved"; readonly delta: number }
	/** The list a `new` prompt asked for has arrived; the same prompt, now with something to offer. */
	| { readonly type: "prompt-contacts"; readonly contacts: readonly Contact[] }
	/** The prompt was confirmed: whatever can be sent, is sent by the wiring. */
	| { readonly type: "prompt-submitted" }
	/** Hides the message the pane points at, in this cache only. Resolved by the wiring. */
	| { readonly type: "hide-requested" }
	/**
	 * `o`: open the file on the pointed row. Resolved by the wiring, because the verdict needs
	 * the filesystem the reducer does not have.
	 */
	| { readonly type: "open-requested" }
	/**
	 * The first open in this run was confirmed, so the rest may launch without asking. A
	 * transition, not an effect: `o` reads it on the next keystroke.
	 */
	| { readonly type: "files-may-open" }
	| { readonly type: "notice"; readonly notice: Notice | null }
	| { readonly type: "search-opened" }
	| { readonly type: "search-closed" }
	| {
			readonly type: "search-changed";
			readonly query: string;
			readonly selection?: TextSelection;
	  }
	| { readonly type: "search-results"; readonly results: readonly Message[] }
	| { readonly type: "search-moved"; readonly delta: number }
	| { readonly type: "search-selected" }
	| {
			readonly type: "jump-loaded";
			readonly conversationId: ConversationId;
			readonly messageId: MessageId;
			readonly messages: readonly Message[];
			readonly hasMore: boolean;
	  }
	| {
			readonly type: "jump-failed";
			readonly conversationId: ConversationId;
			readonly messageId: MessageId;
	  }
	/**
	 * Selects a conversation by id, for the one case where the list has not caught up yet: a
	 * thread created from the `new` prompt is written by the session, and the reload that follows
	 * would otherwise keep whatever was selected before.
	 */
	| { readonly type: "conversation-selected"; readonly id: ConversationId };
