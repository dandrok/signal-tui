# signal-tui Backlog

Living source of truth for planned, active, and completed work. Updated after each feature or fix lands.

---

## In Progress

_None — pick next item from Planned below._

---

## Planned / Backlog

### 1. Inline `:<emoji>` Completion in Composer (and `edit`)
- **Problem:** Reaction prompt (`x`) already searches [emoji-catalog.ts](../src/domain/emoji-catalog.ts), but typing `:fire` in the composer does nothing.
- **Scope:**
  - Detect active `:query` token immediately before `buffer.cursor` (bounded by start-of-string or whitespace so URLs/timestamps like `12:30` do not trigger).
  - Add a row-budgeted 1-line suggestion strip wired through `frameLayout` (same pattern as `REPLYING_COMPOSER_HEIGHT`).
  - Give `Tab` / `Enter` / `↑` / `↓` precedence while the emoji picker is open so `Tab` accepts the highlighted emoji instead of switching panes.
  - Evaluate expanding `EMOJI_CATALOG` beyond the current 48 reaction entries.

### 2. Attachment Overlay Browser (`AttachPane`)
- **Problem:** Pressing `a` opens a cramped 1-row `PromptBar` showing a single candidate (`photos/ 1/5`), forcing blind directory traversal.
- **Scope:**
  - Move `attach` out of `PromptBar` into a dedicated full-pane overlay (following `SearchPane` layout/key-ownership conventions).
  - Multi-row scrollable directory listing with file sizes, directory indicators, and hidden-count indicator.
  - Intuitive folder navigation (`Enter` / `→` descend, `..` or `Backspace` on empty filter to step up) + fuzzy filename filtering.
  - **Open design decision:** Fast directory-scoped fuzzy matching vs. bounded async recursive search (must avoid synchronous directory walks freezing the event loop).

### 3. Optional Vim Composer Mode / `$EDITOR` Escape Hatch
- **Problem:** Power users wanting modal Vim editing inside the composer/edit fields without imposing double-`Esc` friction on default users.
- **Scope:**
  - Opt-in config option (e.g. `vimComposer` in settings) with explicit `INS` / `NRM` mode indicator so `Esc` transitions (`Insert -> Normal -> Pane`) remain unambiguous.
  - And/or `$EDITOR` escape hatch (`Ctrl+g`) for heavy/multi-line edits via temp file.

### 4. Clipboard Copy for Selected Text (OSC 52)
- **Problem:** `Ctrl+c` globally exits the application, so highlighted text in inputs cannot be copied with `Ctrl+c`.
- **Scope:** Investigate terminal-safe copy shortcut (e.g., `Alt+c` / `Ctrl+y`) emitting OSC 52 sequences (with fallback check) without breaking `Ctrl+c` exit behavior.

---

## Done

### Shared Input Engine (Cursor, Selection, Shortcuts)
- **Delivered:**
  - Pure grapheme-aware `TextBuffer` (`text`, `cursor`, `anchor`) and O(1) bounded boundary helpers in [text-boundaries.ts](../src/domain/text-boundaries.ts) and [text-edit.ts](../src/domain/text-edit.ts).
  - Cursor-centered horizontal viewport `inputWindow` in [input.ts](../src/domain/rows/input.ts) and shared `<InputLine>` component in [InputLine.tsx](../src/ui/InputLine.tsx) across `Composer`, `PromptBar` (`edit`, `reaction`, `forward`, `attach`, `new`), and `SearchPane`.
  - Shared keyboard handler in [text-input.ts](../src/ui/keys/text-input.ts): `←`/`→`, `Ctrl+←`/`→`, `Alt+b`/`f`, `Home`/`End`, `Ctrl+a`/`e`, `Shift` selection combos, `Backspace`, `Delete`/`Ctrl+d`, `Ctrl+w`/`Alt+Backspace`/`Ctrl+Backspace`, `Alt+d`/`Ctrl+Delete`, `Ctrl+u`/`k`, plus modified-key guard so shortcuts never leak literal characters.
  - Live `getState()` read inside [App.tsx](../src/ui/App.tsx) / [useRootState.ts](../src/ui/hooks/useRootState.ts) so batched/rapid keystrokes never read stale React render closures.
- **Baseline:** v0.7.1 shipped features (conversations, local SQLite cache + FTS5 search, replies, reactions, edits, deletes, hiding, forwarding, typing indicators, receipts, attachments send/open, demo mode).
