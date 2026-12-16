import { describe, expect, test } from "bun:test";
import { defaultDbPath, parseArgs, UsageError } from "../src/app/config";

const parse = (argv: readonly string[]) => parseArgs(argv, { defaultDbPath: "/tmp/cache.db" });

describe("parseArgs", () => {
	test("prints usage when given nothing", () => {
		expect(parse([])).toEqual({ mode: "help" });
	});

	test("understands --help and -h", () => {
		expect(parse(["--help"])).toEqual({ mode: "help" });
		expect(parse(["-h"])).toEqual({ mode: "help" });
	});

	test("understands --version and -v", () => {
		expect(parse(["--version"])).toEqual({ mode: "version" });
		expect(parse(["-v"])).toEqual({ mode: "version" });
	});

	test("selects demo mode", () => {
		expect(parse(["--demo"])).toEqual({ mode: "demo" });
	});

	test("--ignore-attachments is the flag's say, and absent is not false", () => {
		expect(parse(["--demo", "--ignore-attachments"])).toEqual({
			mode: "demo",
			ignoreAttachments: true,
		});
		expect(parse(["--demo"])).not.toHaveProperty("ignoreAttachments");
	});

	test("--no-notify and --notify are the flag's say, and absent is not false", () => {
		expect(parse(["--demo", "--no-notify"])).toEqual({ mode: "demo", notify: false });
		expect(parse(["--demo", "--notify"])).toEqual({ mode: "demo", notify: true });
		// Absent means the config file and the environment still decide; it must not read as
		// "the flag said off".
		expect(parse(["--demo"])).not.toHaveProperty("notify");
		expect(parse(["--account", "+48123456789", "--no-notify"])).toEqual({
			mode: "live",
			account: "+48123456789",
			dbPath: "/tmp/cache.db",
			notify: false,
		});
	});

	test("selects live mode with the account and default database", () => {
		expect(parse(["--account", "+48123456789"])).toEqual({
			mode: "live",
			account: "+48123456789",
			dbPath: "/tmp/cache.db",
		});
	});

	test("accepts --flag=value forms", () => {
		expect(parse(["--account=+48123456789", "--db=/tmp/other.db"])).toEqual({
			mode: "live",
			account: "+48123456789",
			dbPath: "/tmp/other.db",
		});
	});

	test("does not care about option order", () => {
		expect(parse(["--db", "/tmp/other.db", "--account", "+48123456789"])).toEqual({
			mode: "live",
			account: "+48123456789",
			dbPath: "/tmp/other.db",
		});
	});

	test("refuses to mix demo and live", () => {
		expect(() => parse(["--demo", "--account", "+48123456789"])).toThrow(UsageError);
	});

	test("rejects an unknown option instead of ignoring it", () => {
		expect(() => parse(["--live"])).toThrow(UsageError);
		expect(() => parse(["--json"])).toThrow(UsageError);
	});

	test("parses the update subcommand and its flags", () => {
		expect(parse(["update"])).toEqual({ mode: "update", json: false });
		expect(parse(["update", "--json"])).toEqual({ mode: "update", json: true });
		expect(parse(["update", "--help"])).toEqual({ mode: "help" });
		expect(parse(["update", "-h"])).toEqual({ mode: "help" });
		expect(() => parse(["update", "--account", "+48123456789"])).toThrow(UsageError);
	});

	test("accepts ACI UUIDs and canonicalizes uppercase or dashless forms", () => {
		const canonical = "a6b28482-2e32-83d0-7f23-91360a4c2b91";
		for (const input of [
			canonical,
			"A6B28482-2E32-83D0-7F23-91360A4C2B91",
			"A6B284822E3283D07F2391360A4C2B91",
		]) {
			expect(parse(["--account", input])).toEqual({
				mode: "live",
				account: canonical,
				dbPath: "/tmp/cache.db",
			});
		}
		expect(parse(["--account=a6b284822e3283d07f2391360a4c2b91"])).toEqual({
			mode: "live",
			account: canonical,
			dbPath: "/tmp/cache.db",
		});
	});

	test("rejects a malformed account", () => {
		for (const bad of [
			"48123456789",
			"+48abc",
			"+",
			"",
			"--------------------------------",
			"a6b28482-2e32-83d0-7f23-91360a4c2b9",
		]) {
			expect(() => parse(["--account", bad])).toThrow(UsageError);
		}
	});

	test("rejects a flag without its value", () => {
		expect(() => parse(["--account"])).toThrow(UsageError);
		expect(() => parse(["--db"])).toThrow(UsageError);
	});

	test("rejects an empty database path", () => {
		// An empty path makes SQLite open a private temp database: the cache would
		// silently stop persisting.
		expect(() => parse(["--db", ""])).toThrow(UsageError);
		expect(() => parse(["--db="])).toThrow(UsageError);
		expect(() => parse(["--db", "   "])).toThrow(UsageError);
	});

	test("rejects an in-memory database, which would lose the cache on exit", () => {
		expect(() => parse(["--db", ":memory:"])).toThrow(UsageError);
		expect(() => parse(["--db=file::memory:?cache=shared"])).toThrow(UsageError);
	});
});

describe("defaultDbPath", () => {
	test("uses XDG_DATA_HOME when set", () => {
		expect(defaultDbPath({ XDG_DATA_HOME: "/xdg" }, "/home/x")).toBe("/xdg/signal-tui/cache.db");
	});

	test("falls back to ~/.local/share", () => {
		expect(defaultDbPath({}, "/home/x")).toBe("/home/x/.local/share/signal-tui/cache.db");
	});
});
