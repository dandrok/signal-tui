import type { MessageRef } from "../../domain/message-ref";
import type { Contact, ConversationId, Message, MessageId } from "../../domain/types";
import type { ReplyTarget, SignalBackend } from "../../ports/backend";
import type { MessageStore } from "../../ports/store";

/** Milliseconds source; injectable so expiry tests need no sleeps. */
export interface SessionDeps {
	readonly store: MessageStore;
	readonly backend: SignalBackend;
	readonly clock?: () => number;
}

/** What the UI needs to announce an arriving message, and nothing more. */
export interface IncomingNotice {
	/** The message as the store will keep it — the UI renders it through `describeBody`. */
	readonly message: Message;
	/** The name the cache knows for that conversation; empty when it has none yet. */
	readonly conversationName: string;
}

/**
 * A file to send: the path the engine reads, the name to show, and the size to show with it.
 *
 * The size is carried because the local echo is written from what was picked — the engine never
 * echoes a send back, so nothing else would tell the pane how big the file it just sent is.
 */
export interface SentFile {
	readonly path: string;
	readonly name: string;
	readonly size: number;
}

/**
 * Joins the transport to the cache: every backend event is persisted, then
 * listeners are told something changed. Writes are serialised through one queue
 * so a fast burst of envelopes cannot interleave and land out of order (a
 * message before the conversation that owns it would break the foreign key).
 */
export interface Session {
	start(): Promise<void>;
	stop(): Promise<void>;
	/** Sends `body`, optionally as a reply to an earlier message, optionally with one file. */
	send(
		conversationId: ConversationId,
		body: string,
		replyTo?: ReplyTarget,
		file?: SentFile,
	): Promise<void>;
	/** Adds our reaction to an earlier message, or takes it back when `isRemove`. */
	react(
		conversationId: ConversationId,
		target: MessageRef,
		emoji: string,
		isRemove?: boolean,
	): Promise<void>;
	/** Replaces the body of one of our messages, keeping the local echo. */
	edit(conversationId: ConversationId, target: MessageRef, body: string): Promise<void>;
	/** Deletes one of our messages for everyone, and for this device. */
	remove(conversationId: ConversationId, target: MessageRef): Promise<void>;
	/** Hides a message in this cache only; nothing goes on the wire. */
	hide(conversationId: ConversationId, messageId: MessageId): Promise<void>;
	/** Clears the unread count for a conversation the user is looking at. */
	markRead(conversationId: ConversationId): Promise<void>;
	/**
	 * Creates the empty conversation a first message will be sent from.
	 *
	 * A local row only: nothing is sent and nothing is created on the other side, because Signal
	 * has no "start a chat" — the first message is what makes the thread exist.
	 */
	startDirect(conversationId: ConversationId, name: string): Promise<void>;
	/** Everyone the account knows, for the picker that starts a conversation. */
	listContacts(): Promise<readonly Contact[]>;
	/**
	 * Who is writing in that conversation right now, or null.
	 *
	 * Read, not subscribed: it is state with an expiry, so the pane asks again when it wants a
	 * fresh answer. Nothing about it is stored, which is why a restart never shows it.
	 */
	typingIn(conversationId: ConversationId): string | null;
	/** Notifies the peer whether the user is actively typing in `conversationId` (best-effort, throttled). */
	sendTyping(conversationId: ConversationId, isTyping: boolean): Promise<void>;
	/** Resolves once every queued write has been applied. */
	flush(): Promise<void>;
	onChange(listener: () => void): () => void;
	/**
	 * Fires once per message that was *newly* stored and came from someone else — the
	 * event a notification is made of. A replayed envelope does not fire it, and neither
	 * does our own echo: the point is "something arrived that you have not seen".
	 */
	onIncoming(listener: (notice: IncomingNotice) => void): () => void;
	readonly errors: readonly string[];
}

/**
 * What every part of a session needs from the whole: the two ports, the clock, and the
 * three things that only exist once — the write queue, the redraw signal and the error log.
 *
 * The use cases in this folder take this instead of a dozen positional arguments, and they
 * never import each other.
 */
export interface SessionContext {
	readonly store: MessageStore;
	readonly backend: SignalBackend;
	readonly now: () => number;
	/** Serialised writes: one queue, so a message never lands before its conversation. */
	readonly enqueue: (work: () => Promise<void>) => Promise<void>;
	/** Tells the UI something in the cache changed. */
	readonly notify: () => void;
	/** Announces a newly stored incoming message to whoever listens for notifications. */
	readonly announce: (message: Message) => void;
	/** Records a failure for `session.errors`; never throws. */
	readonly record: (error: unknown) => void;
	/** The thread name learned from an earlier `conversation-updated`, or "". */
	readonly nameOf: (conversationId: ConversationId) => string;
	readonly learnName: (conversationId: ConversationId, name: string) => void;
	/**
	 * Marks `conversationId` as mid-send so post-submit draft clearing omits STOP while the
	 * send is pending, returning a finalizer called with whether the send succeeded (no trailing
	 * STOP on success; best-effort STOP on failure unless typing resumed in that thread).
	 */
	readonly clearSentTyping: (
		conversationId: ConversationId,
	) => (succeeded: boolean) => Promise<void>;
}
