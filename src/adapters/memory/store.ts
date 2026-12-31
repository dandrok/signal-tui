import type {
	Conversation,
	ConversationId,
	EditAuthor,
	Message,
	MessageId,
	Reaction,
	ReceiptState,
} from "../../domain/types";
import type { MessageStore } from "../../ports/store";
import { addUnread, clearUnread, mergeConversation, readExpiresInSeconds } from "./conversations";
import { deleteIn, editIn, purgeIn, reactIn, saveInto } from "./message-rules";
import {
	DEFAULT_LIMIT,
	readAllMessages,
	readConversations,
	readMessages,
	readMessagesBefore,
	readMessagesFrom,
	searchMessages,
} from "./read";
import { receiptIn } from "./receipts";
import { type InMemoryStoreOptions, initialContent } from "./seed";

/**
 * Test/demo store, shape-compatible with the SQLite adapter: the same five reads, the same
 * conversation rules and the same message rules, written over arrays instead of SQL.
 *
 * This class only holds the arrays and hands them over. `read.ts` answers the queries,
 * `conversations.ts` owns thread metadata, `message-rules.ts` owns everything that decides
 * what a message becomes on replay, an edit, a reaction, an expiry or a delete — the split the
 * SQLite adapter already had, so the two can be compared function by function.
 */
export class InMemoryStore implements MessageStore {
	#conversations: Conversation[];
	#messages: Message[];
	/** Keyed by message id: reactions arrive after the message, one list per message. */
	#reactions: Map<string, readonly Reaction[]> = new Map();
	/** Messages hidden on this device only; the rows stay, the reads skip them. */
	#hidden = new Set<MessageId>();

	constructor(options: InMemoryStoreOptions = {}) {
		const { conversations, messages } = initialContent(options);
		this.#conversations = conversations;
		this.#messages = messages;
	}

	#reads() {
		return [this.#messages, this.#reactions, this.#hidden] as const;
	}

	async listConversations(): Promise<readonly Conversation[]> {
		return readConversations(this.#conversations);
	}

	async listMessages(
		conversationId: ConversationId,
		limit = DEFAULT_LIMIT,
	): Promise<readonly Message[]> {
		return readMessages(...this.#reads(), conversationId, limit);
	}

	async listMessagesBefore(
		conversationId: ConversationId,
		beforeSentAt: number,
		limit = DEFAULT_LIMIT,
	): Promise<readonly Message[]> {
		return readMessagesBefore(...this.#reads(), conversationId, beforeSentAt, limit);
	}

	async listAllMessages(conversationId: ConversationId): Promise<readonly Message[]> {
		return readAllMessages(...this.#reads(), conversationId);
	}

	async listMessagesFrom(
		conversationId: ConversationId,
		fromSentAt: number,
		contextLimit = DEFAULT_LIMIT,
	): Promise<{ readonly messages: readonly Message[]; readonly hasMore: boolean }> {
		return readMessagesFrom(...this.#reads(), conversationId, fromSentAt, contextLimit);
	}

	async search(query: string, limit = 20): Promise<readonly Message[]> {
		return searchMessages(...this.#reads(), query, limit);
	}

	async upsertConversation(conversation: Conversation): Promise<void> {
		this.#conversations = mergeConversation(this.#conversations, conversation);
	}

	async expiresInSeconds(conversationId: ConversationId): Promise<number | undefined> {
		return readExpiresInSeconds(this.#conversations, conversationId);
	}

	async incrementUnread(conversationId: ConversationId, by: number): Promise<void> {
		this.#conversations = addUnread(this.#conversations, conversationId, by);
	}

	async markConversationRead(conversationId: ConversationId): Promise<boolean> {
		const { conversations, changed } = clearUnread(this.#conversations, conversationId);
		this.#conversations = conversations;
		return changed;
	}

	async saveMessage(message: Message): Promise<{ readonly inserted: boolean }> {
		const { messages, inserted } = saveInto(this.#messages, message);
		this.#messages = [...messages];
		return { inserted };
	}

	async applyEdit(
		conversationId: ConversationId,
		targetSentAt: number,
		editor: EditAuthor,
		body: string,
	): Promise<boolean> {
		const { messages, changed } = editIn(
			this.#messages,
			conversationId,
			targetSentAt,
			editor,
			body,
		);
		this.#messages = [...messages];
		return changed;
	}

	async purgeExpired(now: number): Promise<number> {
		const { messages, purged, dropped } = purgeIn(this.#messages, now);
		this.#messages = [...messages];
		for (const id of dropped) {
			this.#reactions.delete(id);
		}
		return purged;
	}

	async applyReaction(
		conversationId: ConversationId,
		targetSentAt: number,
		reaction: Reaction,
		isRemove: boolean,
	): Promise<boolean> {
		const { reactions, changed } = reactIn(
			this.#reactions,
			this.#messages,
			conversationId,
			targetSentAt,
			reaction,
			isRemove,
		);
		this.#reactions = new Map(reactions);
		return changed;
	}

	async markMessageDeleted(
		conversationId: ConversationId,
		messageId: MessageId,
		deleter: EditAuthor,
	): Promise<boolean> {
		const { messages, changed } = deleteIn(this.#messages, conversationId, messageId, deleter);
		if (!changed) {
			// Missing, already deleted, or written by somebody else: nothing moved, so the
			// session has no reason to redraw — and the reactions stay where they were.
			return false;
		}
		this.#messages = [...messages];
		// Reactions go with the text: a 👍 on a message nobody can read is noise. SQLite gets
		// the same result from its foreign key.
		this.#reactions.delete(messageId);
		return true;
	}

	async hideMessage(conversationId: ConversationId, messageId: MessageId): Promise<boolean> {
		const target = this.#messages.find(
			(entry) => entry.id === messageId && entry.conversationId === conversationId,
		);
		// A message that is not here, or already hidden, reports no change — the same answer
		// SQLite's guarded UPDATE gives, so both adapters redraw identically.
		if (target === undefined || this.#hidden.has(messageId)) {
			return false;
		}
		this.#hidden.add(messageId);
		return true;
	}

	async applyReceipt(
		timestamps: readonly number[],
		state: ReceiptState,
	): Promise<readonly ConversationId[]> {
		const { messages, changed } = receiptIn(this.#messages, timestamps, state);
		this.#messages = [...messages];
		return changed;
	}
}
