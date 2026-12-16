import { describe, expect, test } from "bun:test";
import type { Check, CommandRunner, Probes } from "../src/cli/doctor";
import {
	atLeast,
	collectProbes,
	compareVersions,
	evaluateChecks,
	hasFailures,
	parseVersion,
	VERIFIED_SIGNAL_CLI,
} from "../src/cli/doctor";

const probes = (overrides: Partial<Probes> = {}): Probes => ({
	bunVersion: "1.4.4",
	signalCliVersion: "signal-cli 0.14.11",
	signalCliError: null,
	javaVersion: 'openjdk version "25.0.1" 2026-09-16',
	accounts: [{ number: "+48123456789", aci: "a6b28482-2e32-83d0-7f23-91360a4c2b91" }],
	dbWritable: true,
	dbExposed: false,
	dbDirExposed: false,
	dbPath: "/tmp/signal-tui/cache.db",
	...overrides,
});

const find = (checks: readonly Check[], name: string): Check | undefined =>
	checks.find((check) => check.name === name);

describe("parseVersion / atLeast", () => {
	test("reads a version out of noisy output", () => {
		expect(parseVersion('openjdk version "21.0.4" 2026-07-16')).toEqual([21, 0, 4]);
		expect(parseVersion("signal-cli 0.14.11")).toEqual([0, 14, 11]);
	});

	test("returns null when there is no version", () => {
		expect(parseVersion("no numbers here")).toBeNull();
		expect(parseVersion(null)).toBeNull();
	});

	test("compares numerically, not lexically", () => {
		expect(atLeast([1, 4, 4], [1, 4, 4])).toBe(true);
		expect(atLeast([1, 10, 0], [1, 9, 9])).toBe(true);
		expect(atLeast([1, 4, 3], [1, 4, 4])).toBe(false);
		expect(atLeast([25, 0, 0], [25, 0, 0])).toBe(true);
		expect(atLeast(null, [1, 0, 0])).toBe(false);
	});
});

describe("evaluateChecks", () => {
	test("passes everything on a ready machine", () => {
		const checks = evaluateChecks(probes(), { account: "+48123456789" });

		expect(hasFailures(checks)).toBe(false);
		expect(checks.map((check) => check.name)).toEqual([
			"bun runtime",
			"signal-cli",
			"java",
			"linked account",
			"cache database",
			"cache directory",
			"cache permissions",
		]);
		expect(checks.every((check) => check.status === "ok")).toBe(true);
	});

	test("fails when signal-cli is missing, with an install hint", () => {
		const checks = evaluateChecks(probes({ signalCliVersion: null }), {});
		const signalCli = find(checks, "signal-cli");

		expect(signalCli?.status).toBe("fail");
		expect(signalCli?.hint).toContain("install signal-cli 0.14.11 or newer");
	});

	test("distinguishes a broken install from a missing one", () => {
		const broken = find(
			evaluateChecks(probes({ signalCliVersion: null, signalCliError: "no JVM found" }), {}),
			"signal-cli",
		);
		const missing = find(
			evaluateChecks(probes({ signalCliVersion: null, signalCliError: null }), {}),
			"signal-cli",
		);

		expect(broken?.detail).toContain("failed to run");
		expect(broken?.detail).toContain("no JVM found");
		expect(missing?.detail).toBe("not found on PATH");
	});

	test("rejects a signal-cli older than the 0.14.11 hard floor", () => {
		for (const version of ["signal-cli 0.13.9", "signal-cli 0.14.9", "signal-cli 0.14.10"]) {
			const check = find(evaluateChecks(probes({ signalCliVersion: version }), {}), "signal-cli");

			expect(check?.status).toBe("fail");
			expect(check?.detail).toContain("older than 0.14.11");
		}
	});

	test("says nothing extra when the engine is the release it was verified against", () => {
		const check = find(
			evaluateChecks(
				probes({ signalCliVersion: `signal-cli ${VERIFIED_SIGNAL_CLI.join(".")}` }),
				{},
			),
			"signal-cli",
		);

		expect(check).toEqual({
			name: "signal-cli",
			status: "ok",
			detail: `signal-cli ${VERIFIED_SIGNAL_CLI.join(".")}`,
		});
	});

	test("accepts a newer engine, and names the one it was tested against", () => {
		// Newer is untested, not wrong: a hint rather than a warning, because guessing that an
		// unreleased-in-this-build version is broken would be worse than saying so plainly.
		const check = find(
			evaluateChecks(probes({ signalCliVersion: "signal-cli 0.15.1" }), {}),
			"signal-cli",
		);

		expect(check?.status).toBe("ok");
		expect(check?.detail).toContain("newer than");
		expect(check?.hint).toContain("protocol change");
	});

	test("compares versions by each part, not by the text", () => {
		expect(compareVersions([0, 14, 9], [0, 14, 9])).toBe(0);
		expect(compareVersions([0, 14, 10], [0, 14, 9])).toBe(1);
		expect(compareVersions([0, 9, 99], [0, 14, 0])).toBe(-1);
		expect(atLeast([0, 14, 0], [0, 14, 0])).toBe(true);
		expect(atLeast([0, 13, 99], [0, 14, 0])).toBe(false);
		expect(atLeast(null, [0, 14, 0])).toBe(false);
	});

	test("does not require java for a working native build", () => {
		const checks = evaluateChecks(probes({ javaVersion: null }), { account: "+48123456789" });

		expect(hasFailures(checks)).toBe(false);
		expect(find(checks, "java")?.status).toBe("ok");
		expect(find(checks, "java")?.detail).toContain("runs without it");
	});

	test("does not flag a working signal-cli because java is old", () => {
		// A working signal-cli means Java is satisfied or unnecessary; an old java on
		// PATH is therefore not actionable.
		const checks = evaluateChecks(probes({ javaVersion: 'openjdk version "17.0.20.1"' }), {});
		const java = find(checks, "java");

		expect(java?.status).toBe("ok");
		// A successful version check does not say which build this is.
		expect(java?.detail).toBe('openjdk version "17.0.20.1"');
		expect(java?.hint).toBeUndefined();
	});

	test("flags java only when signal-cli itself fails to run", () => {
		const checks = evaluateChecks(
			probes({
				javaVersion: 'openjdk version "17.0.20.1"',
				signalCliVersion: null,
				signalCliError: "no JVM",
			}),
			{},
		);
		const java = find(checks, "java");

		expect(java?.status).toBe("warn");
		expect(java?.hint).toContain("25");
	});

	test("matches a linked phone-numberless ACI account and normalizes input casing/dashes", () => {
		const checks = evaluateChecks(
			probes({ accounts: [{ number: null, aci: "a6b28482-2e32-83d0-7f23-91360a4c2b91" }] }),
			{ account: "A6B284822E3283D07F2391360A4C2B91" },
		);
		const linked = find(checks, "linked account");

		expect(linked?.status).toBe("ok");
		expect(linked?.detail).toBe("a6b28482-2e32-83d0-7f23-91360a4c2b91");
	});

	test("matches a linked phone account when queried by its ACI", () => {
		const checks = evaluateChecks(probes(), {
			account: "a6b28482-2e32-83d0-7f23-91360a4c2b91",
		});
		const linked = find(checks, "linked account");

		expect(linked?.status).toBe("ok");
		expect(linked?.detail).toBe("a6b28482-2e32-83d0-7f23-91360a4c2b91");
	});

	test("fails when the account is not linked", () => {
		const checks = evaluateChecks(probes({ accounts: [{ number: "+48999999999", aci: null }] }), {
			account: "+48123456789",
		});
		const linked = find(checks, "linked account");

		expect(linked?.status).toBe("fail");
		expect(linked?.detail).toContain("+48999999999");
		expect(linked?.hint).toContain("signal-cli link");
	});

	test("includes both number and ACI in mismatch detail when available", () => {
		const checks = evaluateChecks(
			probes({
				accounts: [
					{ number: "+48999999999", aci: "11111111-1111-1111-1111-111111111111" },
					{ number: null, aci: "22222222-2222-2222-2222-222222222222" },
				],
			}),
			{ account: "+48123456789" },
		);
		const linked = find(checks, "linked account");

		expect(linked?.status).toBe("fail");
		expect(linked?.detail).toContain("+48999999999 (11111111-1111-1111-1111-111111111111)");
		expect(linked?.detail).toContain("22222222-2222-2222-2222-222222222222");
	});

	test("reports an unreadable account list distinctly from an empty one", () => {
		const unreadable = find(
			evaluateChecks(probes({ accounts: null }), { account: "+48123456789" }),
			"linked account",
		);
		const empty = find(
			evaluateChecks(probes({ accounts: [] }), { account: "+48123456789" }),
			"linked account",
		);

		expect(unreadable?.detail).toBe("could not list accounts");
		expect(empty?.detail).toContain("no accounts linked");
	});

	test("fails when the cache directory is not usable", () => {
		const checks = evaluateChecks(probes({ dbWritable: false }), {});
		expect(find(checks, "cache database")?.status).toBe("fail");
	});

	test("warns when the cache directory is writable by other users", () => {
		const check = find(evaluateChecks(probes({ dbDirExposed: true }), {}), "cache directory");

		expect(check?.status).toBe("warn");
		expect(check?.hint).toContain("replace the database");
	});

	test("warns when the cache is readable by other users", () => {
		const checks = evaluateChecks(probes({ dbExposed: true }), {});
		const perms = find(checks, "cache permissions");

		expect(perms?.status).toBe("warn");
		expect(perms?.hint).toContain("chmod 600");
	});

	test("skips the account check when no account was given", () => {
		const checks = evaluateChecks(probes(), {});
		expect(find(checks, "linked account")).toBeUndefined();
	});
});

describe("collectProbes", () => {
	const runner = (
		results: Record<string, { code: number; stdout: string; stderr: string }>,
	): CommandRunner => ({
		async run(argv) {
			const key = argv.join(" ");
			return results[key] ?? { code: 127, stdout: "", stderr: "" };
		},
	});

	test("reads versions and filters the account list", async () => {
		const probes_ = await collectProbes(
			runner({
				"signal-cli --version": { code: 0, stdout: "signal-cli 0.14.11\n", stderr: "" },
				"java -version": { code: 0, stdout: "", stderr: 'openjdk version "25.0.1" 2026-09-16\n' },
				"signal-cli --output=json listAccounts": {
					code: 0,
					stdout: JSON.stringify([
						{ number: "+48123456789", aci: "a6b28482-2e32-83d0-7f23-91360a4c2b91" },
						{ number: null, aci: "B1C2D3E45F6047898ABCDEF012345678" },
					]),
					stderr: "",
				},
			}),
			{ account: "+48123456789", dbPath: "/tmp/signal-tui-probe/cache.db", bunVersion: "1.4.4" },
		);

		expect(probes_.signalCliVersion).toBe("signal-cli 0.14.11");
		expect(probes_.javaVersion).toContain("25.0.1");
		expect(probes_.accounts).toEqual([
			{ number: "+48123456789", aci: "a6b28482-2e32-83d0-7f23-91360a4c2b91" },
			{ number: null, aci: "b1c2d3e4-5f60-4789-8abc-def012345678" },
		]);
		expect(probes_.dbWritable).toBe(true);
	});

	test("records why a present signal-cli failed to run", async () => {
		const probes_ = await collectProbes(
			runner({
				"signal-cli --version": { code: 1, stdout: "", stderr: "Error: no JVM found\nmore detail" },
				"java -version": { code: 127, stdout: "", stderr: "" },
			}),
			{ account: "+48123456789", dbPath: "/tmp/signal-tui-probe3/cache.db", bunVersion: "1.4.4" },
		);

		expect(probes_.signalCliVersion).toBeNull();
		expect(probes_.signalCliError).toBe("Error: no JVM found");
	});

	test("treats a missing signal-cli as absent, and does not list accounts", async () => {
		let listed = false;
		const probes_ = await collectProbes(
			{
				async run(argv) {
					if (argv.join(" ") === "signal-cli --output=json listAccounts") {
						listed = true;
					}
					return { code: 127, stdout: "", stderr: "" };
				},
			},
			{ account: "+48123456789", dbPath: "/tmp/signal-tui-probe2/cache.db", bunVersion: "1.4.4" },
		);

		expect(probes_.signalCliVersion).toBeNull();
		// "not installed" must not look like "installed but broken".
		expect(probes_.signalCliError).toBeNull();
		expect(probes_.accounts).toBeNull();
		expect(listed).toBe(false);
	});

	test("returns an empty account list for an empty JSON array", async () => {
		const probes_ = await collectProbes(
			runner({
				"signal-cli --version": { code: 0, stdout: "signal-cli 0.14.11\n", stderr: "" },
				"java -version": { code: 127, stdout: "", stderr: "" },
				"signal-cli --output=json listAccounts": { code: 0, stdout: "[]\n", stderr: "" },
			}),
			{ account: "+48123456789", dbPath: "/tmp/signal-tui-probe4/cache.db", bunVersion: "1.4.4" },
		);

		expect(probes_.accounts).toEqual([]);
	});

	test("treats malformed or non-array listAccounts JSON as unreadable", async () => {
		for (const badStdout of ["Number: +48123456789\n", "{}\n", '[{"number":123}]\n']) {
			const probes_ = await collectProbes(
				runner({
					"signal-cli --version": { code: 0, stdout: "signal-cli 0.14.11\n", stderr: "" },
					"java -version": { code: 127, stdout: "", stderr: "" },
					"signal-cli --output=json listAccounts": { code: 0, stdout: badStdout, stderr: "" },
				}),
				{ account: "+48123456789", dbPath: "/tmp/signal-tui-probe5/cache.db", bunVersion: "1.4.4" },
			);

			expect(probes_.accounts).toBeNull();
		}
	});
});
