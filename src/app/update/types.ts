/** Persisted metadata from the last successful registry lookup. */
export interface UpdateCheckCache {
	readonly lastCheckedAt: number;
	readonly latestVersion: string;
}

/** Available update details when the registry reports a strictly newer version. */
export interface UpdateInfo {
	readonly currentVersion: string;
	readonly latestVersion: string;
}

/** How this `signal-tui` installation was installed and should be upgraded. */
export type InstallMethod =
	| {
			readonly kind: "npm" | "pnpm" | "yarn" | "bun";
			readonly command: string;
			readonly args: readonly string[];
			readonly displayCommand: string;
	  }
	| {
			readonly kind: "npx" | "bunx" | "homebrew" | "nix" | "source";
			readonly displayCommand: string;
	  };
