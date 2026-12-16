import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { render } from "ink-testing-library";
import { InMemoryStore } from "../src/adapters/memory/store";
import type { AppState } from "../src/app/state";
import { emptyState } from "../src/app/state";
import type { Conversation, Message } from "../src/domain/types";
import { SELF_AUTHOR_ID } from "../src/domain/types";
import { App } from "../src/ui/App";
import type { UpdateCheckContext } from "../src/ui/hooks/useUpdateCheck";
import { Root } from "../src/ui/Root";
import { plain } from "./helpers/frame";
import { waitFor } from "./helpers/wait";

const SIZES = ["columns", "rows"] as const;

function atTerminalSize(columns: number, rows: number): () => void {
	const sizes = { columns, rows };
	const restore = SIZES.map((key) => {
		const original = Object.getOwnPropertyDescriptor(process.stdout, key);
		Object.defineProperty(process.stdout, key, { value: sizes[key], configurable: true });
		return () => {
			if (original === undefined) {
				Reflect.deleteProperty(process.stdout, key);
				return;
			}
			Object.defineProperty(process.stdout, key, original);
		};
	});
	return () => {
		for (const undo of restore) {
			undo();
		}
	};
}

const conversation: Conversation = {
	id: "c1",
	name: "Madzia",
	unreadCount: 0,
	lastActivityAt: Date.UTC(2026, 10, 9, 10, 0),
};

const messages: readonly Message[] = Array.from({ length: 12 }, (_, index) => ({
	id: `c1:${index}`,
	conversationId: "c1",
	author: index % 2 === 0 ? "You" : "Madzia",
	body: `message ${index}`,
	sentAt: Date.UTC(2026, 10, 9, 11, 0) + index * 60_000,
	isOutgoing: index % 2 === 0,
	isDeleted: false,
	...(index % 2 === 0 ? { authorId: SELF_AUTHOR_ID } : {}),
}));

const sampleState: AppState = {
	...emptyState,
	conversations: [conversation],
	messagesByConversation: { c1: messages },
	selectedId: "c1",
	focus: "messages",
};

describe("UpdateBanner in App", () => {
	test("renders update notice without overflowing terminal frame height", () => {
		const restore = atTerminalSize(100, 24);
		try {
			const { lastFrame, unmount } = render(
				<App
					state={sampleState}
					dispatch={() => undefined}
					updateInfo={{ currentVersion: "0.9.0", latestVersion: "0.10.0" }}
				/>,
			);
			const frame = plain(lastFrame() ?? "");
			unmount();
			const lines = frame.split("\n");

			expect(lines.length).toBe(24);
			expect(Math.max(...lines.map((line) => line.length))).toBeLessThanOrEqual(100);
			expect(frame).toContain("[update] v0.10.0 available · run signal-tui update");
			expect(frame).toContain("Madzia (12)");
		} finally {
			restore();
		}
	});

	test("uses compact text on narrow terminals", () => {
		const restore = atTerminalSize(44, 16);
		try {
			const { lastFrame, unmount } = render(
				<App
					state={sampleState}
					dispatch={() => undefined}
					updateInfo={{ currentVersion: "0.9.0", latestVersion: "0.10.0" }}
				/>,
			);
			const frame = plain(lastFrame() ?? "");
			unmount();
			const lines = frame.split("\n");

			expect(lines.length).toBe(16);
			expect(frame).toContain("[update] v0.10.0 · signal-tui update");
		} finally {
			restore();
		}
	});
});

describe("Root useUpdateCheck integration", () => {
	let restore: () => void = () => undefined;

	beforeEach(() => {
		restore = atTerminalSize(100, 24);
	});

	afterEach(() => {
		restore();
	});

	test("shows cached update immediately without refreshing when fresh", () => {
		let refreshed = false;
		const checker: UpdateCheckContext = {
			enabled: () => true,
			cached: () => ({ currentVersion: "0.9.0", latestVersion: "0.10.0" }),
			isStale: () => false,
			refresh: async () => {
				refreshed = true;
				return null;
			},
		};

		const { lastFrame, unmount } = render(
			<Root store={new InMemoryStore()} write={() => undefined} updateCheck={checker} />,
		);
		const frame = plain(lastFrame() ?? "");
		unmount();

		expect(refreshed).toBe(false);
		expect(frame).toContain("[update] v0.10.0 available · run signal-tui update");
	});

	test("refreshes asynchronously when stale", async () => {
		const pending = Promise.withResolvers<{
			currentVersion: string;
			latestVersion: string;
		} | null>();

		const checker: UpdateCheckContext = {
			enabled: () => true,
			cached: () => null,
			isStale: () => true,
			refresh: () => pending.promise,
		};

		const { lastFrame, unmount } = render(
			<Root store={new InMemoryStore()} write={() => undefined} updateCheck={checker} />,
		);
		expect(plain(lastFrame() ?? "")).not.toContain("[update]");

		pending.resolve({ currentVersion: "0.9.0", latestVersion: "0.11.0" });
		await waitFor(
			() => plain(lastFrame() ?? "").includes("[update] v0.11.0 available"),
			"async update banner",
		);
		unmount();
	});

	test("aborts an in-flight refresh when unmounted", () => {
		let aborted = false;

		const checker: UpdateCheckContext = {
			enabled: () => true,
			cached: () => null,
			isStale: () => true,
			refresh: (signal) =>
				new Promise(() => {
					signal.addEventListener("abort", () => {
						aborted = true;
					});
				}),
		};

		const { unmount } = render(
			<Root store={new InMemoryStore()} write={() => undefined} updateCheck={checker} />,
		);
		expect(aborted).toBe(false);
		unmount();
		expect(aborted).toBe(true);
	});
});
