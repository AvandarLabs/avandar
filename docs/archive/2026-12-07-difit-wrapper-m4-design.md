# Standardized Review Protocol M4: difit Wrapper on the M1 Protocol (Design)

## Intent

Move `apps/difit-wrapper` (the `dif` TUI and its browser shell) off the legacy
repo-local `.difit/` artifacts and onto the Milestone 1 review protocol under
`$XDG_STATE_HOME/ava-review/`, so the viewer reads and writes the same
`threads.json`, `viewed.json`, `guide.json`, and companion files that the M3
`review-prep`, `review-critique`, and `review-respond` skills read and write.

After M4, `dif` is a live viewer of canonical protocol state. Comments typed
in the browser land in `threads.json` with their canonical metadata and IDs.
Threads, replies, and edits written by a skill or another viewer appear in the
open browser without overwriting anything. Viewed progress follows
`viewed.json` and its SHA-256 dismissal rule, and it reconciles with GitHub
exactly as M1 specifies. Everything GitHub-specific, every queue, and every
piece of runtime state stays in a dot-prefixed viewer-private directory that
no skill reads.

## Roadmap context

| Milestone | Scope | Status |
| --- | --- | --- |
| M1 | Canonical XDG layout, addressing, v1 schemas, lock contract, fixtures, `review_store.py` | Complete |
| M2 | Lift `scripts/dif` into `apps/difit-wrapper` | Complete |
| M3 | Split `/diff-review` into `review-prep`, `review-critique`, `review-respond` | Complete |
| **M4 (this spec)** | **Adapt `apps/difit-wrapper` to the M1 schemas, XDG layout, and M3 skills** | Design |
| M5 | Adapt `ava-review.nvim` to M1 and M3 | Pending |
| M6 | Companion artifact UI in `ava-review.nvim`, legacy `/diff-review` retirement, `.difit/` cleanup | Pending |

Normative inputs: the M1 roadmap spec
(`docs/superpowers/specs/2026-12-06-review-protocol-design.md`), the protocol
package's `SPEC.md`, schemas, and fixtures, and the M3 skill entry points.
This spec is framed for one implementation plan at
`docs/superpowers/plans/2026-12-07-difit-wrapper-m4.md`.

## Goals

1. Resolve the review directory byte for byte as M1 does: repo key, branch
   key, scope key, default comparison, branch and detached naming, XDG root
   fallback, and modes (`0700` directories, `0600` files).
2. Implement the M1 lock and atomic-write protocol in safe Rust and use it for
   every write to `threads.json` and `viewed.json`.
3. Bridge strict version-1 local-only `threads.json` and difit live, in both
   directions, preserving canonical metadata and IDs and never overwriting an
   external write.
4. Make `viewed.json` canonical for viewed progress, with the SHA-256
   dismissal rule, and reconcile it with GitHub through a private
   pending-local queue, pull, and promote.
5. Keep GitHub comments, sync records, offline queues, held message IDs, LLM
   session IDs, and runtime metadata in `<reviewDir>/.difit-wrapper/`.
6. Read `guide.json` strictly, render `guide.md`, `summary.md`,
   `test-plan.md`, and the walkthrough, and compute live thread and viewed
   badges from `threads.json` and `viewed.json`.
7. Target the M3 skills with explicit prompts: `review-prep` to prepare or
   regenerate, `review-critique` to critique, and `review-respond` with
   explicit thread IDs. Drop every legacy session-file, POST, port, and URL
   assumption.
8. Ship app-local conformance fixtures, lock and live-import tests, an
   unchanged decoupling guard, and an updated app docs contract.

## Non-goals

- No change to `agent-skills/public-skills/review-protocol/**`, the legacy
  `agent-skills/public-skills/skills/diff-review/**`, the M3 skills,
  `ava-review.nvim`, or any other worktree.
- No retirement of `/diff-review` and no deletion of `.difit/` content. M6
  owns both. M4 stops reading and writing `.difit/` review state, and leaves
  existing files untouched.
- No relocation of the repo-local `.difit/dif.config.json`. It is
  configuration, not review state. M6 must relocate it before deleting
  `.difit/`.
- No snapshot re-anchoring. M4 preserves `anchor` and `outdated` verbatim.
- No CI workflow change. Live difit tests keep skipping where difit is not
  installed.
- No new remote behavior. The existing GitHub sync feature keeps its current
  mutations, and the implementer never pushes, merges, opens a PR, or runs a
  Supabase command.

## Constraints from difit 5.0.8 and the GitHub sync

These facts come from the installed difit `5.0.8` server
(`dist/server/server.js`, `dist/utils/commentImports.js`) and client bundle.
They shape every bridge decision below.

| Fact | Consequence for M4 |
| --- | --- |
| `--comment` and `POST /api/comment-imports` build a thread whose `id` equals its root message `id`, place a reply on the newest thread at the same position, skip ids they already hold, and cannot edit or delete. | The import shape cannot carry M1's distinct thread and message IDs, place a reply in an exact thread, or apply an edit. M4 stops using both. |
| `POST /api/comments` with `{ threads, baseVersion }` passes any thread that already has `filePath` and `position` through unchanged, so thread and message IDs survive. A matching `baseVersion` replaces the list. A stale one merges by thread id and message id (`mergeCommentThreads`), keeps the newer `updatedAt` per message, and never deletes. | All seeding and pushing go through `POST /api/comments`. A removal sent with a stale version is lost and must be retried. |
| `GET /api/comments-json` returns `{ version, threads }` for the current comment session. A new comment session (HEAD or base moved, or a restart) starts at version 0 with no threads. | Detect a new session (version 0 and no threads, or a version below the last one seen) and reseed it from canonical state. |
| A position is `{ side: "old" \| "new", line: n \| { start, end } }` with `filePath` required. There is no file-level or diff-level comment. | M1 `file` and `diff` anchors need a projection onto a displayed line. |
| The browser's "Resolve" removes a whole thread. A reply's "Delete" removes one message. Only messages authored `User` are editable. Browser-created threads use one random 16-character id for the thread and its root message. | Resolve maps to `state: "resolved"`. Human messages by the reviewer are projected as `User`. A thread id equal to its root message id is valid M1 (separate uniqueness namespaces). |
| difit stores viewed marks in the browser's `localStorage` under `difit-viewed-index-v1/<repositoryId>` and `difit-storage-v1/<repositoryId>/<comparison>`, keyed by a SHA-256 over path, status, and hunks. | `viewed.json` is projected into that storage by the injected script, the same mechanism the GitHub viewed sync already uses. |

GitHub linkage zones, from `github/registry.rs`, `plan.rs`, and `pull.rs`:

| Zone | Today | M4 |
| --- | --- | --- |
| Local thread, local messages | Transcript only | `threads.json` only |
| PR thread (root posted or pulled from GitHub) | Transcript plus registry | Private `github.json` only, never `threads.json` |
| PR reply inside a local thread (posted as its own GitHub thread) | Transcript plus registry | Local messages in `threads.json`, the PR message in private `github.json` linked to the local thread id |
| Local reply inside a PR thread | Possible through the toggle | Not offered: a PR thread's reply box is PR only |
| Viewed toggles while linked | `queuedViewed` in `-github.json` | `viewed.json` plus the private `queuedViewed` pending-local queue |

The registry is keyed by difit message id, and the web shell marks a new PR
comment `pending` before proxying the save, so a PR message is always known
before difit holds it. M4 relies on that ordering to keep PR messages out of
`threads.json`.

## Decision record

The coordinator approved every decision below. Q1 chose one spec and one
plan. Q18 and Q24 took option B. Every other item took the recommended option
A.

| ID | Decision | Chosen | Rejected |
| --- | --- | --- | --- |
| Q1 | Scope | One spec, one plan, dependent tasks that each build and keep tests green | Two specs; one spec with two plans |
| Q2 | Private directory | `<reviewDir>/.difit-wrapper/` | `.dif/`, `.difit/` |
| Q3 | Legacy `.difit` review state | No import, no fallback reads, one log notice when a legacy transcript exists | One-time import; read-only fallback |
| Q4 | Config and LLM session ids | Config stays at `.difit/dif.config.json`; session ids move to the private dir with no legacy read | Move config to XDG config now; read a legacy session id once |
| Q5 | Port derivation | FNV-1a over `<repo-key>/<branch-key>/<scope-key>` into `4500..5000` | FNV over `<branch-slug>:<scope-slug>` |
| Q6 | Bridge mechanism | Canonical three-way reconciler over `POST /api/comments` | difit as truth with a mirror; import-shape bridge |
| Q7 | Projected set | Open threads only; Resolve sets `resolved`; resurrections removed | Project resolved threads too |
| Q8 | `file` and `diff` anchors | Project onto the first displayed line; canonical anchor never rewritten | Shell-only panel; count badge only |
| Q9 | Authorship, edits, deletes | Reviewer's human messages as `User`; human edits and reply deletes propagate; agent deletes reverted | Never propagate deletes |
| Q10 | Same-message edit conflict | Newer `updatedAt` wins, tie to `threads.json` | `threads.json` always wins |
| Q11 | Field preservation | Typed closed v1 structs with tri-state optionals; read-only mode for corrupt or newer files | `serde_json::Value` maps |
| Q12 | SHA-256 | Add the `sha2` crate | Hand-rolled SHA-256 |
| Q13 | `outdated` and badges | Preserve verbatim, no re-anchoring; category, severity, outdated badges on threads | No badges; re-anchoring now |
| Q14 | PR content and mixed threads | PR content in private `github.json`; PR thread reply boxes are PR only | Re-pull on launch; sibling local threads |
| Q15 | Viewed bridge | `viewed.json` canonical, projected into difit storage; dismissal at launch and on settled code changes | difit storage as truth |
| Q16 | Viewed GitHub reconciliation | M1 contract replaces first-pull "GitHub wins outright" | Keep GitHub-wins first pull |
| Q17 | Dispatch source | Canonical open-human threads | difit snapshot authors |
| Q18 | Prompt form | Native per agent: Claude slash commands, Codex `$skill` mentions, always explicit comparison and thread IDs | One plain-language text; slash for both |
| Q19 | Critique entry points | Start-review modal Prepare / Critique / Not now, plus a palette action | Palette only; modal only |
| Q20 | Regenerate guide | `review-prep` guide mode | `review-prep` prepare mode |
| Q21 | Legacy session file and control endpoint | Remove both | Keep until M6 |
| Q22 | Readiness and badges | Ready when `guide.json` is valid v1 and `guide.md` exists; badges from canonical files | Legacy bare-array guide fallback |
| Q23 | Walkthrough surface | Shell link to the PDF or markdown | TUI tab; no walkthrough UI |
| Q24 | Fixture parity | App-local byte copies, verified byte for byte against M1 during final verification; no references between the app and `agent-skills` in either direction | Committed drift test under `agent-skills/tests` |
| Q25 | Live difit tests | Real-difit tests that skip without difit, plus always-on pure and lock tests | Add `pnpm install` to the CI job |

## Architecture

### Module map

New and changed modules. The plan may adjust file names, but not
responsibilities, and every file stays under 400 lines.

```text
src/
├── protocol/                  M1 protocol, viewer-agnostic, no difit or GitHub knowledge
│   ├── addressing.rs          slugify, fnv1a_32_hex, origin parsing, repo/branch/scope keys, XDG root, ReviewPaths (pure)
│   ├── git_inputs.rs          git probes for addressing, with GIT_* repository overrides cleared
│   ├── fs_secure.rs           0700 directory creation, 0600 atomic write, parent fsync
│   ├── lock.rs                <stem>.lock acquire/retry/stale-evict/release guard
│   ├── json_format.rs         2-space pretty serialization with trailing newline
│   ├── threads.rs             v1 thread model with tri-state optionals
│   ├── viewed.rs              v1 viewed model, disk hashing, dismissal
│   ├── guide.rs               v1 guide model
│   ├── validate_*.rs          v1 invariants per file, diagnostics matching the fixture expectations
│   └── store.rs               version-gated reads and locked read-modify-write updates
├── viewer_state/              <reviewDir>/.difit-wrapper/ paths and files
│   ├── paths.rs               private file paths
│   ├── runtime.rs             session.json runtime metadata
│   ├── llm_session.rs         claude-session / codex-session ids
│   └── held.rs                held.json (moved from inject/held.rs)
├── bridge/                    threads.json <-> difit
│   ├── projection.rs          canonical thread -> difit thread JSON (pure)
│   ├── anchors.rs             file and diff anchor placement from difit's /api/diff (pure)
│   ├── adopt.rs               difit thread or message -> canonical entity (pure)
│   ├── reconcile.rs           three-way plan: base, difit, canonical -> canonical changes + difit push (pure)
│   └── sync.rs                per-tick driver: read, lock, write, POST, advance base
├── difit/poller.rs            runs bridge::sync and the GitHub pass each tick (transcript mirror removed)
├── github/content.rs          private PR comment content store (new); registry moves to the private dir
├── github/sync_viewed.rs      viewed pending-local, pull, promote, external-write enqueue
├── inject/dispatch.rs         open-human detection from threads.json
├── inject/prompt.rs           per-agent M3 prompts
├── web/groups.rs              strict v1 guide.json plus live badges
├── web/viewed_routes.rs       GET /__wrap/viewed.json, POST /__wrap/viewed
└── web/walkthrough.rs         GET /__wrap/walkthrough
```

Retired: `difit/transcript.rs`, `difit/importer.rs`, the import-shape half of
`difit/imports.rs` (`Snapshot` and server types stay), `tui/control.rs`,
`tui/session_meta.rs`, the repo `.difit` helpers in `paths.rs`, and
`slug::slugify` and `slug::branch_slug` (replaced by `protocol::addressing`;
`port_for` moves with the new key input). Code reachable only from the
comparison control endpoint, such as the comparison retarget relaunch, goes
with it.

Dependencies: one addition, `sha2` (RustCrypto, pure Rust), justified in
`docs/architecture.md`. Temporary file names use the existing `uuid` crate.
Everything else uses `std`, including `OpenOptionsExt::mode`,
`OpenOptions::create_new`, `File::sync_all`, `File::set_modified`, and
`std::fs::rename`. `#![forbid(unsafe_code)]` stays.

### Data flow

```text
browser (difit in shell iframe)
   │  POST /api/comments (save, Resolve, Delete, edit)
   ▼
difit server ◄──────── POST /api/comments {threads, baseVersion} ────────┐
   │ GET /api/comments-json                                                │
   ▼                                                                       │
poller thread, every tick                                                  │
   1. new difit session? ─► reseed from threads.json + private PR content ─┤
   2. GitHub pass (unchanged plan/push/pull on registry ids)               │
   3. bridge::sync                                                         │
        base (last confirmed projection)                                   │
        difit snapshot minus registry ids                                  │
        threads.json (stat, then read if changed)                          │
        └─► reconcile ─► canonical changes ─► threads.lock RMW write       │
                       └─► difit push ─────────────────────────────────────┘
   4. publish snapshot + canonical open-human set ─► dispatcher ─► LLM pane

skills / ava-review.nvim ── review_store.py, threads.lock ──► threads.json, viewed.json
web shell ── POST /__wrap/viewed ─► viewed.lock RMW ─► viewed.json ─► queuedViewed (if linked)
git-watcher settled change ─► viewed dismissal (viewed.lock RMW)
```

## Addressing and modes

`protocol::addressing` reimplements M1 section 1 exactly, with these rules
spelled out because they differ from today's code:

| Rule | M1 (required) | Today |
| --- | --- | --- |
| Case folding in `slugify` | ASCII `A`-`Z` only; any other scalar is a separator | `to_lowercase()` folds Unicode, so `İ` keeps an `i` |
| Truncation | Branch 40, scope 37, local dir 32, trimming dashes exposed by truncation | None |
| Branch key | `<slug>-<fnv1a_32_hex(UTF8(branch))>` | Slug only |
| Scope key | `dot`, `working`, `staged`, or `at-<slug>-<fnv1a_32_hex(UTF8(trimmed ref))>` | `at-<slug>` from the historical `difit-stop.py` rule |
| Repo key | `<owner>/<repo>` lowercased from `origin`, else `_local/<slug>-<hash of canonical common dir>` | Not present (repo-local `.difit`) |
| Branch name | `git symbolic-ref --quiet --short HEAD`; else `detached-<rev-parse --short=12 HEAD>`; else `detached-unborn` | `git branch --show-current`; `--short` (7 chars) |
| Default comparison | First existing of `refs/heads/develop`, `refs/remotes/origin/develop`, `refs/heads/main`, `refs/remotes/origin/main`, labelled `develop`, `origin/develop`, `main`, `origin/main`; else `main` | `develop` if `rev-parse --verify develop` succeeds, else `main` |
| Comparison argument | Trimmed; an argument that trims to empty means "use the default" | Untrimmed |
| XDG root | `<XDG_STATE_HOME>/ava-review` only when the variable is set and absolute, else `<HOME>/.local/state/ava-review` | Not present |
| Common dir | `git rev-parse --path-format=absolute --git-common-dir`, canonicalized through symlinks; dir name is the parent basename when the dir is named `.git`, else its own basename | Not present |
| Git environment | `GIT_DIR`, `GIT_WORK_TREE`, `GIT_INDEX_FILE`, `GIT_OBJECT_DIRECTORY`, `GIT_ALTERNATE_OBJECT_DIRECTORIES`, `GIT_COMMON_DIR`, `GIT_SHALLOW_FILE`, `GIT_PREFIX` cleared for these probes | Inherited |

`ReviewPaths` carries `reviewDir`, `repoKey`, `branchKey`, `scopeKey`,
`branch`, `comparison` (canonical), `scopeSlug`, and `pdfName`
(`<branch-slug>--<scope-slug>-walkthrough.pdf`), matching the helper's
`resolve-dir` output field for field. `ComparisonKey` keeps its variants and
difit arguments, and gains the canonical key and scope parts from
`addressing`. Its commit policy is unchanged.

Modes: every directory the app creates under the XDG root is created with
`0700`, and the review directory and the private directory are set to `0700`
after creation. Every file the app writes there, canonical or private, is
`0600`, including lockfiles and temporary files.

Ports: `port_for` hashes `<repo-key>/<branch-key>/<scope-key>` with 32-bit
FNV-1a into `4500..5000` for difit, and the same key with a `-shell` suffix
for the shell, as the role suffix works today. The control port goes away with
the control endpoint. The free-port fallback is unchanged.

The app resolves `ReviewPaths` once at launch. A branch switch while `dif`
runs does not move the review, which matches today's behavior.

## Storage layout

```text
<reviewDir>/                       canonical, shared with skills and other viewers
├── threads.json, threads.lock
├── viewed.json, viewed.lock
├── guide.json, guide.md, summary.md, test-plan.md
├── walkthrough.md, walkthrough-assets/, pdfs/<pdfName>
└── .difit-wrapper/                viewer-private, 0700, every file 0600
    ├── github.json                registry, offline queues, PR comment content (version 1, private)
    ├── held.json                  message ids held for Send all; removed when empty
    ├── session.json               runtime metadata: pid, difit port, shell port, shell URL, comparison, startedAt
    ├── claude-session             Claude session id for --resume
    └── codex-session              Codex session id for codex resume
```

The app reads canonical files and writes only `threads.json` and
`viewed.json` (and their locks). It never writes `guide.json`, `guide.md`,
`summary.md`, `test-plan.md`, the walkthrough, or its PDF. Nothing outside
`.difit-wrapper/` holds viewer-private state, and no private file has a
consumer contract outside the app.

| Legacy `.difit/` file | M4 |
| --- | --- |
| `<branch>-difit-<scope>.json` transcript | Replaced by `threads.json` (local) and private `github.json` content (PR) |
| `-guide.md`, `-guide.json`, `-summary.md`, `-test-plan.md` | Canonical `guide.md`, `guide.json`, `summary.md`, `test-plan.md` |
| `-reviewed.json` | Replaced by `viewed.json` |
| `-github.json` | Private `github.json` |
| `-held.json` | Private `held.json` |
| `.session-<branch>-<scope>.json` | Private `session.json`, without `comments_file`, `control_port`, or `comparison_update_url` |
| `.claude-session-…`, `.codex-session-…` | Private `claude-session`, `codex-session` |
| `dif.config.json` | Unchanged location |

Legacy notice: when `.difit/` holds a legacy transcript whose name matches
this branch and comparison under the old slug rule, the log pane shows one
line once per launch saying legacy review files were found, are left
untouched, and are not shown. The app never reads their contents.

## Protocol store

### Reads

- A missing file reads as the empty document (`{"version": 1, "threads": []}`
  or `{"version": 1, "files": {}}`) and is not created.
- A file that does not parse, lacks an integer `version`, or fails any v1
  invariant is corrupt. A `version` greater than 1 is newer.
- Corrupt or newer puts that file into read-only mode for the session (see
  [Errors](#errors)). The file is never overwritten.
- Change detection stats the file each tick (mtime and size) and reads it only
  when either changed. A read whose bytes equal the bytes the app last wrote is
  the app's own write.

### Locked writes

Every write to `threads.json` or `viewed.json` follows M1 section 4:

1. Create `<stem>.lock` with `create_new` and mode `0600`, write
   `{"pid": <pid>, "createdAt": "<UTC Z>"}\n`, and `sync_all`.
2. On `AlreadyExists`, sleep 25 ms, growing by 1.25x to at most 50 ms, until
   5.0 s pass. When the lock's mtime is more than 30 s old, remove it once and
   retry. On timeout, fail with the lock path and holder pid. Never remove a
   live lock.
3. Under the lock, re-read the target, apply the change to that fresh copy
   without dropping or reordering unrelated entries, and validate the whole
   document.
4. Write `.<filename>.<pid>.<uuid-hex>.tmp` (`0600`, `create_new`),
   `sync_all`, `rename` over the target, and best-effort `sync_all` the parent
   directory.
5. Release the lock in a drop guard, ignoring `NotFound`.

The lock is held only for the read-modify-write. No HTTP call, GitHub call, or
git command runs while a protocol lock is held.

### Models and serialization

- v1 models are closed (`deny_unknown_fields`). Optional fields
  (`severity`, `anchor.file`, `anchor.start`, `anchor.end`, `anchor.commit`,
  `anchor.snapshot`, `ticket`) are tri-state, so absent, `null`, and a value
  each round-trip as read.
- Thread order, message order, viewed map entries, and guide groups keep their
  order. Keys serialize in the order the M1 schemas and examples list them.
- Output is UTF-8 JSON with 2-space indentation and one trailing newline.
  Non-ASCII stays raw UTF-8. Both this and the helper's `\u` escapes are valid
  M1, so the two writers may produce different bytes for the same content.
- Validation implements every M1 invariant: version gate, unique thread ids,
  globally unique message ids, anchor bounds per kind, safe repo-relative
  paths, RFC 3339 timestamps with a timezone, non-empty trimmed strings,
  content hash forms, unique guide group numbers, and unique guide paths.
  Diagnostics contain the substrings in the fixture expectations file, so the
  same invalid fixtures pass in Python and Rust.
- Timestamps the app generates are UTC with a trailing `Z`. difit's
  millisecond `toISOString()` timestamps are valid M1 and are kept verbatim.

## Threads bridge

### Projection: canonical to difit

Only `state: "open"` threads are projected. PR messages from the private store
are added afterwards (see [GitHub](#github)).

| Canonical | difit |
| --- | --- |
| `thread.id`, `messages[].id` | Same ids |
| `line` anchor `(file, side, start)` | `filePath`, `position { side: "new" for RIGHT, "old" for LEFT, line: start }` |
| `range` anchor | `position.line { start, end }` |
| `file` anchor | `filePath`, first displayed line of that file on the anchor's side, else the other side |
| `diff` anchor | First displayed line of the first guide file present in the diff, else of the first diff file |
| `anchor.snapshot` | `codeSnapshot.content` (omitted when null) |
| Human message whose `author` equals the reviewer handle | `author: "User"` (editable in the browser) |
| Any other message | `author` verbatim |
| `createdAt`, `updatedAt` | Same; the difit thread's `createdAt` and `updatedAt` are the first message's `createdAt` and the latest message `updatedAt` |
| `kind`, `commit`, `category`, `severity`, `outdated`, `authorRole` | Not representable in difit; preserved by id in `threads.json` and served for badges |

The reviewer handle is the existing `DIFF_REVIEW_REVIEWER` value that
`run.sh` resolves from `gh` or `git config user.name`, defaulting to
`reviewer`.

`file` and `diff` placement reads difit's own unfiltered `/api/diff` (the same
query difit made) and is cached per difit diff signature. A `file` or `diff`
thread that cannot be placed, because no candidate file is in the current
diff, is not projected, and the shell sidebar counts it as "not shown in this
diff". `line` and `range` threads are always projected, as today. The
canonical anchor is never rewritten, and any position difit reports for a
projected `file` or `diff` thread is ignored.

### Adoption: difit to canonical

A thread or message that difit holds, that is not a registry id, and that is
new under the reconcile rules is adopted into `threads.json`:

| difit | Canonical |
| --- | --- |
| New thread | `id` kept; `anchor.kind` `line` for a number or `{start, end}` with `start == end`, `range` for `start < end`; `side` from `new`/`old`; `snapshot` from `codeSnapshot.content` (empty becomes `null`); `commit` = full `git rev-parse HEAD` for a base-ref comparison, `null` for `.`, `working`, `staged`; `category: "comment"`; no `severity`; `state: "open"`; `outdated: false` |
| New message, author `User` | `author` = reviewer handle, `authorRole: "human"`, id and timestamps kept |
| New message, any other author | `author` verbatim, `authorRole: "human"` unless the author is a known agent name already used with `authorRole: "agent"` in the same file |
| Body edit on a human message | `body` and `updatedAt` replaced |

The browser can only create `User` messages, so the third row covers only
messages another client posted directly to difit.

### Three-way reconcile

Each tick compares three views of local threads:

- **Base:** the projection last confirmed in a difit snapshot. Seeded from the
  first successful seed and advanced only when a snapshot shows difit holding
  the pushed state.
- **difit:** the snapshot, minus every registry message id, mapped back to
  canonical ids.
- **Canonical:** `threads.json` as last read.

Unplaceable `file` and `diff` threads are left out of all three views until
they can be placed. The stale-save row is checked before the adoption rows.

| Change | Detected as | Applied |
| --- | --- | --- |
| Thread in difit, not in base or canonical | Browser-created thread | Adopt into canonical |
| Message in difit, not in base or canonical | Browser reply | Append to the canonical thread |
| Human body in difit differs from base | Browser edit | Update canonical unless canonical also changed (conflict rule) |
| Thread in base and canonical (open), missing from difit | Browser Resolve | Set canonical `state: "resolved"` |
| Human reply in base and canonical, missing from difit | Browser Delete | Remove the message from canonical and add its id to the session tombstones |
| Agent reply in base and canonical, missing from difit | Browser Delete of an agent reply | Re-project (difit gets it back) |
| Open thread in canonical, not in base | External thread or reopen | Push to difit |
| Message in canonical, not in base | External reply | Push to difit |
| Body in canonical differs from base | External edit | Push to difit unless difit also changed (conflict rule) |
| Thread `resolved` in canonical, open in base | External resolve | Remove from difit |
| Thread or message in base and difit, gone from canonical | External delete | Remove from difit and add the ids to the session tombstones |
| Thread in difit that canonical holds as resolved, or a message id in the session tombstones | Stale browser save | Remove from difit again; never reopen or re-adopt |

The session tombstones are the in-memory set of message ids this session saw
removed from canonical. They keep a stale browser save from resurrecting a
deleted message, the role today's `tombstones` play for PR comments.

Conflict rule: when both sides changed one message's body since base, the
newer `updatedAt` wins, and a tie goes to canonical. This matches difit's own
merge, so the browser and the file converge.

Canonical changes from one tick are applied as one locked read-modify-write
against a fresh read, so a skill's write that landed between the tick's read
and the lock is preserved. A thread the tick wants to append to but that the
fresh read lacks is re-planned on the next tick instead of being recreated.

The difit push is one `POST /api/comments` carrying the snapshot's thread list
with the planned additions, edits, and removals applied, and the snapshot's
`version` as `baseVersion`. When difit moved in the meantime it merges, which
keeps additions and edits but drops removals; base does not advance for a
change difit has not confirmed, so the next tick plans the removal again.

### Seeding and new sessions

- difit starts without `--comment`. The diff still never waits: difit, the
  poller, and the shell start at once.
- On the poller's first successful fetch, it pushes the full projection
  (canonical open threads plus private PR content) merged with whatever difit
  already holds, so a comment typed in the first second is kept and adopted.
- A snapshot with version 0 and no threads, or a version below the last one
  seen, is a new difit comment session (HEAD or base moved, or Refresh diff
  restarted difit). The poller reseeds it with the full projection and skips
  the GitHub pass and the reconcile for that tick, so neither reads the empty
  session as mass deletion. Base resets to the reseeded projection once a
  snapshot confirms it.

### Live external writes

A write by a skill, `ava-review.nvim`, or a hand edit is picked up on the next
tick with no restart: the stat changes, the bytes differ from the app's last
write, and the reconcile pushes the delta to difit, which broadcasts
`commentsChanged` to the open browser. The app never writes the file back
just because it changed, and never rewrites ids, order, or fields it did not
change.

## GitHub

### Private `github.json`

The private file holds what `-github.json` held, plus the PR comment content
that used to live only in the transcript:

```jsonc
{
  "version": 1,
  "comments": { "<difit message id>": { "status": "...", "nodeId": "...", "threadId": "...", "root": true, "url": "...", "body": "...", "error": "...", "removal": "delete" } },
  "queuedViewed": { "src/a.rs": true },
  "queuedSubmit": { "event": "COMMENT", "body": "..." },
  "content": {
    "threads": [ { "id": "<difit thread id>", "filePath": "...", "position": {}, "codeSnapshot": {}, "messages": [] } ],
    "localReplies": [ { "localThreadId": "thr-...", "message": { "id": "...", "body": "...", "author": "...", "createdAt": "...", "updatedAt": "..." } } ]
  }
}
```

- `content.threads` holds PR-only threads in difit's server shape.
  `content.localReplies` holds PR messages that sit inside a local thread,
  linked by the local thread id.
- Each tick after the GitHub pass, the content store is refreshed from the
  snapshot for every registry message id, so a pending PR comment typed
  offline survives a relaunch.
- Projection appends PR-only threads as they are, and inserts each local
  reply into its open local thread in `createdAt` order. A local reply whose
  local thread is resolved or gone is not projected.
- The registry, plan, pull, submit, offline queue, conflict, and branch-step
  behavior is otherwise unchanged. It reads difit snapshots and registry ids
  exactly as today. Only the file location and the content section are new.
- A corrupt private file is moved aside to `github.json.corrupt` with a log
  line, and the session starts with an empty record.

### Mixed threads

- PR messages never enter `threads.json`, so the dispatcher never sees them
  and the skills never read them.
- Removing a local thread in the browser resolves it canonically. Its PR
  messages follow today's plan: a published thread is resolved on GitHub and
  drafts are deleted.
- A reply box inside a PR thread offers only the PR destination
  (`inject/destinations.js`), because a local reply cannot exist in
  `threads.json` without its root. To ask the agent about a PR comment, the
  reviewer starts a new local comment on the line.

## Viewed files

### Canonical bridge

- `viewed.json` is the truth for viewed progress. The shell serves
  `GET /__wrap/viewed.json` with the canonical entries and a revision counter
  that grows on every change the app sees.
- `inject/viewed.js` applies the canonical state to difit's storage: `VIEWED`
  marks the file viewed by difit's own diff hash, and `UNVIEWED`,
  `DISMISSED`, or no entry unmark it. It reloads difit's frame only when no
  comment draft is open, as today. Writes it makes itself are never posted
  back.
- A difit storage change made by the reviewer, including difit's own
  auto-view of generated and deleted files, is posted to
  `POST /__wrap/viewed` as `{ "path": "...", "viewed": true|false }`. The
  route writes `viewed.json` under `viewed.lock`: `VIEWED` with
  `sha256:<hex>` of the raw disk bytes (or `"deleted"` when the file is
  absent), or `UNVIEWED` with `contentHash: null`, both `source: "local"` and a
  fresh `updatedAt`. The path must be a safe repo-relative path.
- `/__wrap/github/viewed` and the GitHub viewed events in `/__wrap/github.json`
  are retired. GitHub state now reaches the browser through `viewed.json`.
  `/__wrap/github.json` keeps `viewed.active` and `viewed.reason` for the PR
  pill.
- External writes (`review_store.py viewed set` or `refresh`, another viewer)
  bump the revision, and the browser re-applies them live.

### Dismissal

At launch and on every settled git-watcher change (the existing 3 s settle),
the app runs the M1 refresh under `viewed.lock`: every `VIEWED` entry with a
non-null `contentHash` that differs from the current disk hash becomes
`DISMISSED` with `source: "local"`, a fresh `updatedAt`, and the prior hash
kept. The log pane gets one line naming how many files changed since viewed.
Hashes use `sha2` over the raw file bytes and are computed before the lock is
taken. Under the lock, only entries that the fresh read still shows as
`VIEWED` with the same stored hash are dismissed.

### GitHub reconciliation

Viewed sync with GitHub still runs only when the comparison is the PR's base
and `HEAD` is the PR head. The private `queuedViewed` map is the pending-local
set and persists across relaunches.

| Event | Behavior |
| --- | --- |
| Local toggle (`POST /__wrap/viewed`) | Write `viewed.json` (`source: "local"`), then queue the path (`true` for VIEWED, `false` for UNVIEWED) unless a lookup found that the branch has no open PR; an unknown PR (offline, not looked up yet) still queues |
| External `source: "local"` change since the last pull | Queue it like a toggle, under the same no-PR rule: `VIEWED` as `true`, `UNVIEWED` as `false` |
| First active pull of a session (promote) | Before applying GitHub state, queue `true` for every `VIEWED`, `source: "local"` entry whose hash matches disk and that GitHub does not report as VIEWED |
| Pull, path queued | Skip it: the queued local change wins and is sent |
| Pull, GitHub `VIEWED`, nothing queued | Write `VIEWED`, `source: "github"`, current disk hash, unless the entry already has that state and hash |
| Pull, GitHub `UNVIEWED`, nothing queued | Write `UNVIEWED`, `contentHash: null`, `source: "github"` when an entry exists with another state; no entry means unviewed already |
| Pull, GitHub `DISMISSED`, nothing queued | Write `DISMISSED`, prior hash kept, `source: "github"`, unless already `DISMISSED` |
| Queue flush | `markFileAsViewed` or `unmarkFileAsViewed` per path, skipping paths GitHub already matches, as today |
| Local or GitHub `DISMISSED` | Never pushed: GitHub computes its own dismissal |

This replaces today's first-pull "GitHub wins outright". A pull that finds
sync blocked keeps the queue, as today.

## Guide, companion artifacts, and badges

- **Readiness:** the review is ready when `guide.json` is valid v1 and
  `guide.md` exists. `threads.json` is not required and is not created at
  launch. `App::note_guide_ready` logs "Diff guide ready" once, as today.
- **TUI:** the Diff guide view renders `<reviewDir>/guide.md` and the Test plan
  view renders `<reviewDir>/test-plan.md`, both re-read on change.
- **`/__wrap/groups.json`:** built from strict v1 `guide.json`, enriched with
  live values. The response is the shell's private contract:

  ```jsonc
  {
    "status": "ok" | "missing" | "invalid" | "newer",
    "message": "present when status is not ok",
    "comparison": "develop",
    "generatedAt": "2026-12-07T12:00:00Z",
    "groups": [ { "n": 1, "kind": "feature", "ticket": null, "name": "...", "orient": "...",
                  "files": [ { "path": "...", "tag": "...", "openThreads": 2, "prThreads": 1,
                               "viewed": "VIEWED" | "DISMISSED" | "UNVIEWED" } ] } ],
    "notShown": 0,
    "progress": { "viewed": 3, "total": 7 }
  }
  ```

  `openThreads` counts open local threads anchored to the file.
  `prThreads` counts PR threads on the file from the private content store.
  `viewed` comes from `viewed.json` (no entry is `UNVIEWED`). `progress`
  counts reviewable files, meaning files outside groups whose `kind` is
  `generated`, and `notShown` counts open `file` and `diff` threads that
  could not be placed in the current diff.
- **Per-group `/api/diff` filtering** keeps using the guide's file sets.
- **`/__wrap/diff-summary.md`** serves `<reviewDir>/summary.md`, and
  **`/__wrap/test-plan.md`** serves `<reviewDir>/test-plan.md`.
- **Walkthrough:** `GET /__wrap/walkthrough` serves `pdfs/<pdfName>` as
  `application/pdf` when present, else `walkthrough.md` as `text/markdown`,
  else `404`, always `Cache-Control: no-store`. The shell shows a Walkthrough
  link only when one exists. The TUI gets no new tab.
- **Thread badges:** `GET /__wrap/threads-meta.json` maps each projected local
  thread id to `{ category, severity, outdated }`, and
  `inject/destinations.js` sets `data-dif-category`, `data-dif-severity`, and
  `data-dif-outdated` on matching `#comment-thread-<id>` elements, the same
  attribute mechanism the PR restyling uses.
- The app never writes guide files. A missing, invalid, or newer `guide.json`
  fails soft with a sidebar notice and no group filtering.

## Dispatch and prompts

### Dispatch from canonical state

- A candidate is an open local thread whose last message has
  `authorRole: "human"`, keyed by that last message id. PR messages are never
  candidates.
- Launch baseline, held restore, Bulk and Eager modes, Send all, and Send one
  now keep today's behavior, keyed by message id. Held ids live in the private
  `held.json`.
- `PendingComment` gains the thread id. Its location label comes from the
  canonical anchor: `L<start>`, `L<start>-<end>`, `file`, or `diff`.

### Prompt targeting

Every action prompt names the M3 skill with the agent's native syntax and an
explicit canonical comparison, even for a bare `dif`, so the skill resolves the
same review directory as the app. No prompt names a session file, port, POST,
URL, or `/diff-review`.

| Trigger | Claude Code | Codex |
| --- | --- | --- |
| Start-review modal, Prepare | `/review-prep <comparison>` | `$review-prep <comparison>` |
| Start-review modal, Critique; palette "Critique the diff" | `/review-critique <comparison>` | `$review-critique <comparison>` |
| `Ctrl+G` and the shell's Regenerate button | `/review-prep guide <comparison>` | `$review-prep guide <comparison>` |
| One comment (Eager, Send one now) | `/review-respond Comparison: <comparison>. Handle only thread <id>.` followed by the location and quoted body | Same text with `$review-respond` |
| Send all | `/review-respond Comparison: <comparison>. Handle only threads <id>, <id>.` followed by the numbered locations and quoted bodies | Same text with `$review-respond` |
| `Ctrl+N` new session orientation | Plain text naming the review-prep, review-critique, and review-respond skills and the comparison, with no invocation syntax, so it orients without starting work | Same |

Codex syntax was verified against the installed Codex CLI 0.174.0, whose help
text says "Type `$` to mention a skill inline". Its composer opens a mention
list on `$`, so the plan includes a manual check that an injected prompt
submits with the skill resolved. The space after the skill name closes the
list before the delayed submit key.

### Start-review modal and palette

- The modal (`tui/start_review/`) offers **Prepare**, **Critique**, and
  **Not now**. Nothing is typed unless the reviewer picks Prepare or Critique.
  "A launch never starts a review" still holds.
- The palette gains "Critique the diff" with no direct key, so it needs no
  `shortcut_for` arm.
- The conflicts prompt is unchanged.

### Removed legacy coordination

The app stops writing `.difit/.session-*.json`, removes the
`POST /comparison` control endpoint (`tui/control.rs`) and its
`comparison_update_url`, and removes code reachable only from that retarget
path. Runtime metadata goes only to private `session.json`.

## Errors

| Condition | Behavior |
| --- | --- |
| Review directory cannot be created | difit and the shell still start; a red log line names the path and error; the bridge, viewed writes, and private files are disabled for the session |
| `threads.json` corrupt or newer | Read-only for threads: never written, external changes not pushed, browser changes kept in difit only, dispatch paused; a shell and log notice says to fix the file or upgrade `dif` |
| `viewed.json` corrupt or newer | Read-only for viewed: toggles not saved, dismissal and GitHub viewed writes paused, notice shown |
| Lock timeout | The tick's change is retried next tick; after 5 consecutive timeouts on one file, one log line names the lock path and holder pid |
| difit `POST /api/comments` fails | Base does not advance; retried next tick |
| difit unreachable | Ticks skip, as today |
| Unsafe path in a viewed request | `400`, nothing written |
| `guide.json` missing, invalid, or newer | Soft: sidebar notice, no group filtering, no badges for groups |
| Private `github.json` corrupt | Moved aside to `github.json.corrupt`, logged, empty record |
| Validation fails on a planned canonical write | Nothing written; the offending difit change is logged once and not retried until difit changes it |

## Testing

All work follows red/green TDD: a failing test first, then the smallest code
that passes. Functions stay at or under 45 lines, Rust files under 400 lines,
and no `unsafe`.

1. **App-local conformance fixtures.** Byte copies of the protocol `fixtures/`
   tree live under `apps/difit-wrapper/tests/fixtures/review-protocol/`
   (`paths.json`, `invalid_expectations.json`, and every
   `threads`/`viewed`/`guide` valid and invalid file), with a short README
   naming them as copies of the review protocol v1 conformance fixtures. No
   file in the app names the protocol package path.
2. **Addressing.** Every `slugifyCases`, `originUrlCases`, and
   `reviewPathCases` vector, plus git-backed temp-repo tests for the default
   comparison order, `symbolic-ref` branch naming, a 12-character detached
   name, `detached-unborn`, `_local` keys shared across linked worktrees, a
   symlinked common dir, trimmed and empty comparisons, and the cleared `GIT_*`
   environment.
3. **Schemas.** Every valid fixture parses and validates. Every invalid fixture
   fails with its expected substring. Round trips preserve absent versus `null`
   and order.
4. **Lock and atomic writes.** Contention timeout (injectable timeout), stale
   eviction via `File::set_modified`, holder pid in the timeout message, `0600`
   files and `0700` directories, no leftover temporary files, refusal to write
   corrupt or newer files, and a multi-process test that re-executes the test
   binary as N writers appending K threads each under the lock and asserts
   N times K threads with no loss.
5. **Bridge (pure).** Table tests for every reconcile row, the conflict rule,
   stale saves, registry exclusion, `file` and `diff` placement, the `User`
   author mapping, adoption defaults (including `commit` by comparison), and
   read-only mode.
6. **Live difit (skip without difit).** Seeding keeps distinct thread and
   message ids; an external `threads.json` write (through the app's store and
   through a raw atomic replace) appears in difit while a concurrent browser
   save is kept; a browser save posted with `baseVersion` lands in
   `threads.json` with `category`, `severity`, `commit`, and ids preserved; a
   browser Resolve sets `resolved`; a new difit session is reseeded.
7. **Viewed.** SHA-256 vectors, dismissal transitions, the viewed routes,
   unsafe path rejection, and pure GitHub reconciliation cases (queued skip,
   pull writes per state, promote, external enqueue, `DISMISSED` never
   pushed).
8. **Guide and badges.** Strict parsing of the guide fixtures, status values,
   badge counts, progress excluding generated groups, `notShown`, and the
   walkthrough route's PDF, markdown, and missing cases.
9. **Prompts.** Exact text per agent and trigger, explicit comparison for a
   bare launch, thread ids in respond prompts, and none of `/diff-review`,
   `session`, `POST`, `port`, or `http` in any prompt.
10. **No `.difit` writes.** A launch-surface test asserts the app creates or
    writes nothing under the repo's `.difit/` except the config command's own
    file.
11. **Decoupling guard.** `tests/decoupling_guard.rs` is unchanged and passes.

## Docs contract

The same task that changes behavior updates its doc, per the app's
`AGENTS.md` table.

| Doc | Update |
| --- | --- |
| `AGENTS.md` (and its `CLAUDE.md` symlink) | Review workflow boundary: canonical XDG files, the M3 skills, the private directory, Prepare/Critique modal, `threads.json` as a two-way channel through the reconciler; the house rule becomes "never alter a human message except to record the reviewer's own browser edit or delete" |
| `README.md` | How it works, skills relationship |
| `docs/architecture.md` | Module map, data flow, threads, the `sha2` justification |
| `docs/data-model.md` | Canonical files, private layout and `github.json` shape, projection and adoption tables, addressing and ports |
| `docs/integrations.md` | difit endpoints used (`POST /api/comments`, `/api/comments-json`, `/api/diff`), seeding and reseeding, reconcile, viewed bridge and GitHub reconciliation, prompts, removed control endpoint |
| `docs/features.md` | Modal choices, critique palette action, walkthrough link, badges, PR-only reply boxes in PR threads |
| `docs/web-shell.md` | `groups.json` shape, viewed routes, walkthrough route, threads-meta |
| `docs/keybindings.md` | `Ctrl+G` target text |
| `docs/testing.md` | Fixtures, lock, bridge, live tests |
| `docs/config.md` | Config location unchanged, private session ids |

No doc in the app names the protocol package path, and no M3 skill or
protocol file changes.

## Implementation plan framing

One plan, `docs/superpowers/plans/2026-12-07-difit-wrapper-m4.md`, with
tasks in this dependency order. Each task builds, keeps `cargo test` green,
and updates its docs.

1. Fixture copies and `protocol::addressing` with conformance tests (unused by
   the app yet).
2. `protocol` store: locks, atomic writes, models, validation, serialization,
   multi-process tests.
3. `viewer_state`, the GitHub content store, and `bridge` projection,
   adoption, and reconcile, all pure or unused, fully tested.
4. The cutover, in one task so no intermediate state loses comments:
   `ReviewPaths` drives every path; private runtime, session, held, and
   `github.json` (registry and content) are in use; canonical guide, summary,
   and test plan readers; the readiness rule; the legacy notice; removal of the
   transcript, session metadata, and control endpoint; `bridge::sync` wired
   into the poller with seeding, reseeding, and live tests. The plan may split
   it into steps, but it lands as one green task.
5. Canonical dispatch and per-agent prompts, the modal's three choices, the
   critique palette action, and `Ctrl+G`.
6. Mixed-thread rules and PR-only reply boxes.
7. `sha2`, the viewed bridge, routes, and dismissal.
8. Viewed GitHub reconciliation.
9. Guide badges, `groups.json`, threads-meta, thread badges, and the
   walkthrough link.
10. Docs sweep and final verification.

## Verification and finishing

Run per task as relevant, and all of them before final review:

```sh
cd apps/difit-wrapper
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
cargo build --release
sh -n run.sh
sh run.sh --help
```

From the repository root:

```sh
pnpm lint
pnpm type-check
pnpm test:review-skills
pnpm format
diff -r -x README.md agent-skills/public-skills/review-protocol/fixtures apps/difit-wrapper/tests/fixtures/review-protocol
git grep -n "agent-skills" -- apps/difit-wrapper
git grep -n "difit-wrapper" -- agent-skills ':!agent-skills/public-skills/skills/diff-review'
git diff --stat ae44e2cb5c9d0da340800f7d84cd78fba37789e9 -- agent-skills
```

- `pnpm format` must leave no diff on the changed files.
- The fixture `diff -r` must print nothing.
- The first `git grep` may match only the forbidden-pattern lines of the
  unchanged `tests/decoupling_guard.rs`. The second must be empty: only the
  legacy `diff-review` skill, retired in M6, may name the app.
- The final `git diff --stat` must be empty: M4 changes nothing under
  `agent-skills`.
- Manual acceptance: launch on a branch with an open PR, prepare through the
  modal, add a browser comment, reply with `review-respond`, run
  `review_store.py threads create` from another shell and watch it appear, mark
  files viewed, edit one and watch it dismiss, and check the Codex `$` prompt
  submission.

Finishing, in order: resolve loose ends; run `/avandar-code-review` across the
branch and fix every finding; run the Super Wrapper final branch review from
base `ae44e2cb5c9d0da340800f7d84cd78fba37789e9`; produce the independent
walkthrough and save its markdown as
`docs/code-walkthroughs/2026-12-07_m4-difit-wrapper.md`, keeping the PDF out of
Git; then make a clean local commit on `feat/difit-wrapper-m4` only when
authorized. Never push, merge, open a PR, or run a Supabase command. No em
dashes in code, comments, docs, or commit messages.

## Acceptance criteria

- The app resolves the same `reviewDir`, `pdfName`, and keys as
  `review_store.py resolve-dir` for every `paths.json` vector and the
  git-backed cases, with M1 modes.
- Every write to `threads.json` and `viewed.json` takes the M1 lock and is
  atomic. No write loses a concurrent external change in the multi-process
  and live tests.
- Browser comments, replies, edits, deletes, and resolves land in
  `threads.json` as v1 local threads with canonical metadata and IDs
  preserved. Skill and viewer writes appear in the browser live.
- No PR comment appears in `threads.json`. PR content, queues, held ids, LLM
  session ids, and runtime metadata live only under `.difit-wrapper/`.
- `viewed.json` drives difit's viewed marks, dismisses changed files by
  SHA-256, and reconciles with GitHub through pending-local, pull, and
  promote.
- The shell renders strict v1 `guide.json` groups with live thread and viewed
  badges, the summary, the test plan, and a walkthrough link.
- Prompts target `review-prep`, `review-critique`, and `review-respond` with
  native syntax, explicit comparisons, and thread IDs. No legacy session, POST,
  port, or URL text remains.
- The app neither reads nor writes `.difit/` review state, the decoupling
  guard is unchanged, and nothing under `agent-skills` changes.

## Known gaps and risks

- **No re-anchoring.** Threads stay on their recorded lines after code moves.
  `outdated` shows only when a skill or another viewer sets it.
- **In-progress legacy reviews are not carried over.** A `.difit` transcript
  stays on disk, unshown, until M6 cleans it up.
- **Removals can lag a tick.** A removal pushed while the browser saves is
  merged away by difit and planned again on the next tick.
- **Projection of `file` and `diff` threads is approximate.** They render on
  the first displayed line, so the badge, not the position, carries the
  meaning.
- **Live difit tests skip in CI.** The CI `difit-wrapper` job installs no
  Node packages. Adding `pnpm install` to that job is a follow-up outside the
  app.
- **Codex mention list.** The `$` mention list could swallow the delayed
  submit key. The manual acceptance check covers it.
- **A crash between a browser edit and the next tick loses that edit.** difit
  holds it in memory, and the poller writes within about one second.
- **Raw UTF-8 versus `\u` escapes.** The app and the helper may serialize the
  same non-ASCII content differently. Both are valid M1.
- **Two `dif` instances on one review** contend on the private files, as they
  do on `.difit` today. Canonical files stay safe under the M1 lock.
