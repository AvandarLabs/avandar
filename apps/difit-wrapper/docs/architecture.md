# Architecture

`dif` is a Ratatui TUI that runs difit and an LLM frontend side by side, and
pipes new difit comments into the LLM automatically. Claude is the default;
`--codex` or `-cx` runs the right pane with Codex instead.

## Module map

```
src/
├── main.rs            entry: parse CLI, call tui::run
├── lib.rs             module declarations
├── protocol/          viewer-independent review protocol v1 primitives
│   ├── addressing.rs  review keys, slugs, and XDG state paths
│   ├── fs_secure.rs   directory publication and synced exclusive and atomic writes
│   ├── git_inputs.rs  Git-backed addressing inputs
│   ├── guide.rs       guide document and group types
│   ├── json_format.rs protocol JSON encoding
│   ├── lock.rs        exclusive holder records, timed retry, and stale eviction
│   ├── origin.rs      origin URL parsing
│   ├── store.rs       validated, lock-protected document updates
│   ├── threads.rs     local thread, anchor, and message types
│   ├── timestamp.rs   RFC 3339 UTC formatting and validation
│   ├── tri.rs         absent, null, and present JSON fields
│   ├── validate/      closed v1 schema and cross-field validation
│   ├── viewed.rs      file viewed state and content hash types
│   └── viewed_ops.rs  disk hashing and dismissal
├── cli.rs             clap surface (optional comparison key, --codex / -cx, config)
├── config/
│   ├── mod.rs         DifConfig, defaults, load, and locked atomic updates
│   ├── location.rs    ConfigEnv, the XDG config root, and a repository's config file
│   └── cli.rs         `dif config` list (with the file path), get, set, and the /dev/tty prompt
├── comparison.rs      ComparisonKey + difit args + CommitPolicy
├── ports.rs           deterministic difit and shell ports
├── viewer_state/      private paths, runtime files, session IDs, and held messages
├── git.rs             repo_root, default comparison resolution, diff_signature
├── git_watcher.rs     background thread publishing the repo's diff signature
├── session.rs         pure LLM command builder (resume/fresh + prompt)
├── pty_pane.rs        PTY-backed pane parsed through vt100 (reused by both panes)
├── difit/
│   ├── imports.rs     difit comment snapshots and reviewer handle
│   ├── editor.rs      add / edit / remove difit comments in place via comments-json + POST /api/comments
│   ├── server.rs      build the difit command, pick a free port, spawn, wait-ready
│   └── poller.rs      background thread: seed sessions, sync PR state, and reconcile local threads
├── bridge/            thread projection, adoption, anchor placement, and live sync driver
├── github/
│   ├── registry.rs    versioned private review record, saved atomically
│   ├── content.rs     PR threads and mixed-thread replies stored privately
│   ├── session.rs     live GitHub state: PR, viewer, pending review, queued requests, pull status, viewed sync; /__wrap/github.json
│   ├── anchor.rs      difit thread position → GitHub path / side / line range (pure)
│   ├── plan.rs        push: difit comments vs the registry → draft / reply / update / delete / resolve actions (pure)
│   ├── pull.rs        pull: the PR's threads vs the registry + difit → difit edits + registry changes; viewed changes (pure)
│   ├── graphql.rs     the GraphQL documents + pure parsing of GitHub's answers
│   ├── client.rs      GithubApi trait + the `gh api graphql` implementation (30s timeout per call)
│   ├── connection.rs  whether GitHub is reachable: browser reports, network-error detection, retry (pure)
│   ├── checkout.rs    branch vs PR head, fast-forward only when safe, stashing around it on Sync (Checkout trait + git)
│   ├── conflicts.rs   a Sync's merge conflicts: who resolves them, the notices, the LLM prompt (pure)
│   ├── sync.rs        the per-snapshot pass: PR lookup, push, review submit
│   ├── sync_pull.rs   fetch, branch step, comments, and viewed reconciliation
│   ├── sync_viewed.rs pending local views, promotion, and pulls
│   └── sync_queue.rs  holding interactions while GitHub is unreachable; sending the viewed queue
├── inject/
│   ├── dispatch.rs    open-comment detection + line/location labels (pure)
│   ├── prompt.rs      minimal per-comment prompt text (pure)
│   ├── dispatcher.rs  stateful baseline-then-dispatch-once driver: eager, hold, or send-all (pure)
│   ├── mode.rs        DispatchControl: bulk vs eager, the send-all request, the held count (atomics)
│   └── reply_watcher.rs  baseline-then-log-once detector for new agent replies (pure)
└── tui/
    ├── mod.rs         launch and run()
    ├── startup/
    │   ├── mod.rs     resolve the launch target (repo, agent, comparison, ports, paths) and assemble App
    │   ├── surface.rs start difit, the comment poller, and the browser shell
    │   └── llm_command.rs  the LLM pane's launch command: resume or fresh, never seeding a review
    ├── app/
    │   ├── mod.rs     App state + focus + main-view switching + palette
    │   ├── review_surface.rs  web shell requests and pane restarts
    │   ├── llm.rs     difit log, session meta, guide-ready transition, code-change warning, comment injection
    │   ├── scroll.rs  markdown scroll + vim motions + open-under-cursor; per-pane scrolling for the wheel
    │   └── select.rs  mouse reports, pane surfaces, and clipboard notices
    ├── draw.rs        two-half layout, main-view tab strip + log/test-plan/guide routing, palette overlay
    ├── draw_palette.rs  the command-palette modal renderer
    ├── start_review/   the "no diff review found, start one?" modal
    │   ├── modal.rs    pure state + wording (Choice, Outcome, StartReviewModal)
    │   ├── control.rs  the `impl App` surface that answers it
    │   ├── keys.rs     its key map (pure key -> intent) + handler
    │   └── draw.rs     its renderer (Prepare, Critique, and Not now)
    ├── modal_layout.rs  shared centred-rect geometry for every modal overlay
    ├── palette.rs     command registry (PALETTE_COMMANDS) + PaletteState
    ├── main_diff_view.rs  the MainDiffView cycle (log view ↔ test plan ↔ diff guide)
    ├── guide.rs       markdown view state: styled markdown (re-read on change) + a cursor overlay (cursor is source of truth; scroll derived to keep it visible)
    ├── vim.rs         pure vim-motion parser (count/gg prefixes) → VimMotion
    ├── open_target.rs  pure path/URL token parsing + classify; opener (nvim new tab/tmux, else `open`)
    ├── markdown/      diff-guide markdown → ratatui Text (mod.rs walk, inline.rs, table.rs)
    ├── change_alert.rs  pure change-author attribution + restart-alert wording
    ├── event_loop.rs  50ms loop: draw, inject, route input (incl. palette + main-view keys)
    ├── terminal.rs    terminal setup and teardown, including on panic
    ├── mouse.rs       mouse targets and controller settings
    └── keymap.rs      key→bytes encoder + prompt injection into the LLM pane
```

No file exceeds 400 lines; modules are single-purpose. The main diff pane shows
one `MainDiffView` at a time: the **log view** (difit's `vt100` screen, or a
waiting status before difit starts), the **test plan view**, or the **diff guide
view** (`guide.rs` markdown rendered by `markdown/`). `dif` starts focused on
this pane (in the log view). The LLM pane starts **idle**: nothing is typed into
it at launch. When no prepared review exists, the start-review modal offers
Prepare, Critique, and Not now. Prepare and Critique send the selected agent
the native `review-prep` or `review-critique` skill with the explicit
comparison (see [integrations.md](integrations.md)).

The browser shell runs a listener and serves requests on its own threads.
`groups_json.rs` derives live guide badges, `threads_meta.rs` serves thread
labels, and `viewed_routes.rs` reads and updates the viewed document. For
frame diff requests, `viewed_projection.rs` attaches full-diff Viewed hashes
before the proxy filters files. `walkthrough.rs` serves the available walkthrough
artifact. The browser's
`comment-save.js` manages optimistic save confirmation. The embedded
`destinations.js` and `destinations-runtime.js` fragments share a closure for
the destination picker, HTTP hooks, and PR comment badges.

## Markdown navigation

The test plan and diff guide views are basic vim pagers with a **visible
cursor**, drawn over the fully **styled** (colored) markdown render. `dif` keeps
the heading colors, bold, code, and tables. The cursor `(row, col)` in `Guide` is the single source
of truth: motions move it, and the scroll is *derived* each frame to keep it on
screen (`Guide::ensure_visible`, minimal movement). The draw layer renders the
styled `Text`, hands `Guide` the plain text of each line (to clamp the cursor /
move by word / resolve the token under it), then paints a real terminal block
cursor at the cursor cell (`f.set_cursor_position`, the same mechanism the PTY
panes use).

`event_loop.rs` routes bare letters to `vim::VimState` (the pure motion grammar:
counts, `gg`, etc.) while a markdown view is active, and `app::App::apply_guide_motion`
maps each `VimMotion` onto a `Guide` cursor move. `o` reads the token under the
cursor (`Guide::target_under_cursor` → `open_target` pure parse + classify) and
opens the result; only the final `open_target::open` (and the browser-open for
`Ctrl+O`) shells out. The motion grammar, word-stepping, scroll-derivation, and
target parsing are all pure and unit-tested.

We render the cursor ourselves (rather than using a text-editor widget like
`tui-textarea`) specifically because such widgets render plain, unstyled text -
keeping the colored markdown render matters more than offloading the small
cursor/scroll overlay.

## Mouse: wheel, click, drag-to-copy

The tagged `ratatui-mouse` dependency handles gestures, text ranges, and
edge-scroll timing. dif registers the drawn panes and tabs as hit areas and
owns the focus, clipboard, and notices. The main pane's target includes its
view so a selection only paints over the content it belongs to.

- **Wheel** scrolls the pane under the pointer (vt100 history for a PTY or
  the cursor for a markdown view). In the agent pane, a mouse request takes
  precedence. An alternate-screen agent without a mouse request receives
  arrow keys in its current cursor mode.
- **Click** focuses a pane or opens a main-view tab.
- **Drag** selects across rows within one pane. Holding the pointer past an
  edge keeps scrolling, and release copies the selection. PTY copies join
  soft wraps and preserve the pane's scroll offset.
- **Double-click** selects a word and **triple-click** selects a logical line.
  The presses can land on adjacent cells, and dragging extends the selection
  by its starting unit.
- **Forward** sends pane-relative mouse bytes only to the agent's existing
  PTY input writer. Shift or Alt selects locally when that modifier reaches
  dif. The log uses the same vt100 selection adapter and stays read-only.
- **Select text** starts keyboard selection at the bottom of the focused
  pane's viewport. The draw pass shows the selection cursor. The controller
  consumes selection keys before the regular keyboard handler can send them
  to the agent. Mouse input stays local while a modal is open.

On Unix, dif asks for presses, button drags, and SGR coordinates. iTerm2
uses a single tracking slot, so startup enables those modes in order.
Cleanup resets all tracking and coordinate modes on the drawing stream, leaves
the alternate screen, shows the cursor, and restores raw mode. The same
cleanup runs after an input or draw error and before a panic is reported.

The clipboard is written with `pbcopy`. Over SSH (`SSH_CONNECTION` /
`SSH_TTY`), `dif` also emits an OSC 52 escape so the user's own terminal sets
its clipboard. Inside tmux it sends the escape both plain (accepted with
`set-clipboard on`) and wrapped in a DCS passthrough (forwarded with
`allow-passthrough on`); with neither option set, tmux drops it. The base64 for
OSC 52 is a few lines in `clipboard.rs` rather than a new dependency.

## Threads

- **Main thread** - the TUI event loop (draw + input at ~50ms).
- **Per-pane reader/writer/waiter threads** - each `PtyPane` spawns three (PTY
  master → vt100 parser, mpsc channel → PTY master, child wait → exit status).
  Two panes (difit, LLM) → six. A "Refresh diff" respawns the difit pane: its
  old threads wind down and the new reader gets a fresh parser with the
  previous main screen and scrollback.
- **Poller thread.** Seeds each new difit comment session from shared threads
  and private PR content. Subsequent polls sync GitHub and reconcile changes
  between the browser and `threads.json`. HTTP and Git calls stay off the
  TUI thread and outside the protocol lock.
- **Git-watcher thread** - recomputes the repo's diff signature once a second
  (`git rev-parse HEAD` + `status` + `diff HEAD`, hashed) and publishes it under
  a lock, so the UI loop can notice stale-diff state without spawning git itself.

## Data flow

```text
Other viewers and review skills <--> threads.lock + threads.json
                                             |
                                         Live bridge <--> difit and browser
                                             |
                                      Private GitHub record <--> GitHub
```

The poller seeds a new difit session before it interprets browser edits. It retries failed seeds, keeps early browser edits, and restores missing projected replies inside existing threads.
During ordinary polls it syncs the linked PR, refreshes its private record,
and runs the three-way reconciliation. External changes appear in the
browser through difit's normal event stream. The shell reads guide and
Markdown files from the same review directory.

## Difit-pane activity log

The left difit pane is more than the server's own console: `dif` writes its own
status lines into it via `PtyPane::write_to_screen` (the same primitive restart
uses), so the pane reads as a running activity log. Each UI tick,
`App::update_difit_log`:

- asks the `ReplyWatcher` for agent replies new since the last snapshot and
  writes a cyan `💬 Added response to comment on <file>:Lx` line per reply
  (baseline-seeded at launch, logged once each), and
- re-reads the diff guide file (`Guide::refresh`, a content diff) so the diff
  guide view reflects the skill's latest write without a restart, and
- compares the `GitWatcher`'s latest diff signature against the signature difit
  is currently showing (`served_sig`). When they diverge and the new signature
  holds steady for `CODE_CHANGE_SETTLE` (3s), it writes one orange restart
  warning. `dif` never auto-restarts (that would drop comments you're mid-typing
  in the browser). Two refinements over a single latch:
  - **Re-arm per change.** `warned_sig` records the signature last warned about;
    a *new* distinct settled signature warns again, so a manual edit after a
    prior warning still alerts. `served_sig` re-baselines and `warned_sig` clears
    on restart.
  - **Best-effort attribution.** `change_alert::change_author` (pure, unit-tested)
    decides agent-vs-manual from how recently `dif` last injected a prompt
    (`last_inject_at`, set on comment injection and `Ctrl+G`): a change within
    `LLM_ATTRIBUTION_WINDOW` (120s) of an injection is credited to the agent
    ("Claude made code changes…"), otherwise it reads as a manual edit ("New
    manual changes detected…").

## Command palette, Refresh diff & Resync with GitHub

`Ctrl+P` opens an in-memory command palette (`palette.rs`); the event loop
captures its keys while open and `App::execute_palette_action` dispatches the
chosen `PaletteAction` (`RestartDifit`, `RegenerateGuide`, `OpenInBrowser`,
`NewLlmSession`, or `ResyncGithub`). `Ctrl+R` / `Ctrl+G` / `Ctrl+O` / `Ctrl+N`
/ `Ctrl+S` run those directly; each is also the palette row's dimmed `[^R]` /
`[^G]` / `[^O]` / `[^N]` / `[^S]` shortcut hint, via `palette::shortcut_for` (the source of truth
for the hint, per the shortcut-label rule in `AGENTS.md`). "Regenerate diff
guide" types a minimal request into the LLM pane; the skill writes the guide
file and the diff guide view picks it up on its next refresh. "New LLM
session" is an interrupt: it kills the running LLM child and respawns the
pane on a fresh session (via `startup::fresh_llm_command`) that auto-submits the
review-orientation prompt. That is the one place a prompt is submitted on a
session's startup: the pane's *own* first launch deliberately submits nothing
(see [integrations.md](integrations.md)). This is chosen over
typing `/new` so it takes effect immediately even when the LLM is mid-thought. The
palette is a
pure registry + filter/selection state, so it is unit-tested without a terminal.

"Resync with GitHub" calls `Session::request_reviewer_pull`, the same request
the browser's **Sync** button makes, and writes a status line into the log
view. The pull itself runs on the poller thread like every GitHub call.

The "Refresh diff" action relaunches the difit server **in place**. `PtyPane`
gained two capabilities for this:

- `kill_child()` - signal the current child without tearing down the pane.
  Because the difit command is launched with `exec difit …`, the pane's tracked
  PID is difit itself, so the signal frees the port instead of orphaning a
  server behind the wrapper shell.
- `respawn_shell_command_with_env()` - start a new PTY and parser. Once the
  new handles are ready, move the screen under the old parser's write lock,
  leave the alternate screen if active, and reset input modes to their
  defaults before starting the new reader. The main screen and its
  scrollback survive. Late bytes from the old PTY stay in its own parser.
  Both agent restart paths also forget the controller's agent target so a
  held button cannot send a release to the new process.

`App::restart_difit` orchestrates: write a `[dif]` status line into the pane,
kill difit, `server::wait_until_port_free` (so the relaunch rebinds the same
port rather than letting difit auto-reassign), then respawn with the same
comparison and port. The comment bridge reseeds the new server. The poller and LLM pane are
untouched; the poller reconnects on its own. It then bumps the web shell's
restart counter instead of opening the browser: the open tab sees it in
`meta.json` and reloads itself, so a refresh never adds a tab.

## Dependencies

Matches the sibling crates (ratatui, tui-term, vt100, portable-pty, crossterm,
anyhow, clap, serde/serde_json, chrono, uuid) plus these additions:

- `regex` provides Unicode decimal digit matching for review protocol origin ports.
- `rustix` provides safe directory-relative filesystem calls and exclusive
  rename on Linux and macOS. The macOS-only `libc` dependency supplies the
  `O_SEARCH` flag so directory traversal also works with search-only parents.
- `ureq` - a small blocking HTTP client for the poller's GET and the readiness
  probe. Blocking fits the dedicated poller thread; no async runtime is pulled
  in.
- `pulldown-cmark` (default features off) - the canonical Rust CommonMark/GFM
  parser (used by rustdoc + mdBook). The diff guide view needs to render real
  markdown - crucially **tables** - and the sibling `tasks` crate's hand-rolled
  renderer does not do tables. We drive pulldown-cmark's event stream and render
  to ratatui ourselves (`tui/markdown/`) so the guide renders as widgets, not
  plaintext (crucially **tables**), and integrates with our pane layout. The
  diff guide view draws this styled output directly and overlays its own cursor
  (see "Diff guide navigation" above), so no text-editor widget is needed.

`vt100` is held at 0.16: `tui-term` implements its `Screen` trait for one
`vt100` line, and 0.16 is the newest one it supports. Move to 0.18 once
`tui-term` does.

`#![forbid(unsafe_code)]`.

The `sha2` crate provides the RustCrypto SHA-256 implementation used for
protocol content hashes. Hashing reads the worktree before taking
`viewed.lock`. The locked update dismisses only entries still marked viewed
at the previously recorded hash.

## Secure review state writes

The filesystem helper stages each new directory beside its destination,
sets its permissions, and uses the OS's exclusive rename to publish it.
Readers of the review path first see the directory at mode `0700`, even
under a restrictive umask or beneath a setgid parent or Linux default ACL.
Linux uses `/proc/self/fd` to set permissions on the opened inode, including
a staged directory whose inherited mode blocks ordinary opens. On macOS,
`/bin/chmod -N /dev/fd/0` removes inherited extended ACLs from the opened
review directory before rename and from each opened file before writing
its payload. An M1 lockfile becomes visible at exclusive create and can
briefly carry inherited grants on an empty file. Atomic replacement
publishes after permission setup, writing, and sync succeed. An
interruption before rename can leave an empty staging directory beside
the destination. A later invocation uses a fresh staging name and can
retry immediately.

New state parents above the protocol root keep their default permissions
with owner read, write, and search added. Existing ancestors keep their
permissions, including when access is denied. XDG parent paths follow normal
filesystem resolution. The protocol root and review suffix are walked
relative to open directories with symlinks rejected, and the final review
directory is tightened to `0700`.

### Exclusive write failures

A failed lockfile write returns the error without a release guard. It can
leave an empty or partial lockfile for M1's existing stale recovery, just as
the Python writer does. The descriptor remains tied to the acquired inode,
so any in-flight permission changes or writes affect that inode. A bounded retry handles temporary descriptor lookup failures
under concurrent startup. There is no
pathname removal on this failure path, even if another writer has already
acquired the same name. Only atomic writes clean up after a failed write or
rename. Those writes use exclusively created UUID temporary names that
other writers never reclaim.

M1 stale eviction and successful release operate separately from failed
creation. Portable pathname unlink cannot atomically check the identity
or mtime of the entry it removes. Implementing M1 as written preserves
interoperability and assumes a holder finishes and releases before it can
be mistaken for stale. The guard retains the original file descriptor and
compares its identity with the directory entry before release. Stale eviction
rechecks both identity and modification time immediately before unlink. An absolute guarantee
would require coordinated changes across M1 writers, such as holding an
OS lock on a stable inode or recovering abandoned entries only while all
writers are stopped. The latter gives up automatic eviction.
