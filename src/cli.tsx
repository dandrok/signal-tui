#!/usr/bin/env bun
import { render } from "ink";
import { createDemoBackend } from "./adapters/memory/demo-backend";
import { InMemoryStore } from "./adapters/memory/store";
import { spawnSignalCliBackend } from "./adapters/signal/spawn";
import { SqliteMessageStore } from "./adapters/sqlite/store";
import type { CliConfig } from "./app/config";
import { defaultDbPath, parseArgs, USAGE, UsageError } from "./app/config";
import { formatStartupFailure } from "./app/report";
import type { Session } from "./app/session";
import { createSession } from "./app/session";
import type { Settings } from "./app/settings";
import {
	cacheDefault,
	configPath,
	readSettingsFile,
	resolveSettings,
	SettingsError,
} from "./app/settings";
import { runUpdateCommand } from "./app/update";
import { defaultOpenContext } from "./app/usecases/open";
import { VERSION } from "./app/version";
import { takeOverScreen } from "./cli/alternate-screen";
import { ensurePrivateDirectory } from "./cli/paths";
import { runWithScreen } from "./cli/run-app";
import type { MessageStore } from "./ports/store";
import { Root } from "./ui/Root";

if (typeof Bun === "undefined") {
	console.error(
		"signal-tui requires the Bun runtime.\nInstall it with: curl -fsSL https://bun.sh/install | bash\nDocs: https://bun.sh/docs/installation",
	);
	process.exit(1);
}

const argv = process.argv.slice(2);
let initialConfig: CliConfig;
try {
	initialConfig = parseArgs(argv, { defaultDbPath: defaultDbPath() });
} catch (error) {
	if (error instanceof UsageError) {
		console.error(`${error.message}\n\n${USAGE}`);
		process.exit(2);
	}
	throw error;
}

if (initialConfig.mode === "help") {
	console.log(USAGE);
	process.exit(0);
}

if (initialConfig.mode === "version") {
	console.log(`signal-tui ${VERSION}`);
	process.exit(0);
}

if (initialConfig.mode === "update") {
	process.exit(await runUpdateCommand(initialConfig.json));
}

let config: CliConfig;
let settings: Settings;
try {
	// Loaded only for demo/live so help, version, and update still work when config.json is broken.
	const file = readSettingsFile(configPath());
	config = parseArgs(argv, {
		defaultDbPath: cacheDefault(file, process.env, defaultDbPath()),
	});
	const notify = config.mode === "live" || config.mode === "demo" ? config.notify : undefined;
	const ignoreAttachments =
		config.mode === "live" || config.mode === "demo" ? config.ignoreAttachments : undefined;
	settings = resolveSettings({ file, notify, ignoreAttachments });
} catch (error) {
	if (error instanceof UsageError) {
		console.error(`${error.message}\n\n${USAGE}`);
		process.exit(2);
	}
	if (error instanceof SettingsError) {
		// The file's own message names the path and the setting; a usage dump would bury it.
		console.error(`config: ${error.message}`);
		process.exit(2);
	}
	throw error;
}

interface Running {
	readonly store: MessageStore;
	readonly session: Session | undefined;
	readonly dispose: () => Promise<void>;
}

async function startDemo(): Promise<Running> {
	// A real session over a backend that never speaks to anything: every write the demo makes —
	// the local echo, a reply marker, a read receipt — is produced by the code a live account
	// runs, so `--demo` shows the client instead of an impression of it.
	const store = new InMemoryStore();
	const session = createSession({ store, backend: createDemoBackend() });
	await session.start();
	return { store, session, dispose: () => session.stop() };
}

async function startLive(account: string, dbPath: string, settings: Settings): Promise<Running> {
	ensurePrivateDirectory(dbPath);
	const store = new SqliteMessageStore({ path: dbPath });

	// Spawning happens here too: a missing signal-cli throws before start(), so
	// both steps share one failure path, and the child is stopped if start fails.
	const session = await (async () => {
		const { backend } = spawnSignalCliBackend({
			account,
			engineArgs: settings.engineArgs,
			ignoreAttachments: settings.ignoreAttachments,
		});
		const opened = createSession({ store, backend });
		try {
			await opened.start();
		} catch (error) {
			await backend.stop().catch(() => undefined);
			throw error;
		}
		return opened;
	})().catch((error: unknown) => {
		store.close();
		console.error(formatStartupFailure(account, error));
		process.exit(1);
	});

	return {
		store,
		session,
		dispose: async () => {
			await session.stop();
			store.close();
		},
	};
}

const running =
	config.mode === "live"
		? await startLive(config.account, config.dbPath, settings)
		: await startDemo();

// The screen is taken over before the first frame, so the app never draws into the buffer the
// shell's history lives in: on exit the terminal comes back exactly as it was, instead of with a
// dead frame above the prompt and a wheel that scrolls the shell out from under a live UI.
let instance: ReturnType<typeof render> | undefined;

// A terminal closed on us (`SIGTERM`, `SIGHUP`) must not stay in the second buffer. Unmount rather
// than exit, so the normal path below runs and the engine is stopped with it.
const stop = (): void => {
	instance?.unmount();
};
process.on("SIGTERM", stop);
process.on("SIGHUP", stop);

try {
	await runWithScreen({
		takeOver: () => takeOverScreen(process.stdout),
		mount: () => {
			instance = render(
				<Root
					store={running.store}
					session={running.session}
					notify={settings.notify}
					// The engine's own data directory, which `--config` in `engineArgs` may have moved:
					// `o` may only launch files the engine downloaded, so it has to look where the
					// engine writes.
					open={defaultOpenContext(settings.engineArgs)}
				/>,
			);
			return instance;
		},
		dispose: () => running.dispose(),
	});
} finally {
	process.off("SIGTERM", stop);
	process.off("SIGHUP", stop);
}
