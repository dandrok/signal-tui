import { existsSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { InstallMethod } from "./types";

export const PACKAGE_NAME = "signal-tui";

const HOMEBREW_CELLAR_RE = /\/Cellar\/signal-tui\//;
const BUNX_PATH_RE = /\/bunx[-/]/;

function shellQuote(value: string): string {
	if (/^[A-Za-z0-9_./:-]+$/.test(value)) {
		return value;
	}
	if (process.platform === "win32") {
		return `"${value.replaceAll('"', '\\"')}"`;
	}
	return `'${value.replaceAll("'", "'\\''")}'`;
}

function defaultRealpath(target: string): string {
	try {
		return realpathSync(target);
	} catch {
		return target;
	}
}

/**
 * Unlike compiled binaries that ship `dist/`, `signal-tui` points `bin` directly at
 * `src/cli.tsx` in published tarballs. Only treat a resolved path as a local checkout
 * when it lives outside `node_modules` and carries a `.git` marker at the repo root.
 */
function defaultIsSourceCheckout(resolvedEntry: string): boolean {
	const normalized = resolvedEntry.replace(/\\/g, "/");
	if (normalized.includes("/node_modules/")) {
		return false;
	}
	const packageRoot = resolve(dirname(resolvedEntry), "..");
	return existsSync(join(packageRoot, ".git")) && existsSync(join(packageRoot, "src", "cli.tsx"));
}

/**
 * Infers how the current `signal-tui` binary was installed so `signal-tui update` uses
 * the matching package manager instead of silently creating duplicate installs.
 */
export function detectInstallMethod(
	entryPath: string | undefined = process.argv[1],
	env: Readonly<Record<string, string | undefined>> = process.env,
	resolvePath: (target: string) => string = defaultRealpath,
	isSourceCheckout: (resolvedEntry: string) => boolean = defaultIsSourceCheckout,
): InstallMethod {
	const resolved = entryPath !== undefined && entryPath.length > 0 ? resolvePath(entryPath) : "";
	const normalized = resolved.replace(/\\/g, "/");
	const userAgent = env.npm_config_user_agent ?? "";

	if (normalized.length > 0 && isSourceCheckout(normalized)) {
		const checkoutDir = resolve(dirname(resolved), "..");
		return {
			kind: "source",
			displayCommand: `cd ${shellQuote(checkoutDir)} && git pull && bun install`,
		};
	}

	if (BUNX_PATH_RE.test(normalized) || normalized.includes("/.bun/install/cache/")) {
		return {
			kind: "bunx",
			displayCommand: `bunx ${PACKAGE_NAME}@latest`,
		};
	}

	if (normalized.includes("/_npx/") || normalized.includes("/pnpm-dlx/")) {
		return {
			kind: "npx",
			displayCommand: `npx ${PACKAGE_NAME}@latest`,
		};
	}

	if (HOMEBREW_CELLAR_RE.test(normalized)) {
		return {
			kind: "homebrew",
			displayCommand: `brew upgrade ${PACKAGE_NAME}`,
		};
	}

	if (normalized.includes("/nix/store/")) {
		return {
			kind: "nix",
			displayCommand: `nix profile upgrade ${PACKAGE_NAME}`,
		};
	}

	const npmMethod: InstallMethod = {
		kind: "npm",
		command: "npm",
		args: ["install", "-g", `${PACKAGE_NAME}@latest`],
		displayCommand: `npm install -g ${PACKAGE_NAME}@latest`,
	};
	const bunMethod: InstallMethod = {
		kind: "bun",
		command: "bun",
		args: ["add", "-g", `${PACKAGE_NAME}@latest`],
		displayCommand: `bun add -g ${PACKAGE_NAME}@latest`,
	};
	const pnpmMethod: InstallMethod = {
		kind: "pnpm",
		command: "pnpm",
		args: ["add", "-g", `${PACKAGE_NAME}@latest`],
		displayCommand: `pnpm add -g ${PACKAGE_NAME}@latest`,
	};
	const yarnMethod: InstallMethod = {
		kind: "yarn",
		command: "yarn",
		args: ["global", "add", `${PACKAGE_NAME}@latest`],
		displayCommand: `yarn global add ${PACKAGE_NAME}@latest`,
	};

	const rawBunGlobalDir = env.BUN_INSTALL_GLOBAL_DIR?.trim() ?? "";
	const normalizedBunDir =
		rawBunGlobalDir.length > 0
			? resolvePath(rawBunGlobalDir).replace(/\\/g, "/").replace(/\/+$/, "")
			: "";
	const bunGlobalPrefix = normalizedBunDir.length > 0 ? `${normalizedBunDir}/` : undefined;

	// Prefer binary path ownership over inherited runner user-agent headers.
	if (
		normalized.includes("/.bun/") ||
		(bunGlobalPrefix !== undefined && normalized.startsWith(bunGlobalPrefix))
	) {
		return bunMethod;
	}
	if (normalized.includes("/pnpm/") || normalized.includes("/.local/share/pnpm/")) {
		return pnpmMethod;
	}
	if (normalized.includes("/.yarn/") || normalized.includes("/yarn/")) {
		return yarnMethod;
	}
	if (normalized.includes("/node_modules/")) {
		return npmMethod;
	}

	if (env.npm_command === "exec") {
		return {
			kind: "npx",
			displayCommand: `npx ${PACKAGE_NAME}@latest`,
		};
	}

	if (userAgent.startsWith("bun/")) {
		return bunMethod;
	}
	if (userAgent.startsWith("pnpm/")) {
		return pnpmMethod;
	}
	if (userAgent.startsWith("yarn/")) {
		return yarnMethod;
	}

	return npmMethod;
}
