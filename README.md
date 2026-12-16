# signal-tui

A terminal Signal client. Ink + Bun, local-first: messages live in SQLite on your
machine, all Signal traffic runs solely through
[`signal-cli`](https://github.com/AsamK/signal-cli) over JSON-RPC on stdio, and the only
network request the TUI makes is an optional 24-hour cached version check against npm
(disable via `NO_UPDATE_NOTIFIER=1` or `SIGNAL_TUI_NO_UPDATE_CHECK=1`).

**Status: pre-1.0 — a full-screen client that moves files both ways, and a demo you can
talk to.** Read, send, start a conversation with a contact or a number, groups, replies, reactions,
edits, delete-for-everyone, local hiding, forwarding, typing indicators, unread counts, read
receipts, sending a file with a caption, and opening a file someone sent all work against a real
account. It takes the terminal over the way lazygit does, and the thread marks who spoke: a bar down
the gutter, one header per burst, a colour per person and a divider when the day changes. The
version is the one npm shows; what changed, and when, is in
[CHANGELOG.md](./CHANGELOG.md).

> **Unofficial.** Not affiliated with Signal Messenger LLC. It is a terminal front
> end for [`signal-cli`](https://github.com/AsamK/signal-cli), which does the
> protocol work.

![signal-tui in --demo mode: conversations on the left, and a thread on the right with a reply, a reaction, read ticks and a date divider](./demo/demo.gif)

That is `--demo`: built-in sample data, no account, no `signal-cli`, and the sample people
answer you. The recording is generated from [`demo/demo.tape`](./demo/demo.tape) — `vhs
demo/demo.tape` from the repo root — so it can be re-shot when the interface changes.

## Contents

- [Changelog](./CHANGELOG.md)
- [Install](#install)
- [Link your account](#link-your-account)
- [First run](#first-run)
- [Settings](#settings)
- [Keys](#keys)
- [How it works](#how-it-works)
- [What works](#what-works)
- [Not there yet](#not-there-yet)
- [Security notes](#security-notes)
- [Troubleshooting](#troubleshooting)
- [From source](#from-source)
- [Architecture](#architecture)
- [License](#license)

## Install

```sh
npm i -g signal-tui       # the bin is run by bun, so Bun must be on PATH
signal-tui --version
signal-tui --demo         # built-in sample data: no account, no signal-cli
signal-tui update         # check npm and upgrade using your JS package manager
```

`--demo` is the honest first step: it shows the interface without touching your
account or requiring `signal-cli` at all. It is also interactive — the sample
thread answers you, so sending, replying, reacting and searching run through the
same write path a live account uses.

Bun 1.4.3+ is the only thing this needs (`curl -fsSL https://bun.sh/install | bash`).
Everything below is about using it with **your** account.

## Link your account

`signal-tui` is a **front end**. It cannot talk to Signal's servers and it cannot
link a device by itself — [`signal-cli`](https://github.com/AsamK/signal-cli) does
both. Install and verify `signal-cli` first; the TUI is useless without it.

| You need | Why | Notes |
|---|---|---|
| **A Signal account on your phone** | this computer becomes a *linked device* | Signal → Settings → Linked devices |
| **`signal-cli` 0.14.11+** on `PATH` | speaks the protocol | the GraalVM native build needs no Java |
| **Bun 1.4.3+** | the TUI runs on Bun, not Node | `curl -fsSL https://bun.sh/install \| bash` |
| **`qrencode`** | turns the link URI into a scannable code | both linking routes use it; no text fallback |

Step-by-step instructions for each platform, including verifying the `signal-cli`
download before you run it: **[SETUP.md](./SETUP.md)**.

```sh
signal-cli --version     # must print 0.14.11 or newer
```

Linking is a one-time step, and it always needs your phone: Signal shows a QR code
that the phone scans. **Nothing can automate that part.**

```sh
signal-cli link -n signal-tui     # prints a sgnl://linkdevice?… URI
```

The native build's QR art is unusable (its charset is US-ASCII, so it emits `?`
instead of block characters), so render the URI yourself:

```sh
signal-cli link -n signal-tui | grep -o 'sgnl://[^ ]*' \
  | tr -d '\n' | qrencode -t ANSIUTF8       # scan the QR with your phone
```

The URI goes in on **stdin**, never as an argument: a command line is readable by
every user on the machine through `/proc/<pid>/cmdline` while `qrencode` runs, and a
device-link URI is a credential.

Then **Signal → Settings → Linked devices → Link new device**. `signal-cli`
confirms with `Associated with: +48…`.

If you have the package — cloned or installed — `bun run link` does the same thing
and writes a PNG instead, which is easier to scan from a phone. Run it from a clone,
or from the installed package directory (`~/.bun/install/global/node_modules/signal-tui`).
It needs `qrencode` for that; without it the script prints the URI and install help
and stops, exactly like the one-liner above:

```sh
bun run link
```

## First run

```sh
signal-tui --account +48123456789
```

| Flag | Meaning |
|---|---|
| `--account <number or aci>` | the linked account to act as |
| `--db <path>` | cache location (default `$XDG_DATA_HOME/signal-tui/cache.db`, else `~/.local/share/signal-tui/cache.db`) |
| `--notify` / `--no-notify` | desktop toast and bell for a message in another thread (on by default) |
| `--ignore-attachments` | do not download the files that arrive with messages |
| `--demo` | sample data, no account — the thread answers you |
| `update [--json]` | check npm for a newer version and upgrade (`--json` prints status only) |
| `--version`, `--help` | what they say |

The first sync fills the cache with what your account can see. History from before
you linked that device is not available — Signal does not backfill it.

## Settings

Standing preferences live in one JSON file — `$XDG_CONFIG_HOME/signal-tui/config.json`, else
`~/.config/signal-tui/config.json`. All of it is optional; a missing file is the defaults.

```json
{
  "notify": false,
  "ignoreAttachments": true,
  "db": "/home/you/.local/share/signal-tui/cache.db",
  "engineArgs": ["--config", "/home/you/.config/signal-cli"]
}
```

| Key | Meaning |
|---|---|
| `notify` | toast and bell for a message in a thread you are not looking at |
| `ignoreAttachments` | stop `signal-cli` downloading every file that arrives into its own directory |
| `db` | where the cache lives — the same thing `--db` sets, for every run |
| `engineArgs` | extra arguments for `signal-cli`, placed before its `jsonRpc` subcommand — they must be options of `signal-cli` itself (a `jsonRpc` option placed there is rejected) |

**`flag > env > file > default`**, per setting: `--db` beats `SIGNAL_TUI_DB`, which beats `"db"`;
`--notify`/`--no-notify` beats `SIGNAL_TUI_NOTIFY` (`on`/`off`, `1`/`0`, `true`/`false`), which
beats `"notify"`; `--ignore-attachments` beats `SIGNAL_TUI_IGNORE_ATTACHMENTS`, which beats
`"ignoreAttachments"`. Engine arguments are file-only — they are a standing preference, not
something to retype per run.

**`ignoreAttachments` costs you the file names.** `signal-cli` never downloads a file it was told
to ignore, so it cannot report a filename: the pane keeps showing the message and says
`📎 image/jpeg (1.6 MB)` instead of `📎 photo.jpg (1.6 MB)`. It is the honest trade for a client
that does not want a copy of every attachment a stranger sends sitting in
`~/.local/share/signal-cli/attachments`, where nothing deletes it.

A config file that cannot be used is an error rather than a shrug: an unknown key, a value of the
wrong type or unreadable JSON is reported with the path and the setting, and the client exits.
Nothing secret belongs in there — the account is a flag, and the cache path is not a credential.

## Keys

| Key | Action |
|---|---|
| `Tab` / `Shift-Tab` | move between conversations → messages → composer |
| `j` / `k` | move the selection, or scroll the message pane when it has focus |
| `PgUp` / `PgDn` | scroll the message pane by ten messages |
| `i` or `⏎` | focus the composer |
| `r` | reply to the selected message (message pane) |
| `x` | react to the selected message: a picker opens — `⇥`/`↑↓` to choose, type a name (`heart`, `redheart`, `tada`) to filter, `⏎` sends. Typing the emoji you already added takes it back |
| `f` | forward a message to another conversation: the picker opens — type to narrow by name, `⇥`/`↑↓` to choose, `⏎` sends. Text only, so a message with files is refused rather than sent as its caption |
| `a` | send a file to the open conversation: the path prompt opens on the directory you started in — type to narrow, `⇥`/`↑↓` to choose, `⏎` on a folder descends into it, `⏎` on a file sends it. Whatever is in the composer rides along as the message, and a reply in progress is answered. `~` is your home; dotfiles stay hidden unless you type the dot |
| `e` | edit your own message: the prompt opens with its body (`:` opens inline emoji completion), `⏎` saves, `Esc` cancels |
| `d` | delete your own message for everyone — it asks first, `⏎` or `y` confirms |
| `D` | hide a message on this device only; nothing is sent and nobody else is affected |
| `n` | start a conversation, from the conversation list: type a name from your contacts or a phone number, `⇥`/`↑↓` to pick, `⏎` opens the thread (creating an empty one when nobody has written in it yet). Signal has no directory, so a name that is not one of your contacts is not findable by searching — a number always works |
| `o` | open a file on the selected message with your desktop's viewer (`xdg-open`, `open` on macOS). A message with several files opens a picker — `⇥`/`↑↓` to choose, `⏎` opens the highlighted one; a message with one opens it directly, after the first press of the run. Only files `signal-cli` itself downloaded are launched; anything outside its attachments directory is refused by name |
| `⏎` | send the draft, accept an open `:emoji` suggestion, or send the emoji while reacting |
| `/` | search cached history — `↑` / `↓` to pick a hit, `⏎` to open it, `Esc` to close |
| `Esc` | dismiss an open `:emoji` list, cancel a reply, leave the composer, cancel a reaction, or close search |
| `q` | quit, from any pane; `Ctrl-C` quits from anywhere, modes included |

`e` and `d` act on a message you wrote, so the status line only offers them while the pointer is
on one of yours — and pressing either on someone else's message says why instead of doing
nothing. `r`, `x`, `f` and `D` work on anyone's message; `f` is offered while the message has
text, because a copy that dropped the files would be half a message. `a` is about the
conversation rather than the pointer, so it works from the list too.

The pane border shows which box has the keyboard; while a prompt is open it replaces the
composer, and its border turns red for the one that changes things for other people.

## How it works

```mermaid
flowchart TD
  phone["Your phone<br/>Signal account"] <-->|"encrypted"| servers["Signal servers"]
  servers <-->|"the protocol"| cli["signal-cli<br/>linked device"]
  cli <-->|"JSON-RPC over stdio"| tui["signal-tui<br/>ink + React"]
  tui <-->|"read / write"| cache[("cache.db<br/>SQLite + FTS5")]
```

An arriving message travels one direction, and never leaves your machine:

```mermaid
flowchart LR
  env["envelope"] --> map["map to a<br/>conversation + message"]
  map --> store["cache write"]
  store --> fts["search index<br/>(trigger)"]
  store --> pane["pane window<br/>measured in rows"]
```

What that buys you: all Signal messaging traffic and crypto belong to `signal-cli`; this
project owns the local cache, the search index, and the screen (plus the 24-hour cached
npm version check, when enabled). Killing the TUI loses nothing but the last second of typing.

## What works

**Reading.**

- conversations from your account, keyed per group rather than per sender, with unread counts that
  clear when you open a thread and stay clear while you watch it
- **a thread you can read**: your messages carry a green bar in the gutter and the other side a
  grey one, a burst from one person draws a single header, each person's name keeps its own
  colour, and a divider says which day you are looking at
- **history in pages**: the newest 50 messages load first, and `k` at the top of what is loaded
  asks for the page behind it (keyset, so messages arriving mid-scroll cannot shift a page into a
  duplicate or a hole). Pages already walked back to survive an incoming message instead of being
  thrown away
- **replies** draw what they answer above their own text (`┃ 12:34 Marta: the original`), looked up
  in the thread — so a quote of something deleted or expired reads `message deleted` /
  `message expired` rather than reviving text that is gone. The cache keeps only *which* message is
  quoted, never a second copy of its words
- **read receipts and delivery ticks**: the other side sees "read" when you open the chat, not when
  the message arrives; your own rows show `✓` once their device has one and `✓✓` once they read
  it, and the strongest receipt wins, so a delivery that arrives after a read cannot take the
  second tick away
- **typing indicators**: a peer composing in the thread you have open fills the composer's empty row
  with `Marta is typing…`, and the line goes away on its own even if they stop without saying so.
  Nothing of it is stored — a notice about the present, in memory, with a deadline — so opening the
  client tomorrow never shows someone mid-sentence from last night
- **notifications**: a message in a thread you are not reading rings the terminal bell and sends a
  desktop notification (`OSC 9` — kitty, Ghostty, WezTerm, iTerm2 and Windows Terminal show it; a
  terminal without it just rings), and the window title carries the unread count. The text is
  sanitised and length-capped before it enters the sequence: a notification is the one place a
  peer's words leave the pane
- files shown by name and size, with the caption when the sender wrote one; **view-once messages**
  are recorded but never kept, so the row says `view-once message · not stored` and there is
  nothing to recover later
- local full-text search over cached bodies (`/`), and history persisted across restarts

**Writing.** The keys and their prompts are in [Keys](#keys); this is what they buy.

- sending, with the message appearing immediately (Signal never echoes a transcript back to the
  device that wrote it), and messages you sent elsewhere showing up here with the server timestamp
  as identity
- **edits**: a correction replaces the body and marks the row `· edited` — one made on your phone
  arrives on a second path (`syncMessage.sentMessage`) and is applied the same way, and your own
  goes through the same rule
- delete-for-everyone, reflected in the cache; **hiding** is the local half of it — the row stays,
  no read returns it, and nothing goes on the wire
- **reactions**: an emoji a peer adds is shown on the message's author row (`👍 2`), a second emoji
  from the same person replaces the first, and a removal takes it away. Yours appears immediately,
  without waiting for a transcript Signal never sends back
- **inline `:emoji` completion**: typing `:fire` (or `:`) in the composer or edit prompt opens a
  one-row suggestion bar (`↑↓` to choose, `⇥` or `⏎` to insert, `Esc` to dismiss) without
  triggering inside times (`12:30`) or URLs
- **replies** send the quoted text with them and keep a `▸` on the message being answered; picking
  an older one scrolls the thread down to it
- **starting a conversation** (`n`): one box over your contacts and a typed number. It is the same
  gesture whether the thread exists or not — `⏎` opens it, and an empty thread is a local row until
  the first message makes it real, which is what keeps "start a chat" from needing the network
- **sending a file** keeps whatever is already in the composer as its message — "here's the CV"
  then `a` is one message, not two — one file per message, up to Signal's 100 MB. The echo keeps
  the path, so the row shows the name and size without waiting for a transcript that never arrives
- **disappearing messages**: a message whose timer runs out keeps its row so the thread keeps its
  shape, but its text and file references are deleted from the cache — and from the search index
  with them. The sweep runs at startup and after every incoming envelope, so a timer is honoured
  while you are not looking at the conversation; your own sent messages inherit the conversation's
  timer, because Signal never echoes them back
- keyboard-first panes: the message window is measured in terminal rows, so a short terminal still
  shows the newest message rather than clipping it

## Not there yet

- **hiding a message for good**: `D` is a one-way write in this cache — there is no way back
  short of deleting the database, and hidden rows are not listed anywhere
- **stickers, polls, polls' votes, pins, payments and group-call updates are ignored.**
  They arrive as data messages with no text and no files, so the client does not draw a
  row for them at all — no blank line, no unread count, no notification
- quoting **attachments** in a reply, and replying to a view-once message — a reply whose
  target is outside the loaded window reads `not loaded`, because the quoted text is not
  stored
- **forwarding a message with files**: a forward sends the words only — Signal has no `forward`
  command and no "forwarded" field, so it is a re-send to another conversation, and the picker
  refuses a message with attachments rather than sending its caption alone
- the **full** emoji set: the picker carries a curated table of ~120 names rather than Unicode's
  3600, so a rare emoji has to be pasted rather than named. Adding one is a line in
  `src/domain/emoji-entries.ts`
- an **editor** for long messages: the config file has no `editor` key yet, because nothing
  would read it — a message long enough to leave the composer for `$EDITOR` is a feature of its
  own, and a key the binary ignores is a promise it does not keep
- history from before you linked this device
- **view-once messages are not shown at all**, only announced: this client keeps no copy,
  and files are not rendered yet, so there is nothing to open. Note that `signal-cli`
  still downloads the attachment to its own directory — the guarantee is about *this*
  cache, not about the engine's storage
- `doctor` and `link` are scripts, not subcommands: run them with Bun from a clone or
  from the installed package directory, since `signal-tui` exposes only the TUI

Attachments themselves are never downloaded by this app: `signal-cli` stores them
under `~/.local/share/signal-cli/attachments`, and the pane shows the file's name and
size. `o` hands one of those paths to your desktop's viewer — and only one of *those*:
a path that is not inside the engine's directory is refused, because a filename a
sender chose must never be able to make this client run something.

## Security notes

- Linking makes this computer a **device on your account**: `signal-cli` stores the
  account keys under `~/.local/share/signal-cli`, and this TUI stores decrypted
  messages in `$XDG_DATA_HOME/signal-tui/cache.db` (`~/.local/share` when that is
  unset). Both are plaintext on disk, so
  full-disk encryption is what protects them at rest.
- The cache is created `0600` inside a `0700` directory, and `--db` refuses a
  location other users can write to.
- Message text is drawn into your terminal, so it is stripped of escape sequences
  (including the 8-bit C1 forms), bidi overrides and zero-width characters at the
  display boundary: a message cannot recolour the pane, hide its own text, or
  reorder what it says.
- Messaging makes **no network calls** from this client: it talks to `signal-cli` over
  stdio, and Signal's servers see exactly what they would see for any linked device. On
  interactive startup, `signal-tui` checks `registry.npmjs.org/signal-tui/latest` at most
  once every 24 hours (cached under `$XDG_CACHE_HOME/signal-tui/update-check.json`); set
  `NO_UPDATE_NOTIFIER=1` or `SIGNAL_TUI_NO_UPDATE_CHECK=1` to disable update checks.
- Remove the device any time under **Signal → Settings → Linked devices**.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `signal-cli not found` | not on `PATH` | install it, or add its directory to `PATH` (`SETUP.md`) |
| one actionable line, exit 1 | no account linked, or `--account` wrong | `signal-cli listAccounts` |
| QR shows `?` blocks | native build's US-ASCII charset | render the `sgnl://` URI with `qrencode` |
| `ExceptionInInitializerError`, `No space left on device` | signal-cli unpacks libsignal into `/tmp` | `JAVA_TOOL_OPTIONS="-Djava.io.tmpdir=/roomy/dir" signal-cli listAccounts` (JVM build; swap in the command you run) |
| messages arrive but the pane is empty | cache opened elsewhere | check `--db`; the cache is per path |
| several `signal-tui` windows | one `signal-cli` per account | run one TUI at a time |
| `signal-tui update` does not auto-install | running from git, `bunx`/`npx`, Homebrew, or Nix | run the printed upgrade command yourself |
| disable update banner | 24h check against npm registry | set `NO_UPDATE_NOTIFIER=1` or `SIGNAL_TUI_NO_UPDATE_CHECK=1` |

`bun run doctor -- --account +48123456789` checks the engine, the account, the cache
and its permissions. It runs from a clone *or* from the installed package directory
(`~/.bun/install/global/node_modules/signal-tui` for a Bun global install), because
the tarball ships `src/` and `package.json`. What it does **not** offer is a
`signal-tui doctor` subcommand — only `signal-tui` itself is a global binary.

The engine row checks against `0.14.11` (the minimum supported and verified release).
Below `0.14.11` is a **failure**: signal-cli tracks a protocol that moves and older
releases stop working or lack required fixes. Above it is fine (untested), and the row
says which of those you are looking at rather than a bare tick.

## From source

```sh
git clone https://github.com/dandrok/signal-tui && cd signal-tui
bun install
bun run setup          # enables the tracked git hooks
bun run link           # link this machine (QR as a PNG)
bun start --demo       # demo mode; with no flag it prints usage and exits
bun test               # unit, adapter and ink render tests
bun run verify         # typecheck + lint + tests: the gate CI runs
```

## Architecture

Ports and adapters: `src/domain` holds no IO, and `src/ui` renders and handles keys
with ink — but neither reaches for an adapter.

```
src/
  domain/        pure types, rows, formatting helpers
  ports/         MessageStore, SignalBackend interfaces
  adapters/
    memory/      demo store       store · read · conversations · message-rules · seed
                                  + demo-backend (the transport `--demo` sends on)
    sqlite/      durable cache    store · read-messages · conversations · message-rules
                                  + hydrate (rows → messages) · schema (runs the migrations)
    signal/      JSON-RPC engine  map-envelope/ · schemas/ · json-rpc-client/ · commands
  app/           state/ (one reducer per subject) · session/ · usecases/ (one folder per feature)
  ui/            ink components · message-pane/ · hooks/
  cli.tsx        composition root · link.ts / doctor.ts entry points
```

Both stores answer the same three questions in the same three files — which rows to read, what
a conversation is, what a message becomes — while SQLite additionally hydrates rows and owns
the schema. `tests/store-parity.test.ts` runs one script through both and compares state *and*
return values after every step, which is what keeps the two answering alike.

Four rules, all of them tests rather than intentions:

- **layering** — `noRestrictedImports` in `biome.json`: `domain` cannot reach for ink or an
  adapter, `ui` cannot reach for an adapter, `app` cannot reach for either.
- **no file over 200 lines** — `tests/architecture.test.ts` fails on any file that is longer,
  and biome reports the same limit as an error while you type. There are no exceptions.
- **no import cycles**, and no allowlist for one: the test asserts the set is empty.
- **a folder is entered through its `index.ts`** — internals stay private, and one use-case
  folder cannot import its sibling.

Schema changes are append-only migrations: `sqlite/migrations.ts` is the history, and
`sqlite/schema.ts` is the only code that runs it.

## License

MIT — see [LICENSE](./LICENSE).
