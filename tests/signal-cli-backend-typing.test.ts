import { describe, expect, test } from "bun:test";
import { setup } from "./helpers/fake-rpc";

/**
 * Outgoing typing indicators over JSON-RPC (`SendTypingCommand`):
 * `recipient: [id]` for direct chats, `groupId: id` once the session has seen a group, and
 * `stop: true` only when ending typing (omitted on start because `--stop` is `storeTrue`).
 */
describe("SignalCliBackend sendTyping", () => {
	test("sends start and stop params for a direct chat", async () => {
		const { rpc, backend } = setup();

		await backend.sendTyping("uuid-alice", true);
		expect(rpc.requests.at(-1)).toEqual({
			method: "sendTyping",
			params: { recipient: ["uuid-alice"] },
		});
		expect(rpc.requests.at(-1)?.params).not.toHaveProperty("stop");

		await backend.sendTyping("uuid-alice", false);
		expect(rpc.requests.at(-1)).toEqual({
			method: "sendTyping",
			params: { recipient: ["uuid-alice"], stop: true },
		});
	});

	test("addresses a known group by groupId for start and stop", async () => {
		const { rpc, backend } = setup();
		await backend.start();
		rpc.emit("receive", {
			envelope: {
				sourceNumber: "+100****0000",
				sourceUuid: "uuid-alice",
				sourceName: "Alice",
				timestamp: 1,
				dataMessage: {
					timestamp: 1,
					message: "hello group",
					groupInfo: { groupId: "group-1", groupName: "Signal devs" },
				},
			},
		});

		await backend.sendTyping("group-1", true);
		expect(rpc.requests.at(-1)).toEqual({
			method: "sendTyping",
			params: { groupId: "group-1" },
		});

		await backend.sendTyping("group-1", false);
		expect(rpc.requests.at(-1)).toEqual({
			method: "sendTyping",
			params: { groupId: "group-1", stop: true },
		});
	});
});
