import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
	detectInstallMethod,
	fetchLatestVersion,
	getCachedUpdate,
	isNewerVersion,
	isUpdateCacheStale,
	parseSemver,
	readUpdateCache,
	refreshUpdateCache,
	shouldCheckForUpdates,
	UPDATE_CHECK_TTL_MS,
	updateCachePath,
	writeUpdateCache,
} from "../src/app/update";

describe("semver comparison", () => {
	test("parses semver strings with optional v prefix and metadata", () => {
		expect(parseSemver("0.9.0")).toEqual({
			major: 0,
			minor: 9,
			patch: 0,
			prerelease: undefined,
		});
		expect(parseSemver("v1.2.3-beta.1+build42")).toEqual({
			major: 1,
			minor: 2,
			patch: 3,
			prerelease: "beta.1",
		});
		expect(parseSemver("not-a-version")).toBeNull();
	});

	test("compares major, minor, patch, and prerelease versions", () => {
		expect(isNewerVersion("0.10.0", "0.9.0")).toBe(true);
		expect(isNewerVersion("1.0.0", "0.99.99")).toBe(true);
		expect(isNewerVersion("0.9.1", "0.9.0")).toBe(true);
		expect(isNewerVersion("0.9.0", "0.9.0-rc.1")).toBe(true);
		expect(isNewerVersion("0.10.0-beta.2", "0.10.0-beta.1")).toBe(true);
		expect(isNewerVersion("0.10.0-alpha.beta", "0.10.0-alpha.1")).toBe(true);

		expect(isNewerVersion("0.9.0", "0.9.0")).toBe(false);
		expect(isNewerVersion("0.8.9", "0.9.0")).toBe(false);
		expect(isNewerVersion("1.0.0-alpha.1", "0.9.0")).toBe(false);
		expect(isNewerVersion("0.10.0-beta.1", "0.10.0-beta.2")).toBe(false);
		expect(isNewerVersion("invalid", "0.9.0")).toBe(false);
	});
});

describe("shouldCheckForUpdates", () => {
	test("skips checks in test mode, CI, or when opt-out env vars are set", () => {
		expect(shouldCheckForUpdates({}, true)).toBe(false);
		expect(shouldCheckForUpdates({ NO_UPDATE_NOTIFIER: "1" }, false)).toBe(false);
		expect(shouldCheckForUpdates({ NO_UPDATE_NOTIFIER: "yes" }, false)).toBe(false);
		expect(shouldCheckForUpdates({ SIGNAL_TUI_NO_UPDATE_CHECK: "true" }, false)).toBe(false);
		expect(shouldCheckForUpdates({ CI: "true" }, false)).toBe(false);
		expect(shouldCheckForUpdates({ NO_UPDATE_NOTIFIER: "false" }, false)).toBe(true);
		expect(shouldCheckForUpdates({ SIGNAL_TUI_NO_UPDATE_CHECK: "0" }, false)).toBe(true);
		expect(shouldCheckForUpdates({}, false)).toBe(true);
	});
});

describe("update cache", () => {
	test("uses XDG_CACHE_HOME or ~/.cache fallback", () => {
		expect(updateCachePath({ XDG_CACHE_HOME: "/xdg-cache" }, "/home/u")).toBe(
			"/xdg-cache/signal-tui/update-check.json",
		);
		expect(updateCachePath({}, "/home/u")).toBe("/home/u/.cache/signal-tui/update-check.json");
	});

	test("reads, writes, and tolerates corrupt cache files", () => {
		const dir = mkdtempSync(join(tmpdir(), "signal-tui-update-cache-"));
		try {
			const file = join(dir, "nested", "update-check.json");
			expect(readUpdateCache(file)).toBeUndefined();

			writeUpdateCache({ lastCheckedAt: 1_700_000_000_000, latestVersion: "0.10.0" }, file);
			expect(readUpdateCache(file)).toEqual({
				lastCheckedAt: 1_700_000_000_000,
				latestVersion: "0.10.0",
			});
			expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({
				lastCheckedAt: 1_700_000_000_000,
				latestVersion: "0.10.0",
			});

			writeFileSync(file, "{bad json");
			expect(readUpdateCache(file)).toBeUndefined();
			writeFileSync(file, JSON.stringify({ lastCheckedAt: "nope", latestVersion: 42 }));
			expect(readUpdateCache(file)).toBeUndefined();
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	test("evaluates staleness across missing, fresh, expired, and skewed clocks", () => {
		const now = 1_700_000_000_000;
		expect(isUpdateCacheStale(undefined, now)).toBe(true);
		expect(isUpdateCacheStale({ lastCheckedAt: now - 1000, latestVersion: "0.9.0" }, now)).toBe(
			false,
		);
		expect(
			isUpdateCacheStale({ lastCheckedAt: now - UPDATE_CHECK_TTL_MS, latestVersion: "0.9.0" }, now),
		).toBe(true);
		expect(isUpdateCacheStale({ lastCheckedAt: now + 5000, latestVersion: "0.9.0" }, now)).toBe(
			true,
		);
	});

	test("returns cached update only while currentVersion lags latestVersion", () => {
		expect(getCachedUpdate("0.9.0", { lastCheckedAt: 100, latestVersion: "0.10.0" })).toEqual({
			currentVersion: "0.9.0",
			latestVersion: "0.10.0",
		});
		expect(getCachedUpdate("0.10.0", { lastCheckedAt: 100, latestVersion: "0.10.0" })).toBeNull();
	});

	test("skips network when fresh and preserves existing cache on error", async () => {
		const now = 1_700_000_000_000;
		let fetches = 0;
		const written: Array<{ lastCheckedAt: number; latestVersion: string }> = [];

		const fresh = await refreshUpdateCache({
			currentVersion: "0.9.0",
			cache: { lastCheckedAt: now - 5000, latestVersion: "0.10.0" },
			now,
			fetchLatest: async () => {
				fetches++;
				return "0.11.0";
			},
			writeCache: (next) => written.push(next),
		});
		expect(fresh).toEqual({ currentVersion: "0.9.0", latestVersion: "0.10.0" });
		expect(fetches).toBe(0);

		const offlineStale = await refreshUpdateCache({
			currentVersion: "0.9.0",
			cache: { lastCheckedAt: now - UPDATE_CHECK_TTL_MS, latestVersion: "0.10.0" },
			now,
			fetchLatest: async () => {
				fetches++;
				return null;
			},
			writeCache: (next) => written.push(next),
		});
		expect(offlineStale).toEqual({ currentVersion: "0.9.0", latestVersion: "0.10.0" });
		expect(fetches).toBe(1);
		expect(written).toHaveLength(0);

		const offlineCold = await refreshUpdateCache({
			currentVersion: "0.9.0",
			cache: undefined,
			now,
			fetchLatest: async () => {
				fetches++;
				return null;
			},
			writeCache: (next) => written.push(next),
		});
		expect(offlineCold).toBeNull();
		expect(fetches).toBe(2);
		expect(written).toHaveLength(0);

		const updated = await refreshUpdateCache({
			currentVersion: "0.9.0",
			cache: undefined,
			now,
			fetchLatest: async () => {
				fetches++;
				return "0.11.0";
			},
			writeCache: (next) => written.push(next),
		});
		expect(updated).toEqual({ currentVersion: "0.9.0", latestVersion: "0.11.0" });
		expect(fetches).toBe(3);
		expect(written).toEqual([{ lastCheckedAt: now, latestVersion: "0.11.0" }]);
	});
});

describe("fetchLatestVersion", () => {
	test("extracts valid versions and returns null on HTTP, payload, or network errors", async () => {
		expect(
			await fetchLatestVersion(async () => ({
				ok: true,
				json: async () => ({ version: "v0.10.0" }),
			})),
		).toBe("0.10.0");

		expect(
			await fetchLatestVersion(async () => ({
				ok: false,
				json: async () => ({ version: "0.10.0" }),
			})),
		).toBeNull();

		expect(
			await fetchLatestVersion(async () => ({
				ok: true,
				json: async () => ({ version: "not-semver" }),
			})),
		).toBeNull();

		expect(
			await fetchLatestVersion(async () => {
				throw new Error("offline");
			}),
		).toBeNull();
	});
});

describe("detectInstallMethod", () => {
	const identity = (p: string) => p;
	const notCheckout = () => false;

	test("identifies package managers, temporary runners, and external managers", () => {
		// Global installs ship `src/cli.tsx` inside node_modules; must not misclassify as source.
		expect(
			detectInstallMethod("/usr/local/lib/node_modules/signal-tui/src/cli.tsx", {}, identity).kind,
		).toBe("npm");

		expect(
			detectInstallMethod(
				"/home/u/.bun/install/global/node_modules/signal-tui/src/cli.tsx",
				{},
				identity,
			).kind,
		).toBe("bun");

		expect(
			detectInstallMethod(
				"/home/u/.local/share/pnpm/global/5/node_modules/signal-tui/src/cli.tsx",
				{},
				identity,
				notCheckout,
			).kind,
		).toBe("pnpm");

		expect(
			detectInstallMethod(
				"/home/u/.yarn/global/node_modules/signal-tui/src/cli.tsx",
				{},
				identity,
				notCheckout,
			).kind,
		).toBe("yarn");

		expect(
			detectInstallMethod(
				"/home/u/.npm/_npx/123/node_modules/signal-tui/src/cli.tsx",
				{},
				identity,
				notCheckout,
			).kind,
		).toBe("npx");

		expect(
			detectInstallMethod(
				"/tmp/bunx-1000-signal-tui@0.9.0/node_modules/signal-tui/src/cli.tsx",
				{},
				identity,
				notCheckout,
			).kind,
		).toBe("bunx");

		expect(
			detectInstallMethod(
				"/home/u/.bun/install/cache/signal-tui@0.9.0/src/cli.tsx",
				{},
				identity,
				notCheckout,
			).kind,
		).toBe("bunx");

		expect(
			detectInstallMethod(
				"/opt/homebrew/Cellar/signal-tui/0.9.0/libexec/lib/node_modules/signal-tui/src/cli.tsx",
				{},
				identity,
				notCheckout,
			).kind,
		).toBe("homebrew");

		expect(
			detectInstallMethod(
				"/nix/store/abc-signal-tui/lib/node_modules/signal-tui/src/cli.tsx",
				{},
				identity,
				notCheckout,
			).kind,
		).toBe("nix");

		// Real repo checkout is detected as source via `.git` outside node_modules and names its path.
		const repoRoot = resolve(import.meta.dir, "..");
		const quotedRoot = /^[A-Za-z0-9_./:-]+$/.test(repoRoot)
			? repoRoot
			: `'${repoRoot.replaceAll("'", "'\\''")}'`;
		const source = detectInstallMethod(`${import.meta.dir}/../src/cli.tsx`);
		expect(source.kind).toBe("source");
		expect(source.displayCommand).toBe(`cd ${quotedRoot} && git pull && bun install`);

		const spacedSource = detectInstallMethod(
			"/home/u/my checkouts/signal-tui/src/cli.tsx",
			{},
			identity,
			() => true,
		);
		expect(spacedSource.displayCommand).toBe(
			"cd '/home/u/my checkouts/signal-tui' && git pull && bun install",
		);
	});

	test("does not let inherited npm_command=exec override resolved installation ownership", () => {
		expect(
			detectInstallMethod(
				"/usr/local/lib/node_modules/signal-tui/src/cli.tsx",
				{ npm_command: "exec" },
				identity,
				notCheckout,
			).kind,
		).toBe("npm");

		expect(
			detectInstallMethod(
				"/home/u/.bun/install/global/node_modules/signal-tui/src/cli.tsx",
				{ npm_command: "exec" },
				identity,
				notCheckout,
			).kind,
		).toBe("bun");

		expect(
			detectInstallMethod(
				"/opt/homebrew/Cellar/signal-tui/0.9.0/libexec/lib/node_modules/signal-tui/src/cli.tsx",
				{ npm_command: "exec" },
				identity,
				notCheckout,
			).kind,
		).toBe("homebrew");

		expect(detectInstallMethod("", { npm_command: "exec" }, identity, notCheckout).kind).toBe(
			"npx",
		);
	});

	test("prefers binary path ownership over inherited npm_config_user_agent", () => {
		expect(
			detectInstallMethod(
				"/home/u/.local/share/pnpm/global/5/node_modules/signal-tui/src/cli.tsx",
				{ npm_config_user_agent: "bun/1.4.5" },
				identity,
				notCheckout,
			).kind,
		).toBe("pnpm");

		expect(
			detectInstallMethod(
				"/usr/local/lib/node_modules/signal-tui/src/cli.tsx",
				{ npm_config_user_agent: "bun/1.4.5" },
				identity,
				notCheckout,
			).kind,
		).toBe("npm");

		expect(
			detectInstallMethod("", { npm_config_user_agent: "bun/1.4.5" }, identity, notCheckout).kind,
		).toBe("bun");
	});

	test("detects custom BUN_INSTALL_GLOBAL_DIR before npm fallback", () => {
		expect(
			detectInstallMethod(
				"/custom/bun-global/node_modules/signal-tui/src/cli.tsx",
				{
					BUN_INSTALL_GLOBAL_DIR: "/custom/bun-global",
					npm_config_user_agent: "npm/10.0.0",
				},
				identity,
				notCheckout,
			).kind,
		).toBe("bun");

		expect(
			detectInstallMethod(
				"/custom/bun-global-other/node_modules/signal-tui/src/cli.tsx",
				{ BUN_INSTALL_GLOBAL_DIR: "/custom/bun-global" },
				identity,
				notCheckout,
			).kind,
		).toBe("npm");
	});
});
