# Integrations

The heart of `dif`: how it drives difit and the LLM pane, and how a reviewer comment
becomes an addressed change without a manual handoff.

## difit endpoints used

| Endpoint | Purpose |
| --- | --- |
| `GET /api/comments-json` | Read the live comment session version and threads |
| `POST /api/comments` | Save the merged projection with the version that was read |
| `GET /api/diff` | Locate displayed lines for file and diff anchors |
| `GET /api/watch` | Notify the browser of changes through difit's event stream |

## difit lifecycle

Both PTY children use the checkout resolved at launch. The app clears
`GIT_DIR`, `GIT_WORK_TREE`, `GIT_INDEX_FILE`, `GIT_OBJECT_DIRECTORY`,
`GIT_ALTERNATE_OBJECT_DIRECTORIES`, `GIT_COMMON_DIR`, `GIT_SHALLOW_FILE`,
and `GIT_PREFIX` for addressing and root probes, the diff watcher, checkout,
`gh`, and both interactive shells on launch and respawn.

```sh
cd <repo> && exec <difit> <args> --port <port> --host <host> --keep-alive --include-untracked --no-open
```

The wrapper prefers the repository's local difit executable when available.
It opens its shell without waiting for difit or the review files. When difit
answers, the poller seeds the session from local threads and private PR
content. A lower comment version or a reset to an empty version zero
triggers another seed. The GitHub pass is skipped on seed ticks.

### Live comment synchronization

Each normal tick compares canonical threads, the current difit snapshot,
and their last agreed projection. Browser edits are applied to a fresh
canonical read under `threads.lock`. External edits project into the open
browser without restarting difit. When a human body changes on both sides,
the newer timestamp wins and a tie follows canonical. Removed messages retain
session tombstones so stale browser saves cannot resurrect them, even when
both sides already removed them. Removing the first canonical message leaves
any surviving messages in the same thread. Browser Resolve updates the thread
state, and canonical reopen restores the thread. A same-session storage repair
resumes comparison against the last agreed projection.
Changes to the canonical author and timestamps also refresh the projected
message. If a previously shown thread can no longer be placed in a known
diff, the bridge removes its browser projection. The open canonical thread
and its private PR replies remain available when placement returns.
Withdrawal and metadata refresh check the current browser snapshot again
before saving. Browser comparison changes and comment writes share the same
save gate, so an older comparison cannot replace the current one. If a
withdrawal response is lost, the bridge reads difit again. When both requests
fail, the next observed absence preserves the canonical thread and its private
PR replies. A stale tab that restores only part of a withdrawn thread cannot
delete its other replies. The bridge restores the full thread when it can be
placed again.
Reseeding confirms thread presence before the next browser save. Cached
local edits still reconcile by timestamp, and older cached PR replies keep
their last private body. GitHub pull confirmations update the private cache
from the acknowledged browser snapshot. The private record reserves incoming
GitHub IDs and bodies before saving to difit. After a failed or merged save,
the next pull can retry a missing comment or remove one that GitHub has
deleted or resolved. An observed import can still be resolved in difit while
its acknowledgment is outstanding. The push pass identifies a pending
GitHub projection by its message ID, body, and edit timestamp so a retry
cannot send an earlier remote edit back or suppress a fresh browser edit.
Before removing a GitHub discussion from difit, the pull saves its affected
private messages and IDs to the recovery record. If that write fails, the pull
leaves the discussion in place. A remote-origin removal with a lost
acknowledgment is kept out of browser removal planning while the pull is
unsettled. Private replies stay cached
during that interval, including after relaunch. If GitHub reopens the thread,
the pull restores its cached replies. After acknowledgment, the bridge reconciles the returned
version and threads. If the acknowledgment is lost, that poll waits for the
next snapshot before reconciling or dispatching local comments. The TUI
keeps queued Send all and send-now requests until reconciliation resumes.

A save with a matching `baseVersion` replaces the difit snapshot. A stale
save merges by ID, so deletions or other unconfirmed changes can be retried
on the next poll. PR content lives in the private `github.json`. Shared
threads and viewed files carry only their protocol fields. If the shell cannot
classify a PR-bound save from difit's current comments, it rejects that
request. The browser identifies the individual new PR message on submission
before difit's save. Browser cache entries retain file-view metadata. On
reload, comments are seeded from the server instead of browser storage.
Opening the wrapper also clears old cached comments for inactive comparisons.
An automatic viewed-state reload waits for open drafts and unconfirmed saves.
The shell saves new tagged PR drafts in the private record before forwarding
the save to difit. A storage failure rejects the request and appears in the
viewer log. A retry that disagrees with a saved private draft returns a
conflict and leaves the stored draft intact. A tagged save stays pending until
difit acknowledges its PR message IDs.
When the original version is unavailable, confirmation checks each thread's
file and line position as well as its message bodies. Later browser saves wait
behind the tagged retry. The wrapper disables difit's comment unload beacon so it cannot
replay an older snapshot outside the save path. The browser
retries the original only if its contents are still present. A changed
rejected draft requires reloading the review and resubmitting the intended
text. Only the identified messages can enter the PR queue, including when difit
combines multiple submissions in one save.

The wrapper uses the comparison resolved at launch and has no retargeting HTTP endpoint.

### Relaunching difit in place ("Refresh diff")

"Refresh diff" - the command palette entry or its `Ctrl+R` shortcut (see
[features.md](features.md#refresh-diff)) - relaunches only the difit server,
keeping the same comparison, port, and pane log. `dif` prompts a refresh by
logging an orange warning in the left pane once it detects (via the git-watcher)
that the code changed since launch; it never refreshes on its own, so a comment
you're mid-typing in the browser is never dropped. The flow:

1. `App::restart_difit` rebuilds the launch command with the same comparison
   and port. The poller reseeds comments after the new server starts.
2. It writes a `[dif] Refreshing diff: stopping difit…` status line into the pane, calls
   `PtyPane::kill_child` (SIGKILL lands on difit thanks to `exec`), then
   `server::wait_until_port_free` so the port is released before rebinding.
3. It writes `[dif] Refreshing diff: starting difit…` and calls
   `PtyPane::respawn_shell_command_with_env`, which spawns the new difit into a
   fresh PTY. The new parser takes over the main screen and scrollback so
   the log stays continuous.
4. It bumps the running `WebShell`'s restart counter
   (`WebShell::note_difit_restart`). The shell serves it as `difitRestarts` in
   `/__wrap/meta.json`, which the open tab polls every 2s and reloads itself on.
   A refresh never calls `open`, so it never stacks up another browser tab; the
   shell still proxies the same port, and `Ctrl+O` opens a tab when none is
   open.

The poller (still pointed at the unchanged port) and the LLM pane are not
touched; the poller just reconnects once difit answers again. The dispatcher's
once-each baseline means reseeded comments are not re-injected.

The refresh warning that prompts this is **attributed**: `dif` tracks when it
last injected a prompt into the LLM (`last_inject_at`, set on comment injection
and on `Ctrl+G`) and words the alert "Claude made code changes..." when the change
settles soon after an injection, or "New manual changes detected…" otherwise. It
re-arms on each new distinct change, so a manual edit after a prior warning still
alerts. See [architecture.md](architecture.md#difit-pane-activity-log).

### Regenerating the diff guide ("Regenerate diff guide" / `Ctrl+G`)

`Ctrl+G`, the palette action, and the shell button invoke guide mode for
the current comparison. The skill writes the canonical guide. The terminal
and browser refresh the guide automatically.

## The LLM Pane

The right pane runs a terminal LLM frontend in the repo root. Claude is the
default; `--codex` / `-cx` select Codex. The base commands come from the
`claude_cmd` and `codex_cmd` values in the repository's config file under the
XDG config directory (see [config.md](config.md#location)), both managed by
`dif config` and defaulting to `claude` and `codex`.

```
cd <repo> && <claude_cmd> (--resume <id> | --session-id <id>) [prompt]
cd <repo> && <codex_cmd> [prompt]
cd <repo> && <codex_cmd> resume <id> [prompt]
```

A session *can* be launched with a prompt appended as a final argument, which the
frontend submits on startup while staying interactive (the `prompt` parameter of
`session::build_llm_command`). **Launching `dif` never uses it**: the pane comes
up idle, fresh or resumed, because a launch is a request to see the diff, not to
commission a review. When Prepare or Critique is selected, the prompt goes to the active pane.
If its child has exited and the pane is available, the wrapper respawns it
with that prompt. `Ctrl+N` opens a new session with review orientation.

For Claude, the session id is remembered in
`.difit-wrapper/claude-session`; a relaunch resumes it when its
conversation file still exists, else starts fresh. Codex can resume a saved id through
`codex resume <id>`, but the current Codex CLI does not expose a flag for `dif`
to choose the id of a fresh interactive session, so `dif` does not persist a
new Codex id on fresh launch.

New comments are typed into the pane via the same keystroke-injection trick the
`tasks`/`brain` shells use (`send_prompt_to_pty`): characters typed, internal
newlines as `Alt+Enter`. The final submit/queue key is sent as a separate,
~200ms-delayed keystroke, not appended to the same burst. Claude receives a
delayed `Enter`; Claude Code coalesces a fast input burst and treats a newline
inside it as pasted text, whereas a discrete delayed `Enter` submits it. Codex
receives a delayed `Tab`, which queues the prompt behind any active work instead
of steering or interrupting the current turn.

## Comment dispatch

Dispatch reads the latest canonical document. Each open thread whose last
message is human contributes one candidate keyed by that message ID. The
first readable document establishes the launch baseline, with an exception
for IDs restored from the private held queue. Bulk mode holds candidates
until Send all, Eager sends as each arrives, and Send now bypasses the bulk
queue for an individual message. A held comment uses its latest body.
Dispatch pauses when storage is unavailable. PR comments remain in the
private GitHub record.

## GitHub PR sync

When the branch has an open PR, `dif` keeps it and the review in step: PR
comments the reviewer writes in dif, and everything that happens on the PR.
Only local comments and replies (the TUI conversation, the default) stay off
GitHub. Every GitHub call is GraphQL through `gh api graphql` (REST cannot add
to a pending review or mark files viewed) and runs on the poller thread
(`github::sync`), one at a time.

### Writing PR comments (push)

1. **`inject/destinations.js`** adds the TUI / PR toggle to each difit comment
   box (not to edit boxes: an edit follows the comment's destination) and
   relabels the box's submit button for the chosen destination and the
   shell's Bulk / Eager mode (read from `/__wrap/dispatch.json`). The label is
   a `data-dif-submit-label` attribute drawn by CSS `::after`, so React keeps
   owning the button's text. When a PR box submits, it tags difit's next
   `POST /api/comments` with `X-Dif-Destination: github` and supplies the
   selected new IDs in `X-Dif-Pr-Messages`.
2. **The web shell** (`web/review_routes.rs`) intercepts that save. Before
   proxying it, it verifies that difit's `/api/comments-json` does not hold
   the selected IDs and marks those IDs as `pending` in the private registry.
   Only the selected messages enter the PR queue. A retry whose selected IDs
   are already held and registered as PR comments returns the current snapshot
   without sending the old body to difit again.
3. **The poller** plans against the registry (`github::plan`) and writes into
   the reviewer's **pending review**, GitHub's "Start a review". Drafts are
   visible only to the reviewer until the review is submitted.

| difit change | GitHub call |
| --- | --- |
| new PR thread, or PR reply in a local thread | `addPullRequestReviewThread` (draft; `line`/`side`, `startLine`/`startSide` for a range). Starts the pending review first (`addPullRequestReview` on the PR head) when there is none. |
| PR reply in a PR thread | `addPullRequestReviewThreadReply` (draft) |
| edited body | `updatePullRequestReviewComment` (draft or published) |
| one message deleted | `deletePullRequestReviewComment` |
| whole thread removed (difit's "Resolve") | published: `resolveReviewThread`; draft: delete its drafts |

Guards:

- A removal only counts when the **previous** snapshot held the comment, so a
  first or incomplete snapshot (difit restarting) changes nothing on GitHub.
- A failed post is recorded with GitHub's message and not retried until the
  reviewer edits the comment. A post that could not *reach* GitHub is not a
  failure: see [Offline](#offline).
- A PR reply whose root is still being posted waits for the next pass.
- A cached pending review GitHub no longer knows (submitted or discarded on
  github.com) is dropped and the call retried once against a fresh one.
- With no open PR, PR comments fail with the reason instead of calling GitHub,
  and the browser disables the PR option and shows **No linked PR**. A lookup
  that could not reach GitHub leaves the PR unknown instead, and PR comments
  wait for it.

### Offline

Every GitHub interaction is queued rather than dropped when GitHub cannot be
reached, and sent once it can (`github::connection`, `github::sync_queue`).

- **Detecting it.** The browser posts `navigator.onLine` to
  `POST /__wrap/github/connection` (`{"online": bool}`) at boot and on every
  `online` / `offline` event. Independently, a `gh` call whose error says it
  never got an answer (`error connecting to`, `dial tcp`, `no such host`,
  timeouts, HTTP 502/503/504; see `NETWORK_ERROR_MARKERS`) marks the connection
  lost. Every `gh` call is killed after 30s, because on a network that drops
  packets (captive or in-flight wifi) `gh` hangs instead of failing.
- **While offline** the sync pass makes no GitHub calls, and the first call that
  cannot reach GitHub stops the rest of the pass. A comment stays `pending`, an
  edit keeps a body that differs from GitHub's, a delete or resolve is recorded
  on the comment as `removal`, viewed changes stay in `queuedViewed`, and a
  submit stays in `queuedSubmit`. All of it lives in `github.json`, so it
  survives a relaunch: a review submitted offline goes out on the next launch
  that can reach GitHub. A queued submit is refused with the reason once a
  lookup finds the branch has no open PR.
- **Coming back.** The browser reporting `online` clears both states and
  requests a pull, so the queue is sent at once. A lost connection the browser
  never saw is retried every 20s (`RETRY_EVERY`) unless the browser reports no
  network. A pull that could not reach GitHub is asked for again, keeping a
  Sync's permission to stash, and is not reported as finished or failed.
- **The browser** shows the header notice "Offline." (browser) or "Can't reach
  GitHub." (`gh`) with what is queued, from `connection` and `queued` in
  `/__wrap/github.json`. A pending PR comment's badge reads **Queued for PR**.
  The PR option stays selectable when offline before the PR could be looked up.
  A review submitted offline closes the panel; a later refusal reopens it with
  GitHub's message.
- **Known limit.** A mutation whose answer was lost (the connection dropped
  after GitHub applied it, or the 30s timeout) is retried, so a draft comment
  can be posted twice.

### Submitting the review

The shell's **Review (N)** button opens a panel with an optional summary and,
on someone else's PR, GitHub's three outcomes: Comment, Approve, Request
changes. On the reviewer's own PR GitHub only allows commenting, so the panel
offers **Submit comments** alone (the web route and the sync pass both refuse
anything else). `POST /__wrap/github/submit` queues the request (persisted as `queuedSubmit`); the poller
waits until no comment is still `pending` or has a queued removal, refuses while any have `failed`,
then calls `submitPullRequestReview` and marks every draft `published`.

### Pulling from GitHub

The poller pulls every 60 seconds, and at once when the reviewer clicks
**Sync** (`POST /__wrap/github/pull`), when the TUI runs **Resync with
GitHub** (`Ctrl+S`, the same `Session::request_reviewer_pull`), or after a
submit. A pull reads every
review thread and the viewer's per-file viewed state (paged), then:

- **Comments** (`github::pull`, pure): threads and replies the reviewer has not
  seen are added to difit under their author's login (bots as
  `name[bot]`); the reviewer's own comments from github.com come in as difit's
  editable `User`. All of them are recorded in the registry first, so the LLM
  dispatcher never sees them. An edit on GitHub replaces the local body unless
  the reviewer has an unsent local edit of that comment, which wins. Comments
  deleted on GitHub, and threads resolved there, are removed from difit; a
  removed thread takes its local replies with it. A thread whose comments did
  not all fetch is never used to infer a deletion, and a missing draft only
  counts once the pending review itself is gone.
- **Applying to difit** (`difit::editor`): difit's import endpoint only
  appends, so a pull reads `/api/comments-json`, edits the threads, and saves
  them back through `POST /api/comments` with the version it read, exactly as
  difit's browser does. Removed ids are remembered for the session
  (`tombstones`): a stale browser save that brings one back is removed again
  and still never reaches the LLM.
- **Branch** (`github::checkout`): when the PR head differs from `HEAD`, it
  fetches `pull/<n>/head` and fast-forwards only if the branch is strictly
  behind. The background pull also requires that no tracked file has
  uncommitted changes, and the shell then reloads difit in place. A pull the
  reviewer asked for (**Sync** and **Resync with GitHub** set `reviewer_pull`
beside `pull_requested`)
  instead stashes the tracked changes (`git stash push`, only when there is
  something to stash, so an older stash entry is never popped), fast-forwards,
  and restores them (`git stash pop`). A failed fast-forward still restores them.
  When the pull finishes, `reviewerPulls` grows in `/__wrap/github.json` and the
  browser reloads the page. Otherwise the header shows why (dirty, ahead,
  diverged).
- **Conflicts** (`github::conflicts`): when the restore conflicts, git keeps the
  stash entry and the files stay unmerged. The pull records them as `conflicts`
  in `/__wrap/github.json`, and the browser asks who resolves them, answering on
  `POST /__wrap/github/conflicts` with `{"resolve": "llm" | "reviewer"}`. For
  `reviewer`, the header notice says to resolve them and `git stash drop`. For
  `llm`, the files move to `conflicts_for_llm`; the TUI event loop takes them
  (`App::poll_web_shell_requests`) and types `conflicts::resolve_prompt` into the
  LLM pane: resolve the markers, `git reset -q` so the changes end unstaged as
  before, `git stash drop`, and do not commit. If the LLM pane is not running,
  the reviewer's notice is shown instead.
- **Viewed files**: see below.

### Viewed files

The canonical viewed document records `VIEWED`, `UNVIEWED`, or `DISMISSED`.
Viewed files carry a SHA-256 of their current worktree bytes. Deletions
have the hash value `deleted`. A changed hash dismisses a viewed mark.
Each settled worktree change triggers a dismissal check, even if it returns
to the diff difit is already showing. Failed checks retry after a short delay.
The browser shell sends toggles under `viewed.lock`; its injected applier
refreshes difit from canonical changes and avoids echoing them back.
Local changes are queued privately when the branch is linked to a PR or
PR discovery is pending.

| Event | Reconciliation |
| --- | --- |
| Local toggle | Store the local entry and queue its GitHub mutation |
| External local change | Queue viewed or unviewed intent even while offline unless lookup found no open PR, in which case a new change clears any older outstanding mutation for that path. The private record retains the last observed viewed state across relaunches |
| First active pull | Promote local viewed entries for PR paths when their hashes match disk |
| Pull | Apply GitHub status and current hash for paths without a queued local mutation |
| Queue flush | Send ready mutations when the comparison and checkout match the PR |
| Dismissal | Keep the prior content hash. GitHub determines its own dismissed files |

### Restyling

`inject/destinations.js` restyles PR comments from `/__wrap/github.json`. It
matches difit's `#comment-thread-<id>` elements to `/api/comments-json`
threads by message order and sets `data-dif-gh` / `data-dif-gh-thread`
attributes rather than classes, because React rewrites `className` but leaves
unknown attributes alone.

## Skill prompts

| Action | Claude Code | Codex |
| --- | --- | --- |
| Prepare | `/review-prep <comparison>` | `$review-prep <comparison>` |
| Critique | `/review-critique <comparison>` | `$review-critique <comparison>` |
| Regenerate guide | `/review-prep guide <comparison>` | `$review-prep guide <comparison>` |
| Send one or Send all | `/review-respond` with comparison and thread IDs | `$review-respond` with comparison and thread IDs |
| New LLM session | Orientation names the comparison and skills | Orientation names the comparison and skills |

A response prompt includes the location and quoted body of each comment.
The response skill reads and writes canonical threads by ID. The bridge
picks up the reply after the next poll.

## Commit policy (by comparison)

For a base-ref comparison, the response skill commits focused fixes after
verification. For `.`, `working`, and `staged`, fixes stay in the
uncommitted review changes.
