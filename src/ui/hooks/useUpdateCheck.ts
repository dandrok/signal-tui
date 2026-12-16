import { useEffect, useState } from "react";
import {
	fetchLatestVersion,
	getCachedUpdate,
	isUpdateCacheStale,
	readUpdateCache,
	refreshUpdateCache,
	shouldCheckForUpdates,
	type UpdateInfo,
} from "../../app/update";
import { VERSION } from "../../app/version";

export interface UpdateCheckContext {
	readonly enabled: () => boolean;
	readonly cached: () => UpdateInfo | null;
	readonly isStale: () => boolean;
	readonly refresh: (signal: AbortSignal) => Promise<UpdateInfo | null>;
}

export const defaultUpdateCheckContext: UpdateCheckContext = {
	enabled: () => shouldCheckForUpdates(),
	cached: () => getCachedUpdate(VERSION, readUpdateCache()),
	isStale: () => isUpdateCacheStale(readUpdateCache()),
	refresh: (signal) =>
		refreshUpdateCache({
			fetchLatest: () => fetchLatestVersion(fetch, signal),
		}),
};

/**
 * Resolves update availability from the 24h cache on mount and refreshes asynchronously
 * when stale. Disabled automatically in test mode, CI, and opt-out environments.
 */
export function useUpdateCheck(
	checker: UpdateCheckContext = defaultUpdateCheckContext,
): UpdateInfo | null {
	const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(() =>
		checker.enabled() ? checker.cached() : null,
	);

	useEffect(() => {
		if (!checker.enabled() || !checker.isStale()) {
			return;
		}
		const controller = new AbortController();
		let cancelled = false;

		void checker
			.refresh(controller.signal)
			.then((next) => {
				if (!cancelled && next !== null) {
					setUpdateInfo(next);
				}
			})
			.catch(() => undefined);

		return () => {
			cancelled = true;
			controller.abort();
		};
	}, [checker]);

	return updateInfo;
}
