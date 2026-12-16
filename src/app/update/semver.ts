/** Parsed semantic version components for update comparisons. */
export interface ParsedSemver {
	readonly major: number;
	readonly minor: number;
	readonly patch: number;
	readonly prerelease: string | undefined;
}

const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+.*)?$/;
const DIGITS_RE = /^\d+$/;

function comparePrerelease(a: string, b: string): number {
	const aParts = a.split(".");
	const bParts = b.split(".");
	const len = Math.min(aParts.length, bParts.length);

	for (let index = 0; index < len; index++) {
		const aSeg = aParts[index] ?? "";
		const bSeg = bParts[index] ?? "";
		if (aSeg === bSeg) {
			continue;
		}
		const aIsNum = DIGITS_RE.test(aSeg);
		const bIsNum = DIGITS_RE.test(bSeg);
		if (aIsNum && bIsNum) {
			return Number(aSeg) - Number(bSeg);
		}
		if (aIsNum !== bIsNum) {
			return aIsNum ? -1 : 1;
		}
		return aSeg < bSeg ? -1 : 1;
	}

	return aParts.length - bParts.length;
}

export function parseSemver(raw: string): ParsedSemver | null {
	const match = raw.trim().match(SEMVER_RE);
	if (match === null) {
		return null;
	}
	return {
		major: Number(match[1]),
		minor: Number(match[2]),
		patch: Number(match[3]),
		prerelease: match[4],
	};
}

/**
 * Returns true only when `latest` is strictly newer than `current`.
 * Prerelease candidates never trigger update prompts for stable installs.
 */
export function isNewerVersion(latest: string, current: string): boolean {
	const next = parseSemver(latest);
	const curr = parseSemver(current);
	if (next === null || curr === null) {
		return false;
	}
	if (next.prerelease !== undefined && curr.prerelease === undefined) {
		return false;
	}
	if (next.major !== curr.major) {
		return next.major > curr.major;
	}
	if (next.minor !== curr.minor) {
		return next.minor > curr.minor;
	}
	if (next.patch !== curr.patch) {
		return next.patch > curr.patch;
	}
	if (next.prerelease === undefined && curr.prerelease !== undefined) {
		return true;
	}
	if (next.prerelease !== undefined && curr.prerelease !== undefined) {
		return comparePrerelease(next.prerelease, curr.prerelease) > 0;
	}
	return false;
}
