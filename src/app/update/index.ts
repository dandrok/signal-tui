export {
	getCachedUpdate,
	isUpdateCacheStale,
	readUpdateCache,
	shouldCheckForUpdates,
	UPDATE_CHECK_TTL_MS,
	updateCachePath,
	writeUpdateCache,
} from "./cache";
export { detectInstallMethod, PACKAGE_NAME } from "./install-method";
export {
	fetchLatestVersion,
	NPM_LATEST_URL,
	type RefreshUpdateOptions,
	type RegistryFetcher,
	refreshUpdateCache,
	UPDATE_FETCH_TIMEOUT_MS,
} from "./registry";
export { runUpdateCommand, type UpdateCommandDeps } from "./runner";
export { isNewerVersion, type ParsedSemver, parseSemver } from "./semver";
export type { InstallMethod, UpdateCheckCache, UpdateInfo } from "./types";
