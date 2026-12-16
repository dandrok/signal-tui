import { describe, expect, test } from "bun:test";
import { isDirectConversationId, normalizeAccountId, normalizeUuid } from "../src/domain/ids";

describe("normalizeUuid", () => {
	test("lowercases standard 8-4-4-4-12 UUIDs", () => {
		expect(normalizeUuid("A6B28482-2E32-83D0-7F23-91360A4C2B91")).toBe(
			"a6b28482-2e32-83d0-7f23-91360a4c2b91",
		);
	});

	test("canonicalizes 32-char dashless hex to lowercase 8-4-4-4-12", () => {
		expect(normalizeUuid("A6B284822E3283D07F2391360A4C2B91")).toBe(
			"a6b28482-2e32-83d0-7f23-91360a4c2b91",
		);
		expect(normalizeUuid("12345678901234567890123456789012")).toBe(
			"12345678-9012-3456-7890-123456789012",
		);
	});

	test("rejects malformed lengths, all-hyphens, and misplaced hyphens", () => {
		for (const bad of [
			"--------------------------------",
			"------------------------------------",
			"a6b28482-2e32-83d0-7f23-91360a4c2b9",
			"a6b284822-e32-83d0-7f23-91360a4c2b91",
			"a6b284822e3283d07f2391360a4c2b910",
			"g6b28482-2e32-83d0-7f23-91360a4c2b91",
			" a6b28482-2e32-83d0-7f23-91360a4c2b91",
			"",
		]) {
			expect(normalizeUuid(bad)).toBeNull();
		}
	});
});

describe("normalizeAccountId", () => {
	test("accepts +E.164 phone numbers and normalizes ACIs", () => {
		expect(normalizeAccountId("+48123456789")).toBe("+48123456789");
		expect(normalizeAccountId("A6B284822E3283D07F2391360A4C2B91")).toBe(
			"a6b28482-2e32-83d0-7f23-91360a4c2b91",
		);
	});

	test("rejects bare numbers without + and invalid inputs", () => {
		for (const bad of ["48123456789", "+01234567", "+48123", "+1234567890123456", "+", ""]) {
			expect(normalizeAccountId(bad)).toBeNull();
		}
	});
});

describe("isDirectConversationId", () => {
	test("accepts E.164/local digits within 5..15 digits and strict UUID/32-hex IDs", () => {
		expect(isDirectConversationId("+48123456789")).toBe(true);
		expect(isDirectConversationId("48123456789")).toBe(true);
		expect(isDirectConversationId("A6B28482-2E32-83D0-7F23-91360A4C2B91")).toBe(true);
		expect(isDirectConversationId("a6b284822e3283d07f2391360a4c2b91")).toBe(true);
	});

	test("rejects group base64 IDs, malformed UUID strings, and overlong digits", () => {
		for (const id of [
			"group-1",
			"--------------------------------",
			"1234",
			"1234567890123456",
			"Zm9vYmFyYmF6cXV4MTIzNDU2Nzg5MDEyMzQ1Njc4OTA=",
		]) {
			expect(isDirectConversationId(id)).toBe(false);
		}
	});
});
