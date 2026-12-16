import { VERSION } from "../version";
import { getCachedUpdate, isUpdateCacheStale, readUpdateCache, writeUpdateCache } from "./cache";
import { PACKAGE_NAME } from "./install-method";
import { parseSemver } from "./semver";
import type { UpdateCheckCache, UpdateInfo } from "./types";

export const NPM_LATEST_URL = `https://registry.npmjs.org/${PACKAGE_NAME}/latest`;
export const UPDATE_FETCH_TIMEOUT_MS = 2000;

export type RegistryFetcher = (
	url: string,
	init?: RequestInit,
) => Promise<{ readonly ok: boolean; readonly json: () => Promise<unknown> }>;

function combineAbortSignals(timeoutMs: number, callerSignal?: AbortSignal): AbortSignal {
	const timeoutSignal = AbortSignal.timeout(timeoutMs);
	if (callerSignal === undefined) {
		return timeoutSignal;
	}
	if (typeof AbortSignal.any === "function") {
		return AbortSignal.any([callerSignal, timeoutSignal]);
	}
	const controller = new AbortController();
	const abort = (): void => controller.abort();
	if (callerSignal.aborted || timeoutSignal.aborted) {
		controller.abort();
	} else {
		callerSignal.addEventListener("abort", abort, { once: true });
		timeoutSignal.addEventListener("abort", abort, { once: true });
	}
	return controller.signal;
}

/** Fetches the latest published npm version, returning null on any failure. */
export async function fetchLatestVersion(
	fetcher: RegistryFetcher = fetch,
	callerSignal?: AbortSignal,
): Promise<string | null> {
	try {
		const response = await fetcher(NPM_LATEST_URL, {
			headers: { accept: "application/json" },
			signal: combineAbortSignals(UPDATE_FETCH_TIMEOUT_MS, callerSignal),
		});
		if (!response.ok) {
			return null;
		}
		const payload = (await response.json()) as { version?: unknown };
		if (typeof payload.version !== "string") {
			return null;
		}
		if (parseSemver(payload.version) === null) {
			return null;
		}
		return payload.version.trim().replace(/^v/, "");
	} catch {
		return null;
	}
}

export interface RefreshUpdateOptions {
	readonly currentVersion?: string;
	readonly cache?: UpdateCheckCache | undefined;
	readonly now?: number;
	readonly fetchLatest?: () => Promise<string | null>;
	readonly writeCache?: (next: UpdateCheckCache) => void;
}

/** Returns update details using the 24h cache when fresh, refreshing when stale. */
export async function refreshUpdateCache(
	options: RefreshUpdateOptions = {},
): Promise<UpdateInfo | null> {
	const currentVersion = options.currentVersion ?? VERSION;
	const now = options.now ?? Date.now();
	const fetchLatest = options.fetchLatest ?? fetchLatestVersion;
	const writeCache = options.writeCache ?? writeUpdateCache;
	const cache = "cache" in options ? options.cache : readUpdateCache();

	if (!isUpdateCacheStale(cache, now)) {
		return getCachedUpdate(currentVersion, cache);
	}

	const latestVersion = await fetchLatest();
	if (latestVersion === null) {
		return getCachedUpdate(currentVersion, cache);
	}

	writeCache({ lastCheckedAt: now, latestVersion });
	return getCachedUpdate(currentVersion, { lastCheckedAt: now, latestVersion });
}
