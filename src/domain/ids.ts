import type { ConversationId } from "./types";

/**
 * Whether a conversation id names a single peer, which is what a receipt or a quote author
 * has to be.
 *
 * `sendReceipt` resolves its recipient as a phone number or a UUID, so a group id cannot be
 * passed through unchanged; the same test decides whether a direct chat's conversation id
 * can stand in for a message author that was never cached. It lives in `domain` because
 * both the reply rules and the session need it, and neither owns it.
 */
const DIRECT_PHONE_PATTERN = /^\+?\d{5,15}$/;
const E164_ACCOUNT_PATTERN = /^\+[1-9]\d{6,14}$/;
const UUID_HYPHENATED_PATTERN =
	/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const UUID_COMPACT_PATTERN = /^[0-9a-fA-F]{32}$/;

/**
 * Canonicalize a UUID or 32-char dashless ACI to lowercase 8-4-4-4-12 form (matching `signal-cli`'s
 * `AccountIdentifier.normalize`), or return `null` when invalid.
 */
export function normalizeUuid(value: string): string | null {
	if (UUID_HYPHENATED_PATTERN.test(value)) {
		return value.toLowerCase();
	}
	if (UUID_COMPACT_PATTERN.test(value)) {
		const lower = value.toLowerCase();
		return `${lower.slice(0, 8)}-${lower.slice(8, 12)}-${lower.slice(12, 16)}-${lower.slice(16, 20)}-${lower.slice(20)}`;
	}
	return null;
}

/**
 * Normalize an account identifier (`+E.164` phone number or UUID/ACI) to match `signal-cli`'s
 * `AccountIdentifier.normalize`, or return `null` when invalid.
 */
export function normalizeAccountId(value: string): string | null {
	if (E164_ACCOUNT_PATTERN.test(value)) {
		return value;
	}
	return normalizeUuid(value);
}

export function isDirectConversationId(conversationId: ConversationId): boolean {
	return DIRECT_PHONE_PATTERN.test(conversationId) || normalizeUuid(conversationId) !== null;
}
