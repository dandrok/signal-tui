import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runUpdateCommand, type UpdateCheckCache } from "../src/app/update";

const capture = () => {
	const out: string[] = [];
	const err: string[] = [];
	return {
		out,
		err,
		writeOut: (line: string) => {
			out.push(line);
		},
		writeErr: (line: string) => {
			err.push(line);
		},
	};
};

describe("runUpdateCommand", () => {
	test("returns non-zero when npm registry cannot be reached", async () => {
		const io = capture();
		const code = await runUpdateCommand(false, {
			fetchLatest: async () => null,
			writeOut: io.writeOut,
			writeErr: io.writeErr,
		});

		expect(code).toBe(1);
		expect(io.err.join("\n")).toContain("Could not check for updates");
	});

	test("exits 0 without running installer when already up to date", async () => {
		const io = capture();
		let ran = false;
		const written: UpdateCheckCache[] = [];

		const code = await runUpdateCommand(false, {
			currentVersion: "0.9.0",
			fetchLatest: async () => "0.9.0",
			runInstaller: () => {
				ran = true;
				return 0;
			},
			writeCache: (next) => {
				written.push(next);
			},
			now: () => 12_345,
			writeOut: io.writeOut,
			writeErr: io.writeErr,
		});

		expect(code).toBe(0);
		expect(ran).toBe(false);
		expect(written).toEqual([{ lastCheckedAt: 12_345, latestVersion: "0.9.0" }]);
		expect(io.out).toContain("signal-tui is already up to date (v0.9.0).");
	});

	test("prints upgrade instructions instead of self-mutating for external managers", async () => {
		const io = capture();
		let ran = false;

		const code = await runUpdateCommand(false, {
			currentVersion: "0.9.0",
			fetchLatest: async () => "0.10.0",
			detectMethod: () => ({
				kind: "homebrew",
				displayCommand: "brew upgrade signal-tui",
			}),
			runInstaller: () => {
				ran = true;
				return 0;
			},
			writeCache: () => undefined,
			writeOut: io.writeOut,
			writeErr: io.writeErr,
		});

		expect(code).toBe(0);
		expect(ran).toBe(false);
		expect(io.out).toContain("Run: brew upgrade signal-tui");
	});

	test("runs the detected package manager when an update is available", async () => {
		const io = capture();
		const calls: Array<{ command: string; args: readonly string[] }> = [];

		const code = await runUpdateCommand(false, {
			currentVersion: "0.9.0",
			fetchLatest: async () => "0.10.0",
			detectMethod: () => ({
				kind: "bun",
				command: "bun",
				args: ["add", "-g", "signal-tui@latest"],
				displayCommand: "bun add -g signal-tui@latest",
			}),
			runInstaller: (command, args) => {
				calls.push({ command, args });
				return 0;
			},
			writeCache: () => undefined,
			writeOut: io.writeOut,
			writeErr: io.writeErr,
		});

		expect(code).toBe(0);
		expect(calls).toEqual([{ command: "bun", args: ["add", "-g", "signal-tui@latest"] }]);
		expect(io.out).toContain("Updated signal-tui to v0.10.0.");
	});

	test("propagates installer failure exit codes with a manual fallback hint", async () => {
		const io = capture();

		const code = await runUpdateCommand(false, {
			currentVersion: "0.9.0",
			fetchLatest: async () => "0.10.0",
			detectMethod: () => ({
				kind: "npm",
				command: "npm",
				args: ["install", "-g", "signal-tui@latest"],
				displayCommand: "npm install -g signal-tui@latest",
			}),
			runInstaller: () => 243,
			writeCache: () => undefined,
			writeOut: io.writeOut,
			writeErr: io.writeErr,
		});

		expect(code).toBe(243);
		expect(io.err.join("\n")).toContain("npm install -g signal-tui@latest");
	});

	test("prints JSON status without mutating cache when --json is passed", async () => {
		const io = capture();
		let ran = false;
		let cached = false;

		const code = await runUpdateCommand(true, {
			currentVersion: "0.9.0",
			fetchLatest: async () => "0.10.0",
			detectMethod: () => ({
				kind: "npm",
				command: "npm",
				args: ["install", "-g", "signal-tui@latest"],
				displayCommand: "npm install -g signal-tui@latest",
			}),
			runInstaller: () => {
				ran = true;
				return 0;
			},
			writeCache: () => {
				cached = true;
			},
			writeOut: io.writeOut,
			writeErr: io.writeErr,
		});

		expect(code).toBe(0);
		expect(ran).toBe(false);
		expect(cached).toBe(false);
		expect(JSON.parse(io.out[0] ?? "")).toEqual({
			currentVersion: "0.9.0",
			latestVersion: "0.10.0",
			updateAvailable: true,
			installMethod: "npm",
			upgradeCommand: "npm install -g signal-tui@latest",
		});
	});

	test("cli entrypoint handles update --help and rejects unknown update flags", () => {
		const help = Bun.spawnSync([process.execPath, "run", "src/cli.tsx", "update", "--help"], {
			cwd: `${import.meta.dir}/..`,
			stdout: "pipe",
			stderr: "pipe",
		});
		expect(help.exitCode).toBe(0);
		expect(help.stdout.toString()).toContain("signal-tui update [--json]");

		const bad = Bun.spawnSync([process.execPath, "run", "src/cli.tsx", "update", "--nope"], {
			cwd: `${import.meta.dir}/..`,
			stdout: "pipe",
			stderr: "pipe",
		});
		expect(bad.exitCode).toBe(2);
		expect(bad.stdout.toString()).toBe("");
	});

	test("update ignores broken messaging settings in config.json while demo still refuses", () => {
		const dir = mkdtempSync(join(tmpdir(), "signal-tui-broken-cfg-"));
		try {
			const cfgDir = join(dir, "signal-tui");
			mkdirSync(cfgDir, { recursive: true });
			writeFileSync(join(cfgDir, "config.json"), "{ not valid json");

			const env = { ...process.env, XDG_CONFIG_HOME: dir };
			const updateHelp = Bun.spawnSync(
				[process.execPath, "run", "src/cli.tsx", "update", "--help"],
				{ cwd: `${import.meta.dir}/..`, env, stdout: "pipe", stderr: "pipe" },
			);
			expect(updateHelp.exitCode).toBe(0);
			expect(updateHelp.stderr.toString()).toBe("");

			const demo = Bun.spawnSync([process.execPath, "run", "src/cli.tsx", "--demo"], {
				cwd: `${import.meta.dir}/..`,
				env,
				stdout: "pipe",
				stderr: "pipe",
			});
			expect(demo.exitCode).toBe(2);
			expect(demo.stderr.toString()).toContain("config:");
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});
