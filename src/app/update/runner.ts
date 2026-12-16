import { spawnSync } from "node:child_process";
import { VERSION } from "../version";
import { writeUpdateCache } from "./cache";
import { detectInstallMethod, PACKAGE_NAME } from "./install-method";
import { fetchLatestVersion } from "./registry";
import { isNewerVersion } from "./semver";
import type { InstallMethod, UpdateCheckCache } from "./types";

export interface UpdateCommandDeps {
	readonly currentVersion?: string;
	readonly fetchLatest?: () => Promise<string | null>;
	readonly detectMethod?: () => InstallMethod;
	readonly runInstaller?: (command: string, args: readonly string[]) => number;
	readonly writeCache?: (next: UpdateCheckCache) => void;
	readonly now?: () => number;
	readonly writeOut?: (line: string) => void;
	readonly writeErr?: (line: string) => void;
}

const EXTERNAL_LABELS: Record<"source" | "npx" | "bunx" | "homebrew" | "nix", string> = {
	source: "running from local source checkout",
	npx: "running via a temporary runner",
	bunx: "running via a temporary runner",
	homebrew: "managed by Homebrew",
	nix: "managed by Nix",
};

function spawnInstaller(command: string, args: readonly string[]): number {
	const result = spawnSync(command, [...args], {
		stdio: "inherit",
		shell: process.platform === "win32",
	});
	if (result.error !== undefined) {
		console.error(result.error.message);
		return 1;
	}
	return result.status ?? 1;
}

/**
 * Checks npm for a newer release and upgrades via the detected package manager.
 * Refuses to self-mutate when an external manager or source checkout owns the binary.
 */
export async function runUpdateCommand(
	asJson = false,
	deps: UpdateCommandDeps = {},
): Promise<number> {
	const currentVersion = deps.currentVersion ?? VERSION;
	const fetchLatest = deps.fetchLatest ?? (() => fetchLatestVersion());
	const detectMethod = deps.detectMethod ?? (() => detectInstallMethod());
	const runInstaller = deps.runInstaller ?? spawnInstaller;
	const writeCache = deps.writeCache ?? writeUpdateCache;
	const now = deps.now ?? Date.now;
	const out = deps.writeOut ?? ((line: string) => console.log(line));
	const err = deps.writeErr ?? ((line: string) => console.error(line));

	if (!asJson) {
		out("Checking for updates...");
	}

	const latestVersion = await fetchLatest();
	if (latestVersion === null) {
		if (asJson) {
			out(
				JSON.stringify(
					{
						currentVersion,
						latestVersion: null,
						updateAvailable: false,
						error: "Could not reach the npm registry.",
					},
					null,
					2,
				),
			);
		} else {
			err("Could not check for updates right now. Please try again later.");
		}
		return 1;
	}

	const updateAvailable = isNewerVersion(latestVersion, currentVersion);
	const method = detectMethod();

	if (asJson) {
		out(
			JSON.stringify(
				{
					currentVersion,
					latestVersion,
					updateAvailable,
					installMethod: method.kind,
					upgradeCommand: method.displayCommand,
				},
				null,
				2,
			),
		);
		return 0;
	}

	writeCache({ lastCheckedAt: now(), latestVersion });

	if (!updateAvailable) {
		out(`${PACKAGE_NAME} is already up to date (v${currentVersion}).`);
		return 0;
	}

	if (!("command" in method)) {
		out(
			`Update available: v${currentVersion} -> v${latestVersion} (${EXTERNAL_LABELS[method.kind]}).`,
		);
		out(`Run: ${method.displayCommand}`);
		return 0;
	}

	out(`Updating ${PACKAGE_NAME} (v${currentVersion} -> v${latestVersion}) via ${method.kind}...`);

	const code = runInstaller(method.command, method.args);
	if (code !== 0) {
		err(`Update failed (exit ${code}). Try running manually: ${method.displayCommand}`);
		return code;
	}

	out(`Updated ${PACKAGE_NAME} to v${latestVersion}.`);
	return 0;
}
