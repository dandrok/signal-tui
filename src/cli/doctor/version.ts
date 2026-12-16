/** A parsed `x.y.z`, and the minimums this build is allowed to run against. */
export type Version = readonly [number, number, number];

export const MINIMUM_BUN: Version = [1, 4, 3];
export const MINIMUM_SIGNAL_CLI: Version = [0, 14, 11];
export const MINIMUM_JAVA: Version = [25, 0, 0];

/**
 * The signal-cli release this build's JSON-RPC use was verified against.
 *
 * Signal moves, signal-cli follows, and releases older than a few months stop working or
 * drift on protocol/typing/ACI semantics — so `0.14.11` is both the hard floor and the
 * verified baseline. Newer releases are accepted as untested-but-plausible; older ones fail
 * up front in `doctor`.
 */
export const VERIFIED_SIGNAL_CLI: Version = [0, 14, 11];

/** First `x.y.z` in the text, or null — `java -version` prints its banner on stderr. */
export function parseVersion(text: string | null): Version | null {
	if (text === null) {
		return null;
	}
	const match = text.match(/(\d+)\.(\d+)\.(\d+)/);
	if (match === null) {
		return null;
	}
	return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/** -1, 0 or 1 — how `version` sits against `reference`. */
export function compareVersions(version: Version, reference: Version): number {
	for (let index = 0; index < 3; index++) {
		const actual = version[index] ?? 0;
		const expected = reference[index] ?? 0;
		if (actual !== expected) {
			return actual > expected ? 1 : -1;
		}
	}
	return 0;
}

export function atLeast(version: Version | null, minimum: Version): boolean {
	return version === null ? false : compareVersions(version, minimum) >= 0;
}
