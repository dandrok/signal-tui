# Changelog

Notable changes, newest first. This file starts at 0.1.0 — earlier versions are in the
[releases](https://github.com/dandrok/signal-tui/releases).

`0.6.0` is the release where the terminal becomes the app's: it takes the screen over the way
lazygit does, and the thread starts looking like a conversation rather than a log.

## [0.12.1](https://github.com/dandrok/signal-tui/compare/v0.12.0...v0.12.1) (2026-12-31)


### Fixed

* **search:** address CodeRabbit jump edge cases and extract shared helpers ([533c78e](https://github.com/dandrok/signal-tui/commit/533c78e9341f625dd03acf895255c258d80d31da))
* **search:** guard pointedMessage until jumpTarget resolves ([3f35db7](https://github.com/dandrok/signal-tui/commit/3f35db7bf4d492777fd0bd28b75415407815b37b))
* **search:** jump to selected message instead of newest tail ([7046378](https://github.com/dandrok/signal-tui/commit/704637898d4b7384abadb02a625d6f4ebc45678a))
* **search:** jump to selected message instead of newest tail ([d40afff](https://github.com/dandrok/signal-tui/commit/d40afffdbc7c73a36380736cfe8b98f1229fd6a4))


### Internal

* **state:** simplify jump and selection conditions ([3fe90fc](https://github.com/dandrok/signal-tui/commit/3fe90fc71867ef84d8b53ddf1bbf8c82bb2a9cdc))

## [0.12.0](https://github.com/dandrok/signal-tui/compare/v0.11.0...v0.12.0) (2026-12-16)


### Added

* **cli:** accept and canonicalize ACI UUIDs for --account ([e1e29c3](https://github.com/dandrok/signal-tui/commit/e1e29c3debe68d8189c0aca46b3aa7d0060ba558))


### Fixed

* **cli,domain:** support ACI accounts, strict UUID normalization, and JSON listAccounts ([e3ffa2c](https://github.com/dandrok/signal-tui/commit/e3ffa2c69d89b6a9764ffced12241ff7193f8cf5))
* **doctor:** parse --output=json listAccounts and match ACI accounts ([86375c5](https://github.com/dandrok/signal-tui/commit/86375c56fb228924cb39a1bcc59e21b1a7af9619))
* **domain:** validate UUIDs strictly and normalize ACI accounts ([283719b](https://github.com/dandrok/signal-tui/commit/283719bb63984dce5547b60955d4eb42bf2edf28))

## [0.11.0](https://github.com/dandrok/signal-tui/compare/v0.10.1...v0.11.0) (2026-12-16)


### Added

* **backend:** add sendTyping to SignalBackend and adapters ([03602f8](https://github.com/dandrok/signal-tui/commit/03602f881b7c59b17fdaa1f43e99b435eb4dae31))
* **session:** add throttled outgoing typing notifications ([6e825e3](https://github.com/dandrok/signal-tui/commit/6e825e3557d16badde3e0a3a425f37604dfae6a8))
* **typing:** send outgoing typing indicators ([737f4c8](https://github.com/dandrok/signal-tui/commit/737f4c8f3d2e27c152c99ad91174ec0d08b90803))
* **ui:** emit outgoing typing indicators from composer ([90ceca7](https://github.com/dandrok/signal-tui/commit/90ceca7a3f6235459f028d7c9ad31f3f44f35fc2))


### Fixed

* **session:** avoid blocking sendText on typing cleanup ([649cd53](https://github.com/dandrok/signal-tui/commit/649cd53ff58aeb923d0aad953186f933ff6a0aa4))
* **session:** bound shutdown wait and isolate outgoing-typing ([3c12015](https://github.com/dandrok/signal-tui/commit/3c12015c0ef76d01333e093a9f777f491159ba83))
* **session:** flush pending-send typing state on shutdown ([778fb47](https://github.com/dandrok/signal-tui/commit/778fb475cf6009831cacaf9ab367ca9d1c4a17ca))
* **session:** serialize outgoing typing switches and stop on failed sends ([e725340](https://github.com/dandrok/signal-tui/commit/e72534058372e5cee1f45f73f2c23e0d678c4e60))

## [0.10.1](https://github.com/dandrok/signal-tui/compare/v0.10.0...v0.10.1) (2026-12-16)


### Fixed

* **signal:** resolve inline mentions in message text ([7a7bc32](https://github.com/dandrok/signal-tui/commit/7a7bc32e6ad6406fda5e8e47b9e19151618b7f2f))
* **signal:** resolve inline mentions in message text ([3e379b0](https://github.com/dandrok/signal-tui/commit/3e379b0264ffefb05c8d9c89851b1bb7d7f0709e))

## [0.10.0](https://github.com/dandrok/signal-tui/compare/v0.9.0...v0.10.0) (2026-12-16)


### Added

* add update check/command and require signal-cli &gt;= 0.14.11 ([9490aab](https://github.com/dandrok/signal-tui/commit/9490aab0930384fe10b794e46010f9c73435ce0f))
* **cli:** add signal-tui update command ([819d8f6](https://github.com/dandrok/signal-tui/commit/819d8f6e3fcdfc7c506c151b51b5b6bbc5a5bc58))
* **ui:** display available update banner in TUI ([2c1b285](https://github.com/dandrok/signal-tui/commit/2c1b2850929e3481eb8b616b8f1fc3d40a39231d))
* **update:** add npm update checker, cache, and install detection ([d26c624](https://github.com/dandrok/signal-tui/commit/d26c6244b7794f5058a78583b9cb85ac0a82b7f1))


### Fixed

* apply CodeRabbit auto-fixes ([e0a7131](https://github.com/dandrok/signal-tui/commit/e0a7131fdfeff3d455baa64a42d220487fdd41af))
* **doctor:** raise signal-cli hard floor to 0.14.11 ([16e1cef](https://github.com/dandrok/signal-tui/commit/16e1cefb2fb404cb3c4029896f8477f89ac57412))

## [0.9.0](https://github.com/dandrok/signal-tui/compare/v0.8.0...v0.9.0) (2026-11-29)


### Added

* **emoji:** add inline colon completion in composer and edit prompt ([2c774a3](https://github.com/dandrok/signal-tui/commit/2c774a374f195a9fd5f43845f5acfc8fde47b476))
* **emoji:** inline colon completion in composer and edit prompt ([f4c34ae](https://github.com/dandrok/signal-tui/commit/f4c34aeee4ce9f81c8bb8a2b29558fe4446fa7c1))


### Fixed

* **emoji:** keep dismissed state mid-token and hide stale edit hint ([99fc7a0](https://github.com/dandrok/signal-tui/commit/99fc7a03d0c84c801ecf7026e3c1af1ea2020292))

## [0.8.0](https://github.com/dandrok/signal-tui/compare/v0.7.1...v0.8.0) (2026-11-29)


### Added

* **input:** add cursor navigation, selection, and shortcuts ([4712aa4](https://github.com/dandrok/signal-tui/commit/4712aa481ae0dd76e470991f638591c708d6afd3))


### Fixed

* **ci:** pass PR head SHA to ai-review workflow ([20bd89a](https://github.com/dandrok/signal-tui/commit/20bd89a87392857330ddb28166f999dcb68604a1))
* **ci:** pin ai-review endpoint against PR-controlled env files ([c637553](https://github.com/dandrok/signal-tui/commit/c63755317f16771c20d70a613d0b91f3b10cbb05))
* **input:** preserve ZWJ, Unicode boundaries, and width budgets ([4aae945](https://github.com/dandrok/signal-tui/commit/4aae94543457b263edaa662e0520b91af05ed15c))
* **input:** snap viewport slice end forward to keep the cursor cluster ([e73e690](https://github.com/dandrok/signal-tui/commit/e73e6909e82021abdc937f5cd364ed719e571431))

## [0.7.1](https://github.com/dandrok/signal-tui/compare/v0.7.0...v0.7.1) (2026-11-09)


### Fixed

* **security:** a replay may only merge into a row by the same author ([469d802](https://github.com/dandrok/signal-tui/commit/469d802b807f8e23aaa0255eff28e4153d399231))
* **security:** bind a delete-for-everyone to the message's author ([b755435](https://github.com/dandrok/signal-tui/commit/b7554357cd9367ff521eda4be559b6dbbf6eaa4e))
* **security:** close the 2026-10-31 audit findings ([0cd16c4](https://github.com/dandrok/signal-tui/commit/0cd16c42e62167b8bed5fd86e56d9d4b66158a82))
* **security:** match a message's author by id, never by display label ([651bad3](https://github.com/dandrok/signal-tui/commit/651bad3b028f80aeddf5ff9bfddfadba77161aaf))
* **security:** sanitise the new-chat picker's choice line ([c95eb84](https://github.com/dandrok/signal-tui/commit/c95eb84cd64c717278a8e8ad692a3617da415850))
* **session:** notify only when a delete changed the store ([d57e9c5](https://github.com/dandrok/signal-tui/commit/d57e9c59a01f836455e21c4cd505e5e92a5a67c0))

## [0.7.0](https://github.com/dandrok/signal-tui/compare/v0.6.1...v0.7.0) (2026-11-09)


### Added

* **new-chat:** `n` starts a conversation with a contact or a number ([c7a9039](https://github.com/dandrok/signal-tui/commit/c7a9039d3ca63e70ab4dc5c177452e7603e86056))
* **new-chat:** `n` starts a conversation with a contact or a number ([0dc5336](https://github.com/dandrok/signal-tui/commit/0dc533625f4afed932e32a2229e1b8bc2077724b))


### Fixed

* **new-chat:** key a contact the way an incoming message is keyed ([c648d7e](https://github.com/dandrok/signal-tui/commit/c648d7e51ab260c73d7f34bd674ae6852e6ac29a))
* **release:** call the publish instead of expecting an event, and pin the tag ([16e4e31](https://github.com/dandrok/signal-tui/commit/16e4e313cf9d31172531f0b1cd275d2daf865273))
* **release:** compare the checkout to the tag, not to the tag's name ([c256c56](https://github.com/dandrok/signal-tui/commit/c256c56dc1fd98e118a194c3fc0e99c07a01507f))
* **release:** one entry point, because npm checks the caller's filename ([363c0aa](https://github.com/dandrok/signal-tui/commit/363c0aa5466c1a03f02151f970ede48c21a18871))
* **release:** pin the bot's action to the v5.0.0 commit ([57053ba](https://github.com/dandrok/signal-tui/commit/57053ba4eff077954606019f2c9a287c33edd28c))
* **release:** refuse a prerelease, and a tag that names another version ([1943646](https://github.com/dandrok/signal-tui/commit/1943646d5c5a05e4949d862d23b522f4df846bbf))
* **release:** refuse a tag that is not an ancestor of main ([b3f7c13](https://github.com/dandrok/signal-tui/commit/b3f7c13bfc5edd4f05e0881ac1594f1865b0481f))
* **session:** a failed write now reaches the caller that asked for it ([f1fcaa6](https://github.com/dandrok/signal-tui/commit/f1fcaa68b3c4e3c82e1d65d7628fa98b2da4b4c9))
* **thread:** a one-row cut says it was cut ([8c915fa](https://github.com/dandrok/signal-tui/commit/8c915fafc0c4e7e85493d8a24953bdf884aadd44))
* **ui:** the frame fits the terminal, and a one-row cut says it was cut ([3ec9b8c](https://github.com/dandrok/signal-tui/commit/3ec9b8c80955eca378d260e8f8bd9a6b0282d3c1))
* **ui:** the frame is exactly as tall as the terminal ([e018049](https://github.com/dandrok/signal-tui/commit/e018049ff2f82aa05ff46b8511fcfab72ac165ce))

## [0.6.0] — 2026-10-30

### Added

- **The whole screen.** The client enters the terminal's second screen buffer before its first
  frame and leaves it on the way out, so quitting returns the terminal exactly as it was — no dead
  frame above the prompt, and no wheel scrolling the shell history out from under a live UI. A
  terminal closed on us (`SIGTERM`, `SIGHUP`) unmounts rather than exits, so the engine is still
  stopped; a stream that is not a TTY (`--demo | cat`) gets none of it.
- **A gutter bar on both sides.** `▌` in green down every row you sent, `▎` in grey down every
  row you did not. Different weights rather than only different colours: thickness survives a
  monochrome terminal. The bar is drawn into each line, so a body or a filename that wraps keeps
  its bar on every row.
- **One header per burst.** A message from the same person within five minutes of the one above it
  spends no header: the block above has already named the speaker. Two rows never fold into a run
  — one that was deleted (its label names no author) and one somebody reacted to (the marker is
  drawn on the header and nowhere else) — and a row carrying the reply cursor `▸` always keeps its
  header, because the marker is the only thing pointing at what `r` answers.
- **A date divider** where the day changes: `──── Fri 30 Oct ────`, sized to the text area and one
  budgeted row, because a thread that prints `14:03` and nothing else reads a conversation that ran
  past midnight as one unbroken afternoon.
- **A colour per person.** A peer's name is coloured from their sender id, so a group stops being
  a wall of identical rows and the same person keeps their colour across restarts.

### Fixed

- **A failed mount still gives the screen back.** The cleanup began one line after `render()`, so a
  throwing prop expression could leave the terminal in the second buffer with the engine running
  behind it. The lifecycle now starts its cleanup before mounting, and a test proves the screen is
  not released until the app has actually exited.
- **Folding compares sender ids, not display labels.** Two members of a group both called "Marta"
  were folded into one block, which credited one with the other's words; outgoing and incoming
  never mix either.

### Internal

- **`Clock` answers three questions** — `time`, `dayKey`, `dayLabel` — instead of being a bare
  formatter, because a divider needs the calendar and the calendar is a zone the domain must not
  read for itself. One object through measurement and rendering is what keeps a divider from being
  counted in one place and titled in another.
- **`runWithScreen`** (`cli/run-app.ts`) owns take-screen → mount → wait → release → dispose, which
  is the first part of the entrypoint a test can call.
- **The row builders own their spacing**: `separatorFor` decides the divider, `headerTextFor` the
  fold, and `messageOverheadRows` adds up both, so `visibleWindow` fits what the pane draws.
- A blank row between speakers was rejected: decoration, one row that a quote or a body needs, and
  at three rows of pane it is the row that pushes the message out.
- No schema change: an existing cache opens as it is. 919 tests across 107 files.

`0.5.0` is the release where a received file opens: `o` hands it to your desktop, and `doctor`
starts saying when the engine is drifting rather than only when it is ancient.

## [0.5.0] — 2026-10-29

### Added

- **Open a received file** (`o`): the path `signal-cli` downloaded goes to your desktop's viewer
  (`xdg-open`, `open` on macOS). A message carrying several files opens a picker — `⇥`/`↑↓` walk
  it, `⏎` opens the highlighted one, and the list is frozen on the keystroke so `⏎` opens the row
  you are looking at. One file shows as `name 1/1` and opens on `⏎`; after the first successful
  open of the run, a one-file row opens with no prompt at all. This is the first thing the client
  does that leaves the terminal, so the rule is fixed in the use case: **only a file inside the
  engine's own attachments directory is launched** — `<data-dir>/attachments/<id>`, with `--config`
  and `--data-dir` honoured — and anything else is refused by name, without the path ever being
  probed for existence. A deleted, expired or view-once row, a file the engine kept no copy of
  (that includes everything you sent yourself), and a file that has left the disk each say why
  instead of doing nothing.
- **`doctor` warns when the engine drifts**: `0.14.9` is the release this build was verified
  against, `0.14.0` stays the floor. Below the floor it fails, between the two it warns and names
  both versions, above it says which one it was tested with. signal-cli has a roughly three-month
  compatibility clock, so "newer than 0.14.0" can be true, runnable, and about to silently stop
  receiving — which is not an `ok`.

### Fixed

- Confirming `o` in `--demo`, where there is no engine, did nothing at all: the prompt's effect was
  reachable only with a session, and a launch never needed one.
- The status line advertises `o` only for a row whose file the engine actually kept, so the hint
  cannot offer a key that would refuse.

### Internal

- **The open slice is a folder** (`src/app/usecases/open/`) split by how often each question is
  asked: `candidates` (what a row offers, from the paths' text alone — the status line asks it on
  every keystroke), `plan` (the same list once the disk agrees, and whether one may launch),
  `root` (which directory, and the boundary test), `launch` (a launch resolves "it did not fail
  immediately": `xdg-open` forks and then exits `3` when nothing handles the file, so the notice
  follows a 500 ms window rather than a `spawn` event), `context` (the wiring a test replaces).
- **`Attachment.id` is the file's name on disk; `filename` is what the sender called it.** A
  comment said the opposite, and `o` first shipped refusing every live attachment because of it.
  Checked against a real cache rather than the comment: 32 rows, 30 with an id, all 30 present at
  `<root>/<id>` with matching sizes.
- **The engine's data directory is one option with four names** — `-d`, `--data-dir`, `-c`,
  `--config` (`App.java:72` at v0.14.9) — so every spelling is read, and `undefined`/relative
  `XDG_DATA_HOME` behaviour matches the engine's.
- `state/prompt-refusals.ts` and `state/prompt-types.ts` split out of files that crossed the
  200-line cap; `ui/hooks/open-effect.ts` holds the one prompt effect that needs no session.
- No schema change: an existing cache opens as it is, still at version 10. 885 tests across 102
  files.

## [0.4.0] — 2026-10-28

### Added

- **Send a file** (`a`): the path prompt opens on the directory the client was started in. Typing
  narrows the listing, `⇥`/`↑↓` walk it, `⏎` on a folder descends into it and `⏎` on a file sends
  it. `~` is your home, and a dotfile stays out of the list until you type the dot — a picker
  that opens on `.bashrc` is worse than one that shows nothing. One file per message, up to
  Signal's 100 MB; an empty file and anything over the cap are refused before an upload starts,
  because a refused upload is a slower way of saying no.
- **The composer's words travel with the file.** "here's the CV" then `a` is one message, not a
  file followed by a sentence you have to paste back in: the draft is the message the attachment
  belongs to, and a reply in progress is answered — the quote and the file are not alternatives,
  the same rule `⏎` on a draft already followed. An empty composer sends a file with no text,
  which is a legal message.
- **`ignoreAttachments`**, as a config key, as `SIGNAL_TUI_IGNORE_ATTACHMENTS`, and as
  `--ignore-attachments`, resolved `flag > env > file > default` like every other setting. It is
  the only lever that stops `signal-cli` writing every file of every received message into
  `~/.local/share/signal-cli/attachments`, where nothing ever deletes it. Turning it on costs the
  file **names** — the engine never downloads what it was told to ignore, so it cannot report one,
  and the row falls back to `📎 image/jpeg (1.6 MB)`. That trade is stated next to the key in the
  README, because a preference that quietly makes the thread worse is not one worth hiding.

### Changed

- **A refused send gives the words back.** The composer is emptied when a file is submitted, the
  way `⏎` empties it, but a failure now restores the draft and its reply target instead of leaving
  you to retype a sentence you already wrote. Only into an empty box: a draft typed since is newer
  than the one that failed, and recovering old text by overwriting new text would be a second loss
  rather than a fix.

### Internal

- **The attachment slice is a folder** (`src/app/usecases/attach/`) with two halves and a barrel:
  `listing` answers *what can I pick* on every keystroke, `plan` answers *what happens if I pick
  this* once, on `⏎`. The listing is read inside the keystroke that changed the draft, so `a` then
  `⏎` in one tick sends the file the row was showing rather than the one before it.
- **Each prompt's confirm branch lives in `ui/hooks/prompt-effect.ts`**, and the backend's receive
  path in `signal-cli-backend/events.ts`: `useRootState` and the backend class had both passed the
  200-line cap, and neither was one subject any more.
- **`--ignore-attachments` is a `jsonRpc` argument, not a global one.** Checked against
  `signal-cli` v0.14.9: it is declared by `JsonRpcDispatcherCommand.attachToSubparser`, so it
  belongs after the subcommand, where `engineArgs` — placed before it, beside `--config` and the
  proxy flags — could never have put it. Both positions are pinned by a test.
- No schema change: an existing cache opens as it is. 836 tests across 100 files.

## [0.3.0] — 2026-10-28

### Added

- **Forward a message** (`f`): the picker opens over the conversations, typing narrows it by name,
  `⇥`/`↑↓` choose and `⏎` sends the same words on. Signal has no `forward` command and no
  "forwarded" field, so this is an ordinary send addressed elsewhere — which is also why the copy
  is text only: a message carrying files is refused out loud rather than sent as its caption. The
  chat the message came from is not one of the destinations.
- **Typing indicators**: a peer composing in the thread you have open fills the composer's empty
  row with `Marta is typing…`. It goes away on its own, because Signal never says "gave up":
  eight seconds is the deadline, and STOPPED ends it sooner when the other side sends one.
  Nothing is stored — a notice about the present lives in memory — so opening the client
  tomorrow never shows someone mid-sentence from last night.
- **A settings file** at `$XDG_CONFIG_HOME/signal-tui/config.json` (else
  `~/.config/signal-tui/config.json`) with `notify`, `db` and `engineArgs`, resolved per setting
  as `flag > env > file > default`. `--notify`/`--no-notify` and `SIGNAL_TUI_NOTIFY` override it
  for one run; `--db` and `SIGNAL_TUI_DB` do the same for the cache. Engine arguments are
  file-only — they are a standing preference — and are placed before `signal-cli`'s own
  subcommand, where its global options belong.
- A config file that cannot be used exits with the path and the offending setting instead of a
  shrug: an unknown key, a value of the wrong type or unreadable JSON is a mistake worth naming,
  and a silently ignored key is how a typo becomes "the binary is broken".

### Changed

- **Notifications can be switched off without muting the inbox.** `--no-notify`, the environment
  or the config file stop the toast and the bell; the unread badge and the window title still
  count what arrived, because they are not interruptions.
- The README's key table is one table again — a paragraph had split it in two, so four rows
  rendered as a second table with no header.

### Internal

- **The keymap is one file per mode** (`src/ui/keys/`): the map reached 201 lines against a hard
  cap of 200, so `types`, `search`, `prompt`, `composer` and `panes` sit behind a barrel that owns
  only the order they are asked in. A fifth prompt kind now has somewhere to be added without
  lengthening the file that orders them.
- **A forward freezes its candidate list** (`PromptState.candidates`) when the picker opens. The
  conversation list is ordered by activity, so an index resolved at confirm time could name
  whoever slid into that row — the row that is drawn and the row that is sent are now the same
  snapshot.
- **Typing never reaches the store or the write queue**, and a STOPPED for someone who was not
  showing is not a redraw. Its group id registers the group, because a typing notice can be the
  first thing a session sees from one.
- `.gitignore` said `node_modules/`, which matches a directory but not a symlink, so a worktree's
  link to the shared install could be committed — and was, breaking `bun install` on CI. The
  pattern matches either form now.
- No schema change: an existing cache opens as it is. 799 tests across 97 files.

## [0.2.0] — 2026-10-27

### Added

- **Edit your own message** (`e`): the prompt opens with the body it would replace, `⏎` saves,
  `Esc` cancels. The row reads `· edited` immediately — Signal never echoes a send back to the
  device that wrote it, so the local echo is what makes the change visible at all.
- **Delete for everyone** (`d`): asks first (`⏎` or `y`), then removes the message here and on
  every other device. Offered only on your own, still-standing messages.
- **Hide locally** (`D`): the row stays in the cache so a replayed envelope cannot arrive as new,
  but no read returns it — not the thread, not an older page, not search. Nothing goes on the
  wire.
- **A reaction picker**, because a terminal cannot insert an emoji: `x` opens with five
  suggestions, `⇥`/`↑↓` walk them, and `⏎` sends the highlighted one. Typing narrows the list by
  name — `heart`, `redheart`, `red heart`, `:tada:`, `laugh` — from a curated table of ~50
  entries with aliases (`src/domain/emoji-catalog.ts`), not Unicode's 3600.
- **Taking a reaction back**: typing the emoji you already added now removes it, instead of
  adding a twin. The wire took `remove` all along; the key did not offer it.

### Fixed

- **Reacting could refuse the emoji you just typed** ("not one emoji: nothing sent"), with the
  emoji plainly visible in the prompt. The prompt's draft was read from a ref that `setState`
  only refreshed on the next render, so a keystroke handled in the same tick as Enter reached
  the send path as an empty draft. The reducer now runs synchronously and the ref holds the
  result, which fixes it for every prompt — and for the reply target, which had the same race.
- A refusal now says **what** it refused — `not one emoji: 2 characters (U+1F44D U+1F44D)` —
  because "nothing sent" was the same sentence for an empty prompt, two emoji and a paste.

### Changed

- The status line only offers `e` and `d` while the pointer is on **your own** message, and
  pressing one on someone else's now says why instead of silently doing nothing. A notice also
  leads the status row now: it is the reason nothing happened, and Ink truncates from the end.
- The three message actions share one prompt (`state.prompt` with a kind) instead of a
  reaction-only one, so the keymap, the status line and the composer frame each had one rule to
  learn rather than three. The delete prompt is confirmed, never typed into: it is the one
  keystroke that changes what other people see.

### Internal

- Schema **v10**: `messages.is_hidden`, filtered on every read path *and* in the FTS query.
- Both stores answer `hideMessage` with "did a visible row change", so pressing `D` twice
  redraws once — the same contract the receipts and reactions already had.
- Wire shapes checked against signal-cli v0.14.9: **an edit is a `send` with `editTimestamp`**
  (`SendCommand` → `sendEditMessage`), and **a delete is its own method, `remoteDelete`**
  (`RemoteDeleteCommand`). Passing one for the other produces an envelope nobody reads.

## [0.1.0] — 2026-10-27

The release where the tree became one concern per file, and the composer stopped being the only
thing a key could write with.

### Added

- **Send a reaction.** `x` on the selected message opens a prompt in the composer's frame; type
  one emoji, `⏎` sends it, `esc` cancels. It appears immediately, because Signal never echoes a
  send back to the device that wrote it. Two emoji or a pasted paragraph are refused with a
  notice rather than truncated, and a deleted or expired message opens no prompt at all.
- A message you edit from another device now reaches this one as an edit (`syncMessage`'s
  `editMessage`), including a group edit that arrives with no destination.

### Fixed

- **Blank rows in the thread.** A sticker, poll, pin, group-call update, payment or shared
  contact carried no text or files but was still written as a message: a blank line, a bumped
  conversation, an unread count and a notification with no words in it — one per few seconds
  while a group call rang. They are events about something else and no longer produce a message.
- A payload with no timestamp no longer reaches the cache. It used to fail on `messages.sent_at`,
  surfacing as an error notice for a message that was never there.
- A disappearing-message timer change is kept. It carries no content, so the guard above would
  have dropped it — and our own outgoing messages are stamped from that number.

### Changed

- **The codebase, completely.** No source file is over 200 lines, which is a test and a lint rule
  rather than an intention. Each adapter answers in the same three files (which rows, what a
  conversation is, what a message becomes) and `tests/store-parity.test.ts` runs one script
  through both to keep them honest. The signal adapter is four modules — envelope mapping,
  schemas, the JSON-RPC client and its framing, the backend — and the UI's thread pane is a
  window rule, a row and a pane.
- `doctor` is a folder of checks rather than one file, so each check states its own advice; the
  report is unchanged.

### Internal

- 682 tests across 84 files; `bun run verify` is typecheck + lint + test.
- Import cycles: none, and no allowlist for one. Layering (`domain → ports → app → ui`) is
  enforced by `noRestrictedImports`, and a folder is entered through its `index.ts`.
