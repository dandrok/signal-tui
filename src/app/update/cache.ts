import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { isNewerVersion } from "./semver";
import type { UpdateCheckCache, UpdateInfo } from "./types";

export const UPDATE_CHECK_TTL_MS = 24 * 60 * 60 * 1000;

const FALSY_ENV_RE = /^(0|false|no|off)$/i;

function isTruthyEnv(value: string | undefined): boolean {
	if (value === undefined) {
		return false;
	}
	const normalized = value.trim();
	return normalized.length > 0 && !FALSY_ENV_RE.test(normalized);
}

/**
 * Cache lives under `$XDG_CACHE_HOME/signal-tui/update-check.json` rather than
 * `config.json`: `config.json` is strictly user-authored and refuses unknown keys.
 */
export function updateCachePath(
	env: Readonly<Record<string, string | undefined>> = process.env,
	home: string = homedir(),
): string {
	const configured = env.XDG_CACHE_HOME?.trim() ?? "";
	return join(
		configured.length > 0 ? configured : join(home, ".cache"),
		"signal-tui",
		"update-check.json",
	);
}

/** Returns false in test mode, CI, or when the user opts out via environment variables. */
export function shouldCheckForUpdates(
	env: Readonly<Record<string, string | undefined>> = process.env,
	isTestMode: boolean = (env.NODE_ENV ?? env.BUN_ENV) === "test",
): boolean {
	if (isTestMode) {
		return false;
	}
	if (
		isTruthyEnv(env.NO_UPDATE_NOTIFIER) ||
		isTruthyEnv(env.SIGNAL_TUI_NO_UPDATE_CHECK) ||
		isTruthyEnv(env.CI)
	) {
		return false;
	}
	return true;
}

export function isUpdateCacheStale(
	cache: UpdateCheckCache | undefined,
	now: number = Date.now(),
): boolean {
	if (cache === undefined || typeof cache.lastCheckedAt !== "number") {
		return true;
	}
	if (!Number.isFinite(cache.lastCheckedAt) || now < cache.lastCheckedAt) {
		return true;
	}
	return now - cache.lastCheckedAt >= UPDATE_CHECK_TTL_MS;
}

export function getCachedUpdate(
	currentVersion: string,
	cache: UpdateCheckCache | undefined,
): UpdateInfo | null {
	if (cache === undefined || typeof cache.latestVersion !== "string") {
		return null;
	}
	if (!isNewerVersion(cache.latestVersion, currentVersion)) {
		return null;
	}
	return { currentVersion, latestVersion: cache.latestVersion };
}

/** Best-effort read: missing or corrupt cache files behave as a cold cache. */
export function readUpdateCache(path: string = updateCachePath()): UpdateCheckCache | undefined {
	try {
		const raw = JSON.parse(readFileSync(path, "utf8")) as unknown;
		if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
			return undefined;
		}
		const entry = raw as { lastCheckedAt?: unknown; latestVersion?: unknown };
		if (
			typeof entry.lastCheckedAt !== "number" ||
			!Number.isFinite(entry.lastCheckedAt) ||
			typeof entry.latestVersion !== "string"
		) {
			return undefined;
		}
		return { lastCheckedAt: entry.lastCheckedAt, latestVersion: entry.latestVersion };
	} catch {
		return undefined;
	}
}

/** Atomic best-effort cache write; read-only filesystems never fail the caller. */
export function writeUpdateCache(next: UpdateCheckCache, path: string = updateCachePath()): void {
	const tmp = `${path}.${process.pid}.tmp`;
	try {
		mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
		writeFileSync(tmp, JSON.stringify(next), { mode: 0o600 });
		renameSync(tmp, path);
	} catch {
		try {
			rmSync(tmp, { force: true });
		} catch {
			// Ignore cleanup failures on best-effort cache writes.
		}
	}
}
