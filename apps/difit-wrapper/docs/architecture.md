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
│   └── viewed.rs      file viewed state and content hash types
├── cli.rs             clap surface (optional comparison key, --codex / -cx, config)
├── config.rs          repo-local .difit/dif.config.json + `dif config`
├── comparison.rs      ComparisonKey + difit args + scope slug + CommitPolicy
├── slug.rs            slugify, branch_slug, deterministic port_for
├── viewer_state/      private paths, runtime files, session IDs, and held messages
├── git.rs             repo_root, default comparison resolution, diff_signature
├── git_watcher.rs     background thread publishing the repo's diff signature
├── paths.rs           .difit transcript + session-id + guide + summary + test-plan + reviewed-state + github-sync paths
├── session.rs         pure LLM command builder (resume/fresh + prompt)
├── pty_pane.rs        PTY-backed pane parsed through vt100 (reused by both panes)
├── difit/
│   ├── imports.rs     server↔import comment shapes + conversion
│   ├── transcript.rs  atomic read/write/create of the .difit transcript
│   ├── importer.rs    entries an out-of-band transcript write adds → POST to difit (pure + POST)
│   ├── editor.rs      add / edit / remove difit comments in place via comments-json + POST /api/comments
│   ├── server.rs      build the difit command, pick a free port, spawn, wait-ready
│   └── poller.rs      background thread: poll comments-json → import inbound, GitHub sync, publish + mirror
├── bridge/            thread projection, adoption, anchor placement, and locked three-way reconciliation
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
│   ├── sync_pull.rs   the pull half: fetch, branch step, comments, viewed events
│   └── sync_queue.rs  holding interactions while GitHub is unreachable; sending the viewed queue
├── inject/
│   ├── dispatch.rs    open-comment detection + line/location labels (pure)
│   ├── prompt.rs      minimal per-comment prompt text (pure)
│   ├── dispatcher.rs  stateful baseline-then-dispatch-once driver: eager, hold, or send-all (pure)
│   ├── mode.rs        DispatchControl: bulk vs eager, the send-all request, the held count (atomics)
│   └── reply_watcher.rs  baseline-then-log-once detector for new agent replies (pure)
└── tui/
    ├── mod.rs         terminal setup/teardown, run()
    ├── startup/
    │   ├── mod.rs     resolve the launch target (repo, agent, comparison, ports, paths) and assemble App
    │   ├── surface.rs create the transcript, start difit + poller + browser shell
    │   └── llm_command.rs  the LLM pane's launch command: resume or fresh, never seeding a review
    ├── app/
    │   ├── mod.rs     App state + focus + main-view switching + palette
    │   ├── review_surface.rs  web-shell requests, comparison retarget, relaunch, new LLM session, difit restart
    │   ├── llm.rs     difit log, session meta, guide-ready transition, code-change warning, comment injection
    │   ├── scroll.rs  markdown scroll + vim motions + open-under-cursor; per-pane scrolling for the wheel
    │   └── select.rs  drag-to-copy: map mouse cells onto a pane, extend, copy on release
    ├── control.rs     local POST /comparison endpoint for retargeting the comparison while the review is still being prepared
    ├── draw.rs        two-half layout, main-view tab strip + log/test-plan/guide routing, palette overlay
    ├── draw_palette.rs  the command-palette modal renderer
    ├── start_review/   the "no diff review found, start one?" modal
    │   ├── modal.rs    pure state + wording (Choice, Outcome, StartReviewModal)
    │   ├── control.rs  the `impl App` surface that answers it
    │   ├── keys.rs     its key map (pure key -> intent) + handler
    │   └── draw.rs     its renderer (Yes / No buttons)
    ├── modal_layout.rs  shared centred-rect geometry for every modal overlay
    ├── palette.rs     command registry (PALETTE_COMMANDS) + PaletteState
    ├── main_diff_view.rs  the MainDiffView cycle (log view ↔ test plan ↔ diff guide)
    ├── guide.rs       markdown view state: styled markdown (re-read on change) + a cursor overlay (cursor is source of truth; scroll derived to keep it visible)
    ├── vim.rs         pure vim-motion parser (count/gg prefixes) → VimMotion
    ├── open_target.rs  pure path/URL token parsing + classify; opener (nvim new tab/tmux, else `open`)
    ├── markdown/      diff-guide markdown → ratatui Text (mod.rs walk, inline.rs, table.rs)
    ├── change_alert.rs  pure change-author attribution + restart-alert wording
    ├── session_meta.rs  the live-session metadata file
    ├── event_loop.rs  50ms loop: draw, inject, route input (incl. palette + main-view keys)
    ├── mouse.rs       mouse routing: wheel scrolls the pane under the pointer, click focuses, drag selects; the mouse modes dif enables
    ├── multi_click.rs  double/triple-click counting and the word / line under the pointer (pure)
    ├── selection.rs   the selection model in content coordinates, its highlight, and text extraction from vt100 / rendered markdown (pure)
    └── keymap.rs      key→bytes encoder + prompt injection into the LLM pane
```

No file exceeds 400 lines; modules are single-purpose. The main diff pane shows
one `MainDiffView` at a time: the **log view** (difit's `vt100` screen, or a
waiting status before difit starts), the **test plan view**, or the **diff guide
view** (`guide.rs` markdown rendered by `markdown/`). `dif` starts focused on
this pane (in the log view). The LLM pane starts **idle**: nothing is typed into
it at launch. When no prepared review exists, the start-review modal asks whether
to generate one, and only an explicit Yes injects `/diff-review [comparison]`
(see [integrations.md](integrations.md)).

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
`tui-textarea`) specifically because such widgets render plain, unstyled text —
keeping the colored markdown render matters more than offloading the small
cursor/scroll overlay.

## Mouse: wheel, click, drag-to-copy

`dif` runs on the alternate screen, which has no terminal scrollback, so the
terminal cannot scroll or select inside the panes by itself. `dif` turns on
mouse reporting for button presses (DECSET 1000), drags while a button is held
(1002), and SGR coordinates (1006), and does the rest itself (`tui/mouse.rs`):

- **Wheel** scrolls the pane under the pointer (vt100 scrollback for a PTY
  pane, the cursor for a markdown view), whichever pane has focus.
- **Click** focuses the pane under the pointer.
- **Drag** selects text, tmux-style, and **release** copies it
  (`clipboard.rs`). The selection lives in *content* coordinates (a PTY line is
  its viewport row minus the vt100 scrollback offset), so it stays on the same
  text while the pane scrolls. Copying reads the cells back out of the vt100
  screen, stepping the scrollback so a selection taller than the pane copies in
  full, and joining soft-wrapped rows without a newline. Markdown views copy
  from the plain text of their rendered lines.
- **Double-click** selects the word under the pointer and **triple-click** its
  line (`tui/multi_click.rs` counts presses on one cell within 500ms). A line
  is bounded by its pane, never the terminal: a PTY row is already the pane's
  width (plus soft-wrapped rows in view), and a markdown line is clipped to the
  visible columns.

Bare pointer motion (1003) stays off: hover never floods the loop, and iTerm2
keeps its ⌘-hover link underline and ⌘-click. iTerm2 keeps 1000/1002/1003 in
one slot, and resetting any of them turns reporting off entirely, so `dif`
only ever sets modes and never resets one until teardown. (Before this, `dif`
reset 1002/1003 after crossterm's `EnableMouseCapture`, which silently turned
off the wheel too.)

The clipboard is written with `pbcopy`. Over SSH (`SSH_CONNECTION` /
`SSH_TTY`), `dif` also emits an OSC 52 escape so the user's own terminal sets
its clipboard. Inside tmux it sends the escape both plain (accepted with
`set-clipboard on`) and wrapped in a DCS passthrough (forwarded with
`allow-passthrough on`); with neither option set, tmux drops it. The base64 for
OSC 52 is a few lines in `clipboard.rs` rather than a new dependency.

## Threads

- **Main thread** — the TUI event loop (draw + input at ~50ms).
- **Per-pane reader/writer/waiter threads** — each `PtyPane` spawns three (PTY
  master → vt100 parser, mpsc channel → PTY master, child wait → exit status).
  Two panes (difit, LLM) → six. A "Refresh diff" respawns the difit pane: its
  old three threads wind down on EOF and three fresh ones start against the same
  parser.
- **Poller thread** — polls difit's `/api/comments-json` once a second,
  publishes the latest snapshot under a lock, and mirrors it to the transcript.
  It also runs the *inbound* half of that contract: when the transcript on disk
  is not the text the poller last wrote, the entries difit has never held are
  POSTed to `/api/comment-imports` and the mirror is skipped for that tick. It
  starts with difit at launch, and is momentarily absent only while a comparison
  retarget swaps difit out.
  The same thread runs the GitHub sync pass (`github::sync`) over every
  snapshot, so `gh` and `git` calls (pushing PR comments, submitting the review,
  the minute-by-minute pull, fast-forwarding) never block the TUI.
- **Git-watcher thread** — recomputes the repo's diff signature once a second
  (`git rev-parse HEAD` + `status` + `diff HEAD`, hashed) and publishes it under
  a lock, so the UI loop can notice stale-diff state without spawning git itself.

## Data flow

```
reviewer types a comment in the browser
        │
        ▼
difit server (PtyPane, left)  ──poll /api/comments-json──►  Poller thread
        ▲                                                      │
        │                                          publishes Snapshot + writes
        │                                          .difit/<…>.json transcript
        │                                                      │
   POST /api/comment-imports                                   ▼
   (agent reply, live)                            event loop: Dispatcher
        ▲                                          (baseline, then once-each)
        │                                                      │
        └──────────── LLM pane (PtyPane, right) ◄── typed prompt
```

When no prepared review exists yet, that loop is already running — difit needs
only git — and a second flow runs *alongside* it while the LLM catches up:

```
transcript created as []  →  difit + browser shell + poller start, browser opens
        │
        ▼
LLM pane starts idle  →  "No diff review found — start one?" modal
        │                         │
        │                         └── No → nothing runs; the diff stays open
        ▼
Yes → /diff-review [comparison] injected into the LLM pane
        │
        ▼
diff-review skill may POST selected comparison to control.rs
   (honored only while no guide exists and difit holds no comment)
        │
        ▼
diff-review skill writes .difit transcript + guide.md + guide.json + summary.md + test-plan.md
        │
        ├─ transcript ─► Poller sees a write it did not make ─► POST /api/comment-imports
        │                                                        ─► SSE ─► open browser
        │
        └─ guide.json / summary.md / test-plan.md ─► web shell's 3s poll ─► sidebar
        │
        ▼
App::update_difit_log sees review_files_ready() → logs "Diff guide ready",
the comparison is settled (control endpoint stops accepting updates)
```

The reviewer never has to ask the agent to "address the comments": the poller
sees each new reviewer comment and the loop types it into the LLM, either at once
(eager) or when the reviewer presses **Send all** in the browser (bulk, the
default). A comment the reviewer sent to the GitHub PR instead takes a separate
path and never reaches the LLM:

```
comment box toggle = PR  →  inject.js tags the save (X-Dif-Destination: github)
        │
        ▼
web shell (review_routes.rs): new message ids vs difit's comments-json
        │  marks them pending in .difit/<…>-github.json, then proxies the save
        ▼
difit holds the comment (and the transcript mirrors it, as for any comment)
        │
        ├─► Dispatcher skips every id in the registry
        │
        └─► Poller thread: github::sync plans against the registry
              drafts / replies / edits / deletes / resolves  →  pending review
              Review (N) → submit  →  published on the PR

Browser online / offline  →  POST /__wrap/github/connection
        offline, or a gh call that cannot reach GitHub  →  no calls; everything queued
        back online (or the 20s retry)  →  queue sent, then a pull

Poller thread, every 60s or on Sync: github::sync_pull
        PR threads + viewed files  →  difit (editor.rs) + registry
        PR head ahead + clean branch  →  fast-forward  →  shell reloads difit
        reviewer's Sync + dirty branch  →  stash, fast-forward, restore  →  page reloads
        restore conflicts  →  browser modal  →  reviewer, or the LLM pane via the TUI
        viewed changes  →  /__wrap/github.json events  →  inject/viewed.js
```

For a local comment, the agent posts its reply back to the live server, which
pushes it to the browser over SSE, with no restart. See
[integrations.md](integrations.md), which also covers the GitHub sync contract.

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

- `kill_child()` — signal the current child without tearing down the pane.
  Because the difit command is launched with `exec difit …`, the pane's tracked
  PID is difit itself, so the signal frees the port instead of orphaning a
  server behind the wrapper shell.
- `respawn_shell_command_with_env()` — spawn a fresh child into a new PTY while
  **reusing the existing `vt100` parser**, so the pane's screen + scrollback (the
  log) carry over. A respawn replaces the per-child handles (writer/killer/exit
  + master) but keeps the shared parser, leaving the log continuous.

`App::restart_difit` orchestrates: write a `[dif]` status line into the pane,
kill difit, `server::wait_until_port_free` (so the relaunch rebinds the same
port rather than letting difit auto-reassign), then respawn with the same
comparison/port and a freshly re-read transcript. The poller and LLM pane are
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
- `ureq` — a small blocking HTTP client for the poller's GET and the readiness
  probe. Blocking fits the dedicated poller thread; no async runtime is pulled
  in.
- `pulldown-cmark` (default features off) — the canonical Rust CommonMark/GFM
  parser (used by rustdoc + mdBook). The diff guide view needs to render real
  markdown — crucially **tables** — and the sibling `tasks` crate's hand-rolled
  renderer does not do tables. We drive pulldown-cmark's event stream and render
  to ratatui ourselves (`tui/markdown/`) so the guide renders as widgets, not
  plaintext (crucially **tables**), and integrates with our pane layout. The
  diff guide view draws this styled output directly and overlays its own cursor
  (see "Diff guide navigation" above), so no text-editor widget is needed.

`vt100` is held at 0.16: `tui-term` implements its `Screen` trait for one
`vt100` line, and 0.16 is the newest one it supports. Move to 0.18 once
`tui-term` does.

`#![forbid(unsafe_code)]`.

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
so any in-flight permission changes or writes affect that inode. There is no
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
