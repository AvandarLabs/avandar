# dif web shell - design + implementation notes

Reference for the browser shell in `src/web/`.

## Browser review surface

The shell uses one origin and one difit process. The sidebar shows guide
groups, summary, and test plan, and the browser frame renders the full or
filtered diff. Reviewers can use the terminal to prepare or critique the
comparison and answer local threads.

The proxy injects the wrapper script into difit's document and filters
`/api/diff` by file path. Canonical viewed state is projected into difit's
browser storage through its per-file diff hash. Full and filtered views
share the same comparison identity. Viewed projection refreshes when either
the canonical Viewed revision or the served diff for that query changes.
Each frame gets hashes for the full diff in its own response before the proxy
filters the files. Viewed polls use those hashes and do not request another diff.

Buffered difit requests have a 30-second deadline. A diff restart stops the
old difit process before waiting for in-flight requests to release the
comment save gate. Comment synchronization and placement refreshes use the
last confirmed browser comparison, including after a diff request times out.
A placement refresh also preserves the browser's whitespace option. When a
browser diff request omits comparison refs, the shell reuses the browser's
last requested refs so moving branches continue to refresh. The comment
save gate is released before the shell writes its response to the browser.

## Architecture: reverse proxy + inject, one origin

```
                    browser (one origin :PUBLIC)
                              │
        ┌─────────────────────┴──────────────────────┐
        │            dif web-shell server              │   (new; in the Rust binary)
        │                                              │
        │  GET /                → shell page           │
        │  GET /__wrap/*        → shell assets,        │
        │                          inject.js,          │
        │                          groups.json,        │
        │                          summary/test plan   │
        │  GET /__wrap/difit?group=N → difit HTML,     │
        │                          proxied + <script>  │
        │                          injected            │
        │  GET /api/diff        → proxied, FILTERED    │
        │                          by group (Referer)  │
        │  * (assets, other API,→ proxied verbatim     │
        │     SSE/watch)           to difit            │
        └─────────────────────┬────────────────────────┘
                              │ localhost
                       difit server (:INTERNAL)   ← spawned by dif, as today
```

- `dif` spawns difit on an **internal** localhost port (unchanged from today).
- `dif` runs a **web-shell HTTP server** on the **public** port - this is the
  origin the browser uses. It reverse-proxies everything difit needs, and adds
  the shell + the group filter.
- **One origin** is the whole trick. Because the browser only ever talks to the
  public port, difit's `localStorage` (viewed state) is shared across the full
  view and every group view, and the browser's `storage` event lets views
  react to each other live.

### Group filtering = data-filter at the proxy

- The group → files map comes from the canonical `guide.json` (a new
  structured companion to the guide; see [Companion skill
  change](#companion-skill-change)), served to the shell as
  `/__wrap/groups.json`.
- Each **group iframe** loads `GET /__wrap/difit?group=N`. The proxy serves
  difit's real HTML (with our `<script>` injected). difit's frontend then
  fetches `/api/diff` (root-absolute).
- The proxy infers the group for that `/api/diff` request from the **`Referer`
  header** (the iframe document URL carries `?group=N`; same-origin subresource
  requests send the full referrer path+query under the default referrer
  policy). It then returns difit's diff JSON with `files[]` **filtered** to that
  group's set - and **every other field left identical**.
- **Full** tab loads `GET /__wrap/difit` (no group) → proxy returns the diff
  unfiltered.
- Comments (`/api/comments*`) are **never filtered** - they're server-mediated
  and shared, so a comment made in a group view is present everywhere.

Referer-based inference keeps the filter **injection-light**: no need to
monkeypatch `fetch`. If a future difit sets a stricter `referrerPolicy` that
strips the query, the fallback is inject.js monkeypatching `fetch`/`EventSource`
to stamp an `X-Dif-Group` header; the proxy prefers the header when present,
else falls back to Referer.

### The injected script (`/__wrap/inject.js`)

Injected by the proxy into difit's HTML (insert before `</body>`). Minimal by
design; the filter does not depend on it. It handles polish + resilience:

1. **Live viewed-sync across tabs.** Listen for `storage` events on the viewed
   key; when another view marks a file viewed, nudge this difit instance to
   re-reflect it (re-read the index / re-render the badges). Without this,
   already-open iframes only pick up changes on reload - data is still
   consistent, just not live.
2. **Header fallback** for group tagging (see above), only if Referer proves
   unreliable.
3. **Key-normalization fallback.** If a future difit derives `diffIdentity`
   from something file-list-dependent, force a stable identity here so the
   shared key holds. (Not needed for v5.0.2.)
4. **Scroll-to-file.** On a `scroll-to-file` message from the shell, scroll
   difit to the file's `[data-file-path]` element. The shell fires this right
   after `difit-ready`, which is posted the moment `inject.js` runs - *before*
   difit's React has rendered the file rows - so the handler **retries** (~75ms
   ×40) until the row exists, then scrolls. Without the retry, clicking a file in
   the sidebar took two clicks (first re-filtered, second scrolled).

## The shell UI - guide is a persistent, collapsible sidebar

See the design mockup (published separately) for the visual. Principles:

- **The diff guide is a left sidebar and the primary navigation**.
  It stays visible while you review a partial diff, so you can read a group's
  explanations *and* switch between partial diffs without leaving the view.
  - The sidebar has two local tabs: **Diff guide** (default) and **Test plan**.
    The test plan is a separate artifact, not content embedded in the guide.
  - The Diff guide panel shows the `-summary.md` summary under the title before
    the **Full diff** item, then each **group** (number, ticket, name, kind dot,
    reviewed fraction) with its one-line orientation and its file rows (viewed
    check, tag, thread count). The **group heading is a single line**: the
    number/ticket flow inline before the name (not stacked on their own row) to
    spend less vertical space per group.
  - Clicking a **group heading** toggles that group open or closed with an
    animated accordion (`.grp-body` animates `grid-template-rows` `1fr`↔`0fr`
    over an inner `overflow:hidden` wrapper, so it eases to the content's real
    height with no fixed `max-height` to clip a tall group). When closed, only
    the heading row remains visible: no orientation summary and no file rows.
  - Each expanded group's file list keeps its **own scroll**, capped at `45vh`
    (`.files { max-height: 45vh; overflow-y: auto }`), so the heading and
    orientation stay put while a long list scrolls independently. The
    grid-template-rows collapse above sizes `.grp-body` to the content's real
    height, so the parent no longer clips the inner list's final rows the way
    the old `calc(45vh + 40px)` cap did (that clip was what hid a group's last
    file). `.side-scroll` also carries extra bottom padding so the sidebar's own
    last row clears the viewport edge.
  - The collapsed rail, palette, and file rows show filtered difit views in the
    main area.
    Clicking a **file** switches to its group *and* scrolls the main view to
    that file (with a brief highlight).
  - The sidebar **collapses to a slim rail** (via the top-bar toggle, the
    sidebar chevron, or the platform toggle shortcut). The rail keeps `Full` + a numbered button per
    group so you can still switch views one-handed while maximizing diff width,
    then expand again.
  - **The collapse animates as a single width transition.** Both the full
    sidebar and the rail are always laid out (the rail is `display:flex` with
    `width:0` when expanded, not toggled on with `display`); collapsing runs
    `width` from `--side-w`→`0` on the sidebar and `0`→`40px` on the rail over
    the same `.2s` ease. Because both are always present and their inner content
    has a fixed width (`--side-w`, so it never reflows mid-animation), the left
    region shrinks monotonically with no flash of the rail popping to full width
    before the sidebar collapses.
- The **main area hosts the difit iframes**, one per view (Full + each group),
  **lazy-mounted** on first open and then kept alive so switching is instant and
  each view keeps its own scroll position - the "simultaneous partial difits"
  goal. Only the active iframe is shown; the sidebar is the switcher.
- Design language: **soft, minimalist, crisp**. No gradients. No purple bias.
  No "AI slop" ornament. Cool-biased neutrals (deliberately not cream), one
  restrained teal-slate accent used only for active/interactive state,
  green = reviewed / amber = changed-since-review as separate semantics, system
  sans + mono (paths, counts, tabular-nums), hairline separators.
- **Light theme lifts difit off the shell** (Linear-style): difit sits **flush**
  (no gutter/margin) but with **rounded corners** (`--canvas-radius`, applied to
  both `#difit` and `.iframe-wrap`), and its container (`.iframe-wrap`) carries a
  **left-leaning box-shadow** (`--canvas-shadow`) plus a `z-index` so the shadow
  is painted **on top of the sidebar** to its left, reading as the canvas lifted
  just above the chrome. The shadow, not any margin, is what sells the lift; the
  negative-x offset is what makes it fall on the sidebar rather than into a
  symmetric halo. The rounded corners reveal the shell's own `--bg` behind them,
  so difit reads as a rounded card. **Dark theme keeps difit edge-to-edge**
  (`--canvas-radius: 0`, `--canvas-shadow: none`), because the lift reads as
  clutter on a dark surface where the shadow barely shows.

Lighter alternative (open question): a **single** difit iframe that re-filters
on view switch instead of one per group - one difit boot, re-renders on change.
Cheaper on memory, but loses instant switching and per-view scroll position, and
is less "simultaneous." Current plan honors the multiple-iframe model with lazy
mount.

## Header chrome, command palette & hotkeys

The shell's own chrome is deliberately **compact** - difit is where reviewing
happens, so it spends as little vertical budget on itself as it can, leaving
maximum height for the diff. There is a **single** 34px top bar and **no
per-view sub-header**. The bar is a **three-section grid** (`1fr auto 1fr`):

- **left** (`.tb-left`): the sidebar toggle + the branch identity (`#brandTitle`,
  the worktree pill, the "Show new changes" button),
- **center** (`#viewInfo`, `justify-self: center`): the current view's name +
  file-count chip - truly centered in the bar regardless of the side widths,
- **right** (`.tb-right`): the reviewed count + progress bar (`#viewProg`), then
  the palette button and Theme.

`renderHead` fills `#viewInfo` and `#viewProg`. Folding what used to be a
separate sub-header row into the top bar reclaims ~30px of height for the diff.
All spacing is tuned toward difit's own density rather than a roomier app shell.

### Header identity - branch title + worktree pill

- The top-bar title is the **branch under review** (e.g. `feat/web-shell`), not a
  static product name.
- When the checkout's directory name differs from the branch (typically a linked
  git **worktree**), a small pill next to the title shows that **worktree name**
  (e.g. `web-shell`), with a `worktree` tooltip. Reviewing a branch in a checkout
  whose folder is named after the branch shows **no** pill.
- Both values are served by a new endpoint, **`GET /__wrap/meta.json`** →
  `{"branch": "...", "worktree": "...", "showWorktree": bool}`. The values are
  captured once at startup (`WebShell::start(..., branch, worktree)`); the
  pure decision lives in `src/web/meta.rs` (`worktree_name`, `show_worktree`,
  `meta_json`) and `shell.js` renders it. `showWorktree` is
  `worktree != branch && !worktree.is_empty()`.
- **Matching rule.** `worktree_name(repo_root, branch)` returns the **branch
  verbatim** when the checkout directory path *ends with* the branch's path
  segments - the common worktree layout `…/<repo>/<branch>` where the branch may
  contain slashes (`…/avandar/feat/web-shell` on `feat/web-shell`). That makes
  `worktree == branch`, so the pill is hidden. Only when the directory does not
  correspond to the branch (e.g. a main checkout named `avandar` on `develop`)
  does it fall back to the directory basename, which the pill then shows. This is
  why reviewing `feat/web-shell` inside its own worktree shows **no** pill.

### Command palette (spotlight)

A Mantine-Spotlight-style command palette, built dependency-free in vanilla
JS/CSS (no React - the shell has no build step). Opened by the top-bar
**"Jump to…"** button or the palette hotkey. It flattens the guide into actions:

- **Full diff** (a view action),
- **Diff guide** and **Test plan** sidebar tabs,
- one action per **group** (`Group NN - name`),
- one action per **file** (searchable by path; runs its group's view), and
- **UI actions**: "Collapse / Expand diff guide" (label follows the current
  sidebar state; platform shortcut shown in the row) and, when applicable,
  "Show new changes".

Filtering: a **bare number** (`2`) narrows straight to that group's command (per
the reviewer's request); otherwise every space-separated token must appear in an
action's label/sub/keywords. `↑`/`↓` move, `↵` runs, `esc` closes. Actions that
also have a direct hotkey advertise it as a dimmed `kbd` hint (mirroring the TUI
palette rule).

The modal **grows to fit its widest row** (`width: max-content`) so full file
paths aren't truncated, floored at a readable min-width and capped at the
viewport, so it never introduces horizontal scroll.

### Live diff sync (counts stay honest)

The diff can change *while you review* (Claude edits code, files appear). difit
re-runs the diff on each view boot and shows the new count, so the shell must not
trust the static guide for totals. The shell treats **difit's real
`/api/diff` (unfiltered) as the source of truth**:

- `shell.js` fetches `/api/diff` on boot, after every difit-ready (each view
  switch), and on a gentle 5s poll. The parent document's fetch carries no
  `?group=`/`?view=` referer, so the proxy returns the **full** diff.
- The **Full diff** count, the header "all N files", and the progress fraction
  all come from that authoritative list, not the guide union - so a 25→31 change
  reflects immediately without a shell reload or flicker (React-free equivalent
  of a re-query: fetch + reconcile + re-render).
- The guide (`groups.json`) still drives grouping, tags, threads, and per-file
  status; difit drives the counts and the file set.

Review progress uses the current file list and the canonical viewed
document. It excludes generated guide groups. Browser toggles are written
to the document, and external changes project back into difit's storage.

### New files not in guide

Files present in difit's real diff but in **no** guide group are surfaced as a
red **"New files not in guide - N files"** bar directly under **Full diff** in
the sidebar (and as a palette action). Clicking it opens a filtered view of just
those files.

- The view loads `…/__wrap/difit?view=new`; its `/api/diff` is narrowed by
  `filter::filter_ungrouped` to the complement of the guide's file set
  (`Groups::all_files`). Route: `Route::ApiDiff { filter: DiffFilter::Ungrouped }`
  (from the `Referer`, same mechanism as group filtering).
- The bar disappears once the guide covers everything again (e.g. after a
  regenerate); the view falls back to Full when empty.

### Refresh diff guide (browser → TUI bridge)

A **⟳ Refresh diff guide** button sits next to the "Diff guide" title. It is
shown **only when the guide's file list differs from difit's real diff** - a file
was added (present in the diff, absent from the guide) or removed (listed in the
guide, no longer in the diff). Plain content edits to files the guide already
lists do **not** show it: the guide still covers the same files, so it isn't
stale.

- This is decided entirely in the browser (`guideFileListDiffers()` in
  `shell.js`) by comparing the guide's file set (`groups.json`) against difit's
  authoritative `/api/diff` file list - both of which the shell already fetches.
  No server-side signature or `meta.json` flag is involved. `renderAll` re-checks
  it whenever the guide or the diff refreshes, so the button appears/disappears
  live as files are added or removed.

The browser can't type into the TUI's LLM pane, so clicking it bridges through
the shell server:

1. The button `POST`s `/__wrap/regenerate`; the handler sets a shared
   `Arc<AtomicBool>` (`Ctx::regen`) and returns `202`. The button is then
   **disabled** (`regenInFlight`) so a second click can't queue another
   regeneration.
2. The TUI event loop polls `WebShell::take_regen_request()` each tick
   (`App::poll_web_shell_requests`) and, on a pending request, runs
   `App::regenerate_guide()` - the same path as `Ctrl+G`. It invokes `review-prep` in guide mode.
3. The skill rewrites `guide.json` and `guide.md`; the TUI guide view and the
   shell's `groups.json` poll both pick it up. When the shell's poll sees the new
   `groups.json` (`applyGroups`), it re-renders the sidebar in place (never
   touching the difit iframe, so an in-progress comment is safe) and clears
   `regenInFlight`, re-enabling the button (now hidden if the lists match).

### Show new changes (in-place difit reload)

**"Show new changes" is driven by an actual diff-content change, not difit's raw
reload signal.** difit's file-watcher fires a `reload` event on *git-internal*
churn too - `.git/HEAD` (labeled "New commits available"), `.git/index`
("Staging changes detected") - none of which change the diff you're reviewing.
Trusting that signal made the button show spuriously (e.g. on a fresh launch,
because launch-time git activity touches `.git/HEAD`) and never clear. So instead
the shell hashes difit's **live `/api/diff`** (which re-runs the diff per request)
and compares it to the diff difit's iframe is currently showing
(`renderedDiffSig` vs `liveDiffSig` in `shell.js`): the button appears **only when
the content genuinely differs**. difit's reload event is used only as a nudge to
re-fetch and re-check promptly; a 3s poll is the backup.

`inject.js` still detects difit's reload button
(`button[title*="Click to refresh"]` - difit's stable literal title) and posts
`changes-available`, but the shell treats it as "re-check the diff", not "show
the button". The **⟳ Show new changes** button sits by the branch title (and is a
palette action).

Clicking it (or the palette entry) is **instant** - it is not a process (no
Claude, no server restart). It posts `reload-difit` back; `inject.js` clicks
difit's own reload button so difit reloads the diff **in place** (no iframe
reload, so an in-progress comment survives, and no `Ctrl+R` Refresh diff
or new browser tab). The shell also re-fetches `groups.json` + `/api/diff` so its
guide and counts match. The affordance clears immediately on click and only
returns when difit reports changes again.

This is distinct from **Refresh diff guide**: that one is gated on a *file-list*
difference (a process that asks Claude to regenerate the guide, disabled until it
finishes), whereas Show new changes is an instant in-place reload of the current
code + guide.

**difit's own reload button doubles as Show new changes.** difit renders its
native reload button whenever its watcher fires, and the reviewer may click that
one directly instead of ours. When they do, `inject.js` catches the click in the
capture phase (`button[title*="Click to refresh"]`) and posts `difit-reloaded`
up; the shell then rebaselines (`renderedDiffSig = liveDiffSig`, opens a short
settle window) and re-fetches `groups.json` + `/api/diff`, exactly as our own
button does. So a reviewer who reaches for difit's button gets the shell's guide
and counts refreshed too, and our redundant **Show new changes** affordance
clears on the next content check rather than lingering.

### Comment delivery and the GitHub PR

The top bar's right section starts with a **Bulk / Eager** segmented toggle and,
in bulk mode while comments are held, a **Send all (N)** pill
(`frontend/shell/dispatch.js`). It polls `/__wrap/dispatch.json` every 1.5s and
writes through `POST /__wrap/dispatch` and `POST /__wrap/send-all`. The button
stays disabled after a click until the TUI reports the queue empty.

The left section, after the branch identity, holds the GitHub controls
(`frontend/shell/github.js`): a yellow **No linked PR** pill, or the PR link, a
**Sync** icon button (spins while pulling), a **Review (N)** pill that opens the
submit panel (a fixed-position dialog under it; Escape or an outside click
closes it), and a notice line (ellipsized when it doesn't fit; hovering a cut-off notice
shows the full text in the shell's tooltip). It polls `/__wrap/github.json` every 2s and posts
to `/__wrap/github/pull`, `/__wrap/github/submit`, and
`/__wrap/github/connection` (the browser's `online` / `offline` events, and once
at boot). While GitHub is unreachable the notice says so and lists what is
queued (`connection` and `queued` in `/__wrap/github.json`), the Sync icon stops
spinning, and a review submitted offline closes the panel until it goes through.
Each tab reports a submit's outcome once (keyed in `sessionStorage` by session
id and outcome), including one that finished before the page loaded, such as a
review queued offline and sent after a relaunch.
See [integrations.md](integrations.md#offline).
After a sync fast-forwards the branch the shell reloads difit in place,
using the same path as **Show new changes**.

### Canonical viewed state

`GET /__wrap/viewed.json` returns `sessionId`, `revision`, `status`,
`message`, and `files`. The injected script projects this state into
difit's viewed index. A delayed poll from the same session cannot roll the
index back to an earlier applied revision. The shell sends user toggles to `POST /__wrap/viewed`
with `{path, viewed}`. A successful request returns the updated document.
Status 400 indicates an invalid path or payload, 409 an unreadable protocol
version or invalid document, and 503 disabled storage or a temporary failure
such as a lock timeout.

The proxy assembles the injected script in `assets::INJECT_JS`. It includes
frame navigation, comment-save ordering, destination controls and PR badges,
canonical viewed-state projection, and review-thread badges. The injected
controls supply their own styles because difit's document has no shell
stylesheet. See [integrations.md](integrations.md#github-pr-sync) for the
contracts.

### Live guide and comment badges

`GET /__wrap/groups.json` serves an object with `status`, `message`,
`comparison`, `generatedAt`, `groups`, `notShown`, and `progress`.
Each group keeps the v1 guide's number, kind, optional ticket, name, and
orientation. Its file rows contain `path`, `tag`, `openThreads`, `prThreads`,
and `viewed`. The counters are derived from current local and private PR
threads. `progress` counts viewed and total files outside generated groups.
The proxy still filters difit's diff using only the guide's per-group paths.

`GET /__wrap/threads-meta.json` maps projected thread IDs to category,
severity, and outdated state. The injected script uses those fields for
inline badges. `meta.json` includes `notices` for read-only state and a
`walkthrough` availability field. `GET /__wrap/walkthrough` serves the PDF
or Markdown with caching disabled.

### Only files with comments

A **With comments** toggle in the top bar's right section (`frontend/shell/commented.js`,
also a palette action) narrows the difit iframe to files with comment threads.
It composes with the view: the iframe URL gains `commented=1`
(`/__wrap/difit?group=2&commented=1`), the router reads it off the `/api/diff`
`Referer` (`Route::ApiDiff { commented_only }`), and after the view's own filter
the proxy reads difit's `/api/comments-json` and keeps only files with a
message (`filter::commented_files`, then `filter::filter_diff`). An unreadable
comments payload leaves the diff unnarrowed (fail-open). The count polls
`/api/comments-json` every 3s and counts commented files in the current diff;
with none, the toggle is disabled while off.

### Reloading after a Sync or a Refresh diff

The shell reloads the whole page (`reloadShell`) when a reviewer-requested
**Sync** or a TUI **Resync with GitHub** finishes (`sync.reviewerPulls` grows
in `/__wrap/github.json`) and when a TUI **Refresh diff** relaunches difit
(`difitRestarts` grows in `/__wrap/meta.json`, now polled
every 2s). Neither ever opens a new tab. The tab's place survives any reload,
ours or the browser's: `pagehide` saves the view, the sidebar tab, and the
commented-only toggle to `sessionStorage` (`dif-shell-view`), and boot restores
them. A new tab starts at the full diff.

### Merge conflicts after a Sync

When a Sync's stash restore conflicts, `/__wrap/github.json` carries
`conflicts` (the file list) until someone answers. `frontend/shell/conflicts.js`
shows a native modal `<dialog>` listing the files with **I'll resolve them** and
**Auto-resolve with the LLM** (focused). Escape counts as the first. The answer
goes to `POST /__wrap/github/conflicts`; another tab's open modal closes once
`conflicts` clears. See [integrations.md](integrations.md#pulling-from-github).

### Sidebar file rows

Each file row shows the viewed check, the file name, and a short note. The name
stays full; the **note ellipsizes** when it doesn't fit and its tooltip shows the
full note. Hovering the name shows the full repo-relative path, and hovering the
check says whether the file is viewed, not yet viewed, or changed since review.
Thread counts are not shown in the row.

### Tooltips

Every control in the shell explains itself in one styled tooltip (`#tip`, a
small dependency-free popover, `frontend/shell/tooltip.js`). Elements opt in
with `data-tip` (line breaks are kept); `data-tip-trunc` shows it only when the
element is actually ellipsized (a file note, the GitHub notice). Hovers and
keyboard focus are delegated on the document, so the header, sidebar, and rail
share it, and while it shows it describes its element (`aria-describedby`).
Static controls get their text in `frontend/shell/tips.js` (it names the
platform's hotkeys); state-dependent ones set it where they render (the GitHub
bar, With comments, Send all, the branch and worktree, the view header, the
sidebar and rail). The shell page keeps no native `title` except the difit
iframe's accessible name; `tests/web_shell.rs` guards that. Bulk and Eager each
carry their own explanation.

Inside difit's iframe the shell's tooltip can't reach, so the injected comment
box controls (the TUI / PR toggle and the submit button) keep native titles that
say what each destination does and which shortcuts apply.

The header's left column fills exactly its grid track: the GitHub notice has no
intrinsic width and only fills leftover space, ellipsizing first; the branch
title gives way only when the buttons are tight. Nothing runs under the
centered view title.

### Iframe auto-retry (no manual "Retry")

difit is briefly down right after a `Ctrl+R` Refresh diff (which reloads the open
tab rather than opening a new one), so the iframe's first load can `502`. `shell.js` retries the load silently (up to `RETRY_MAX`, 500ms apart)
before surfacing the manual "difit didn't load" box - so a refresh reopens the
shell and difit fills in on its own. `difit-ready` (from `inject.js`) cancels the
retry loop.

### Hotkeys

Leader is **Ctrl** on macOS (the browser reserves **Cmd**+digit for tab
switching, so Ctrl+digit is free; the palette uses the platform Mod key). On
Windows/Linux the leader is **Alt+Shift**, because browsers reserve
`Ctrl+D`/`Ctrl+T`, and plain `Alt+D` usually focuses the address bar.

| Key | Action |
| --- | --- |
| `Ctrl`+`1`…`9` (macOS) / `Alt+Shift`+`1`…`9` (Windows/Linux) | Jump to group N |
| `Ctrl`+`F` / `Alt+Shift`+`F` | Full diff |
| `Ctrl`+`H` / `Alt+Shift`+`H` | Collapse / expand the guide sidebar |
| `Ctrl`+`D` / `Alt+Shift`+`D` | Show the Diff guide sidebar tab |
| `Ctrl`+`T` / `Alt+Shift`+`T` | Show the Test plan sidebar tab |
| `⌘K` / `Ctrl`+`K` | Toggle the command palette |
| `Ctrl`+`G` (macOS) / `Alt+Shift`+`G` (Windows/Linux) | In a difit comment box: toggle where the comment goes, TUI ↔ PR |
| `⌘`+`Enter` / `Ctrl`+`Enter` | In a difit comment box: save to the destination the toggle shows |
| `⌘`+`Shift`+`Enter` / `Ctrl`+`Shift`+`Enter` | In a difit comment box: save to the *other* destination (TUI → PR, PR → TUI) without flipping the toggle. Ignored when there is no PR to post to |
| `⌘`+`Ctrl`+`Enter` / `Ctrl`+`Alt`+`Enter` | In a TUI comment box in Bulk mode: save and send this one comment to the LLM at once, skipping the held queue |

Hotkeys never fire while focus is in an editable field (so difit's comment boxes
and emacs-style Ctrl keys keep working). Because a keydown inside the difit
iframe never bubbles to the shell document, **`inject.js` forwards** matching
combos up to the shell via `postMessage` (`{source:"dif-web-shell",
type:"hotkey", combo}`), so the hotkeys work even when focus is inside difit.
This reuses the same message channel as the existing `difit-ready` signal. The exceptions are the TUI ↔ PR toggle and the comment-save keys, which only act *inside* a difit
comment box (handled by `inject/destinations.js`, not forwarded).

> Cross-platform note: on Windows/Linux `Ctrl`+digit / `Ctrl`+`F` /
> `Ctrl`+`D` / `Ctrl`+`T` are browser shortcuts and cannot be reliably
> suppressed from a page. `Alt+Shift` avoids the common browser reservations
> while keeping the same letter/digit choices.

## Implementation

`src/web/router.rs` classifies routes. `server.rs` handles the shell request
loop and `proxy.rs` preserves upstream streaming. `shell_routes.rs` serves
shared review artifacts. The ordered JavaScript fragments in
`frontend/shell/` assemble into one script, with `shell.js` opening the
scope and `boot.js` starting polling. The difit injection has separate
scripts for navigation, comment destinations, viewed projection, and badges.

Live integration tests exercise filtered responses and injection against
difit. Unit tests cover v1 guide rendering and route selection.

### Replies in PR threads

Replies inside a GitHub PR thread go to the PR. To ask the LLM about that
comment, start a new local thread on the same line. PR messages stay in the
private GitHub record and do not enter `threads.json`.
