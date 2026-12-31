import { describe, expect, test } from "bun:test";
import { render } from "ink-testing-library";
import { InMemoryStore } from "../src/adapters/memory/store";
import { Root } from "../src/ui/Root";
import { plain } from "./helpers/frame";

const tick = (ms = 120): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Renders `Root`, not `App`: this is the only test where a keystroke travels
 * through the real store and back into a frame, so deleting the store.search
 * call fails here.
 */
describe("search through the real store", () => {
	test("typing a query shows matching messages from the cache", async () => {
		const { stdin, lastFrame, unmount } = render(<Root store={new InMemoryStore()} />);
		await tick();

		stdin.write("/");
		await tick();
		stdin.write("dinner");
		await tick();

		const frame = plain(lastFrame() ?? "");
		expect(frame).toContain("Search  dinner");
		// The actual demo message, not just the query echoed in the header: this fails
		// if the store-to-results path is broken.
		expect(frame).toContain("Mum: dinner at 7?");
		unmount();
	});

	test("a query with no matches says so", async () => {
		const { stdin, lastFrame, unmount } = render(<Root store={new InMemoryStore()} />);
		await tick();

		stdin.write("/");
		await tick();
		stdin.write("zzzzzznotfound");
		await tick();

		expect(plain(lastFrame() ?? "")).toContain("no matches");
		unmount();
	});

	test("escape closes search and restores the conversation list", async () => {
		const { stdin, lastFrame, unmount } = render(<Root store={new InMemoryStore()} />);
		await tick();

		stdin.write("/");
		await tick();
		expect(plain(lastFrame() ?? "")).toContain("Search");

		stdin.write("\u001B");
		await tick();

		expect(plain(lastFrame() ?? "")).toContain("Conversations");
		unmount();
	});

	test("pressing enter jumps to the hit conversation and points to the selected message", async () => {
		const { stdin, lastFrame, unmount } = render(<Root store={new InMemoryStore()} />);
		await tick();

		stdin.write("/");
		await tick();
		stdin.write("dinner");
		await tick();
		stdin.write("\r");
		await tick();

		const frame = plain(lastFrame() ?? "");
		expect(frame).toContain("Family (3)");
		// `m-6` ("dinner at 7?") is older than `m-7` ("message deleted") at the tail;
		// the cursor must point to `m-6`, not stay pinned at `scroll: 0`.
		expect(frame).toContain("▸ 10:07 Mum");
		expect(frame).toContain("dinner at 7?");
		unmount();
	});

	test("pressing enter on an older message beyond the initial page loads history and shows it", async () => {
		const store = new InMemoryStore({ seed: false });
		const base = Date.parse("2026-10-22T10:00:00Z");
		await store.upsertConversation({
			id: "c-latest",
			name: "Latest Chat",
			unreadCount: 0,
			lastActivityAt: base + 200_000,
		});
		await store.saveMessage({
			id: "c-latest:1",
			conversationId: "c-latest",
			author: "Bob",
			body: "recent chat",
			sentAt: base + 200_000,
			isOutgoing: false,
			isDeleted: false,
		});
		await store.upsertConversation({
			id: "c-archive",
			name: "Archive Chat",
			unreadCount: 0,
			lastActivityAt: base + 120_000,
		});
		for (let index = 0; index < 120; index += 1) {
			await store.saveMessage({
				id: `c-archive:${base + index * 1_000}`,
				conversationId: "c-archive",
				author: "Alice",
				authorId: "uuid-alice",
				body: index === 5 ? "golden needle in history" : `filler-${index}`,
				sentAt: base + index * 1_000,
				isOutgoing: false,
				isDeleted: false,
			});
		}

		const { stdin, lastFrame, unmount } = render(<Root store={store} />);
		await tick();

		stdin.write("/");
		await tick();
		stdin.write("golden needle");
		await tick();
		stdin.write("\r");
		await tick();

		const frame = plain(lastFrame() ?? "");
		expect(frame).toContain("Archive Chat (120)");
		expect(frame).toContain("golden needle in history");
		expect(frame).not.toContain("filler-119");
		unmount();
	});
});
