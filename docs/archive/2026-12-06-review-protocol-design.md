# Standardized Review Protocol and Artifact Store (Milestone 1 Design)

## Intent

Decouple code-review agent skills from both the browser-based difit wrapper and
the Neovim review plugin (`ava-review.nvim`) by defining one tool-agnostic,
versioned on-disk review protocol under `$XDG_STATE_HOME/ava-review/`.

Skills read and write only canonical protocol files using a zero-dependency
Python helper (`review_store.py`) and know nothing about any viewer binary,
HTTP port, Unix socket, or GitHub sync registry. Any viewer watches and adapts
those same files into its own live UI, making local comments, agent findings,
replies, viewed marks, and review documentation interchangeable across tools.

## Roadmap context

This specification covers **Milestone 1** of a six-milestone decoupling effort:

| Milestone | Scope |
| --- | --- |
| **M1 (this spec)** | Canonical XDG directory layout, addressing rules, versioned JSON schemas (`threads.json`, `viewed.json`, `guide.json`), lockfile concurrency contract, commit policy, conformance fixtures, and `review_store.py` helper under `agent-skills/public-skills/review-protocol/`. |
| M2 | Lift-and-shift `scripts/dif` into `apps/difit-wrapper` with repo lint/workspace/CI wiring and zero upward references into `agent-skills/`. |
| M3 | Split monolithic `/diff-review` into three tool-agnostic public skills: walkthrough/diff-prep, reviewer-voice critique, and engineer-voice respond. |
| M4 | Adapt `apps/difit-wrapper` to the M1 schemas, XDG layout, and M3 skills. |
| M5 | Adapt `AvandarLabs/ava-review.nvim` to the M1 schemas, XDG layout, and M3 skills. |
| M6 | Optional companion artifact UI in `ava-review.nvim`, legacy `/diff-review` retirement, and `.difit/` cleanup. |

## Goals

- Define one deterministic, offline-safe XDG path addressing scheme derived
  solely from Git repository state and comparison scope.
- Standardize versioned (`version: 1`) Draft 2020-12 JSON Schemas for
  `threads.json`, `viewed.json`, and `guide.json`, plus canonical paths for
  markdown and PDF companion artifacts.
- Keep `threads.json` strictly local-only so GitHub PR comments and sync
  registries remain viewer-private and invisible to skills.
- Keep `viewed.json` aligned with GitHub's three-state model (`VIEWED`,
  `UNVIEWED`, `DISMISSED`) and file content hashes so viewed progress stays
  interchangeable across viewers both offline and during GitHub PR sync.
- Define one lockfile and atomic-write concurrency protocol so skills and live
  viewers never corrupt or clobber concurrent writes.
- Standardize the comparison-scope vocabulary and respond-skill commit/staging
  policy.
- Ship language-neutral conformance fixtures and a pure Python 3 stdlib helper
  (`review_store.py`) with unit tests so skills, `apps/difit-wrapper`, and
  `ava-review.nvim` validate against the exact same rules.

## Non-goals

- M1 does not move `scripts/dif` to `apps/difit-wrapper` (M2).
- M1 does not create or edit the three split skills or remove `/diff-review`
  (M3 and M6).
- M1 does not modify `apps/difit-wrapper` or `ava-review.nvim` Rust code (M4
  and M5).
- M1 does not define a compiled Rust CLI or Node package; skills remain
  zero-dependency for `npx skills add` installs. (A future milestone may share
  `ava-review.nvim`'s Rust `review-model` / `review-store-fs` crates directly
  with `apps/difit-wrapper` via Cargo.)
- M1 does not standardize viewer-private runtime state (GitHub sync queues,
  `promotedTo`, PTY dispatch/held queues, `rounds.jsonl`, ports, PIDs, Unix
  sockets, LLM session IDs, or UI preferences).

## Package location and licensing

All Milestone 1 deliverables live under `agent-skills/public-skills/review-protocol/`,
covered by `agent-skills/public-skills/LICENSE` (MIT):

```text
agent-skills/public-skills/review-protocol/
├── SPEC.md                          # Normative human-readable protocol spec
├── schemas/
│   ├── threads.schema.json          # JSON Schema Draft 2020-12 (version 1)
│   ├── viewed.schema.json           # JSON Schema Draft 2020-12 (version 1)
│   └── guide.schema.json            # JSON Schema Draft 2020-12 (version 1)
├── fixtures/
│   ├── paths.json                   # Deterministic repo-key, slug, hash8, and XDG vectors
│   ├── threads/
│   │   ├── valid/*.json
│   │   └── invalid/*.json
│   ├── viewed/
│   │   ├── valid/*.json
│   │   └── invalid/*.json
│   └── guide/
│       ├── valid/*.json
│       └── invalid/*.json
└── tools/
    ├── review_store.py              # Zero-dependency Python 3.10+ CLI & library
    └── test_review_store.py         # unittest suite covering all fixtures and concurrency
```

Because `npx skills add` installs each skill folder independently, Milestone 3
skills vendor `review_store.py` (or reference a synced copy inside each skill)
guarded by an automated drift test comparing vendored copies against
`agent-skills/public-skills/review-protocol/tools/review_store.py`.

`SPEC.md`, the JSON Schemas, the fixtures, and `review_store.py` must contain
**zero** references to `difit`, `dif`, `jpr`, `jpr-review`, or
`ava-review.nvim`.

## Storage root and deterministic addressing

### 1. XDG state root

The canonical root directory is:

- `<XDG_STATE_HOME>/ava-review` when the `XDG_STATE_HOME` environment variable
  is set and is an absolute path;
- `<HOME>/.local/state/ava-review` otherwise.

This follows the XDG Base Directory Specification and matches how existing
Rust review state tools resolve state directories. Directories created under
this root use mode `0700`; JSON state files and lockfiles use mode `0600`.

### 2. Repository key (`<repo-key>`)

Given a repository root resolved via `git rev-parse --show-toplevel`:

1. Read `git remote get-url origin`.
2. Attempt to parse `(owner, repo)` from the remote URL:
   - Supported forms:
     - SCP-like SSH: `[user@]host:owner/repo[.git][/]`
     - URL with scheme (`ssh://`, `https://`, `http://`, `git://`):
       `<scheme>://[user@]host[:port]/owner/repo[.git][/]`
   - Strip a single trailing `/` if present, then strip a single trailing `.git`
     (case-insensitive).
   - Require exactly two path segments (`owner` and `repo`), each non-empty,
     not `.` or `..`, containing no `/` or `\`, and containing only ASCII
     printable non-whitespace characters.
   - Lowercase both segments (`A-Z` to `a-z`) so `AvandarLabs/avandar` and
     `avandarlabs/avandar` always resolve to the same directory regardless of
     remote URL casing.
   - Result: `<owner>/<repo>` (two directory levels under the XDG root).
3. If `origin` is absent or does not parse into a two-segment `(owner, repo)`
   pair (for example a local-only repository, a file-path remote, or a
   multi-level nested namespace):
   - Resolve the canonical common Git directory via
     `git rev-parse --path-format=absolute --git-common-dir` (resolved through
     symlinks) so linked Git worktrees of the same local repository share one
     `<repo-key>`.
   - Derive `dir_name` from the parent directory basename of that common `.git`
     directory (or the common directory's own basename for a bare repository).
   - Compute `dir_slug = slugify(dir_name, max_len=32, fallback="repo")`.
   - Compute `root_hash = fnv1a_32_hex(UTF8(canonical_common_dir))`.
   - Result: `_local/<dir_slug>-<root_hash>`.

Host names are intentionally omitted from `<owner>/<repo>` so GitHub SSH,
HTTPS, and forge API lookups produce identical keys.

### 3. Slugification and FNV-1a hashing

Every implementation (Python and Rust) must follow these exact byte-level
algorithms, verified by `fixtures/paths.json`:

- **`slugify(value, max_len, fallback)`:**
  1. Iterate over Unicode scalar values of `value`.
  2. Convert ASCII uppercase `A`-`Z` to `a`-`z`.
  3. If the character is ASCII alphanumeric (`a`-`z`, `0`-`9`), append it to the
     output and mark `prev_dash = false`.
  4. Otherwise, if `prev_dash` is false and output is non-empty, append `-` and
     mark `prev_dash = true`.
  5. Trim any trailing `-`.
  6. Truncate to at most `max_len` ASCII bytes, then trim any trailing `-`
     exposed by truncation.
  7. If the result is empty, return `fallback`.
- **`fnv1a_32_hex(bytes)`:**
  - 32-bit FNV-1a (`offset_basis = 0x811c9dc5`, `prime = 0x01000193`,
    `hash = ((hash ^ byte) * prime) & 0xffffffff` for each byte), formatted as
    8 lowercase zero-padded hexadecimal characters (`{:08x}`).

### 4. Comparison scope vocabulary

| Input comparison | Canonical scope key | Scope directory name | Diff semantics |
| --- | --- | --- | --- |
| `.` | `.` | `dot` | Staged + unstaged + untracked changes against `HEAD` (`git diff HEAD` plus untracked). |
| `working` | `working` | `working` | Unstaged + untracked changes against index (`git diff` plus untracked). |
| `staged` | `staged` | `staged` | Staged changes only (`git diff --staged`). |
| `<base-ref>` (any other non-empty string) | `<base-ref>` (trimmed verbatim) | `at-<slugify(base-ref, 37, "diff")>-<scope-hash8>` | Merge-base three-dot diff (`git diff <base-ref>...HEAD`, plus live working-tree edits in viewers that overlay disk edits). |

When no comparison argument is supplied, resolve the default base ref in this
order:

1. `develop` if `git rev-parse --verify --quiet refs/heads/develop` exits 0;
2. `origin/develop` if `git rev-parse --verify --quiet refs/remotes/origin/develop` exits 0;
3. `main` if `git rev-parse --verify --quiet refs/heads/main` exits 0;
4. `origin/main` if `git rev-parse --verify --quiet refs/remotes/origin/main` exits 0;
5. fallback literal `"main"`.

### 5. Branch key, scope key, and full directory path

1. Resolve `branch`:
   - `git symbolic-ref --quiet --short HEAD` when on a branch;
   - `detached-<short-sha>` (using `git rev-parse --short=12 HEAD`, or
     `detached-unborn` on an unborn detached repo) when `HEAD` is detached.
2. Compute the branch directory name (`<branch-key>`):
   - `branch_slug = slugify(branch, max_len=40, fallback="branch")`.
   - `branch_hash8 = fnv1a_32_hex(UTF8(branch))`.
   - `branch_key = "<branch-slug>-<branch-hash8>"`.
3. Compute the scope directory name (`<scope-key>`):
   - `.` -> `dot`
   - `working` -> `working`
   - `staged` -> `staged`
   - `<base-ref>` -> `at-<slugify(base-ref, max_len=37, fallback="diff")>-<fnv1a_32_hex(UTF8(canonical_scope_key))>`
4. Full review directory:
   `<xdg-state-root>/<repo-key>/<branch-key>/<scope-key>/`.

Separating `<branch-key>` and `<scope-key>` into two directory levels prevents
case and punctuation collisions on both branch names (`feat/Auth` vs
`feat/auth`) and base refs (`release/1.0` vs `release-1-0`), keeps paths
human-readable, and lets `cleanup` match live `refs/heads/*` branches to exact
`<branch-key>` directories without extra metadata files or heuristics.

### 6. Directory layout inside `<branch-key>/<scope-key>/`

```text
<xdg-state-root>/<repo-key>/<branch-key>/<scope-key>/
├── threads.json                                     # Canonical local threads (version 1)
├── threads.lock                                     # Ephemeral exclusive advisory lock
├── viewed.json                                      # Canonical file viewed state (version 1)
├── viewed.lock                                      # Ephemeral exclusive advisory lock
├── guide.json                                       # Structured diff guide (version 1)
├── guide.md                                         # Rendered markdown diff guide
├── summary.md                                       # High-level summary (<= 3 bullets)
├── test-plan.md                                     # Numbered manual test plan
├── walkthrough.md                                   # As-built code walkthrough
├── walkthrough-assets/                              # Walkthrough images (relative links)
├── pdfs/
│   └── <branch-slug>--<scope-slug>-walkthrough.pdf  # Compact rendered PDF
└── .<viewer-name>/                                  # Reserved viewer-private subdirectories
```

For the PDF filename, `<scope-slug>` is `dot`, `working`, `staged`, or
`at-<slugify(base-ref, max_len=37, fallback="diff")>` (without the hash suffix
so downloaded or shared PDFs stay clean and readable).

#### Viewer-private reservation rule

- Any dot-prefixed subdirectory inside `<branch-key>/<scope-key>/` (or directly
  under `<xdg-state-root>/` or `<repo-key>/`, such as
  `<xdg-state-root>/.<viewer-name>/`) is reserved for viewer-private runtime
  state (GitHub PR sync registries, offline GitHub mutation queues,
  `promotedTo` links, PTY dispatch/held queues, `rounds.jsonl`, HTTP ports,
  PIDs, Unix sockets, LLM session IDs, collapsed UI state).
- Tool-agnostic skills and `review_store.py` (except whole-branch directory
  cleanup for deleted branches) must never read, write, or depend on any
  dot-prefixed subdirectory.

## Common JSON contract rules

Every protocol JSON file (`threads.json`, `viewed.json`, `guide.json`) obeys
these shared rules:

1. **Versioned envelope:** Every file is a JSON object with required integer
   `"version": 1`.
   - Missing or non-integer `version`: reject as corrupt.
   - `version > 1`: refuse to parse and refuse to overwrite, with an error
     instructing the user to upgrade the tool or skill. Never silently drop
     unknown fields from a newer format.
   - `version < 1`: reject as unsupported.
2. **Closed v1 objects:** Schema objects use `additionalProperties: false` for
   version 1 so typos fail validation loudly. Future additions bump `version`.
3. **Safe repo-relative paths:** Every `file` or `path` field referencing a
   repository file must be a non-empty POSIX relative string containing no `\`,
   NUL (`\x00`), `\r`, or `\n`, must not start or end with `/`, and must have
   no path segment equal to `""`, `"."`, `".."`, or `".git"` (case-insensitive).
4. **Timestamps:** Every `createdAt`, `updatedAt`, and `generatedAt` field is
   an ISO-8601 / RFC 3339 timestamp with explicit timezone (`Z` or `±HH:MM`).
   Canonical writers emit UTC with trailing `Z` (for example
   `2026-12-06T12:00:00Z`).
5. **Serialization:** UTF-8 pretty-printed JSON (2-space indent) ending with a
   single trailing newline (`\n`).

## Schema 1: `threads.json`

Stores **local review threads only**. GitHub PR comments never appear in
`threads.json`; each viewer manages GitHub PR comments in its private state and
merges them with `threads.json` only in its UI layer.

### Structure

```json
{
  "version": 1,
  "threads": [
    {
      "id": "thr-0193a8f2c1b0",
      "anchor": {
        "kind": "range",
        "file": "src/lib/parser.ts",
        "side": "RIGHT",
        "start": 42,
        "end": 48,
        "commit": "194f6de1e0a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6",
        "snapshot": "export function parseRow(input: string) {\n  return input.trim();\n}"
      },
      "state": "open",
      "outdated": false,
      "category": "finding",
      "severity": "high",
      "messages": [
        {
          "id": "msg-0193a8f2c1b1",
          "author": "claude",
          "authorRole": "agent",
          "body": "Unvalidated length prefix can allocate unbounded memory.",
          "createdAt": "2026-12-06T12:00:00Z",
          "updatedAt": "2026-12-06T12:00:00Z"
        },
        {
          "id": "msg-0193a8f2c1b2",
          "author": "jpsyx",
          "authorRole": "human",
          "body": "Good catch, cap it at 64 KiB and add a test.",
          "createdAt": "2026-12-06T12:05:00Z",
          "updatedAt": "2026-12-06T12:05:00Z"
        }
      ]
    }
  ]
}
```

### Field rules and invariants

| Entity | Field | Type / Values | Required | Rules |
| --- | --- | --- | --- | --- |
| Root | `version` | `1` | Yes | Format version gate. |
| Root | `threads` | `Thread[]` | Yes | May be `[]` for an empty review. |
| Thread | `id` | `string` | Yes | Non-empty trimmed string, unique across `threads[]`. Opaque and stable: writers never rewrite existing thread IDs. |
| Thread | `anchor` | `Anchor` | Yes | Attachment point in the diff (see below). |
| Thread | `state` | `"open" \| "resolved"` | Yes | Whether the thread still needs attention. |
| Thread | `outdated` | `boolean` | Yes | `true` when anchored lines disappeared or failed re-anchoring after edits. |
| Thread | `category` | `"comment" \| "finding" \| "explainer"` | Yes | `"comment"` = human question/request; `"finding"` = reviewer-voice critique; `"explainer"` = author-voice code explanation. |
| Thread | `severity` | `"critical" \| "high" \| "medium" \| "low" \| "nit" \| null` | No | Optional; omitted or `null` when not applicable. Typically set on `"finding"` threads. |
| Thread | `messages` | `Message[]` | Yes | Non-empty array in chronological append order. `messages[0]` is the thread root; `messages[1..]` are replies. |
| Message | `id` | `string` | Yes | Non-empty trimmed string, unique across **all** messages in **all** threads in the file. |
| Message | `author` | `string` | Yes | Non-empty display handle or agent name (e.g. `"jpsyx"`, `"claude"`, `"codex"`, `"gemini"`). Never hardcoded to one agent. |
| Message | `authorRole` | `"human" \| "agent"` | Yes | Explicit role separating reviewer input from agent output. |
| Message | `body` | `string` | Yes | Non-empty Markdown string (must contain non-whitespace characters). |
| Message | `createdAt` | ISO-8601 UTC string | Yes | Immutable creation time. |
| Message | `updatedAt` | ISO-8601 UTC string | Yes | Creation time or last edit time. |

### `Anchor` invariants

| `anchor.kind` | `file` | `side` | `start` | `end` |
| --- | --- | --- | --- | --- |
| `"line"` | Required safe repo-relative path | `"LEFT" \| "RIGHT"` | Integer `>= 1` | Integer `== start` |
| `"range"` | Required safe repo-relative path | `"LEFT" \| "RIGHT"` | Integer `>= 1` | Integer `> start` |
| `"file"` | Required safe repo-relative path | `"LEFT" \| "RIGHT"` (default `"RIGHT"`) | `null` (or omitted) | `null` (or omitted) |
| `"diff"` | `null` (or omitted) | `"LEFT" \| "RIGHT"` (default `"RIGHT"`) | `null` (or omitted) | `null` (or omitted) |

Optional `anchor` fields:

- `commit`: `null` (or omitted) or a 40- or 64-character lowercase hexadecimal
  Git commit OID indicating the revision the line numbers came from.
- `snapshot`: `null` (or omitted) or a UTF-8 string holding the anchored source
  code lines for live re-anchoring as files change.

When creating a `"range"` anchor with `start == end`, `review_store.py`
normalizes it to `kind: "line"`. If `start > end`, validation rejects it.

### Derived states (not stored in `threads.json`)

- **Needs agent response:** `thread.state == "open"` AND
  `thread.messages[-1].authorRole == "human"`.
- **Answered:** `thread.messages[-1].authorRole == "agent"`.
- **Viewer dispatch/hold status:** Whether a human message is held for bulk
  send or has already been pasted into a terminal in round `N` is strictly
  viewer-private state (stored under `.<viewer-name>/`).

## Schema 2: `viewed.json`

Stores canonical per-file viewed/dismissed progress so both viewers stay
interchangeable offline and reconcile cleanly with GitHub PR viewed state when
linked to a pull request.

### Structure

```json
{
  "version": 1,
  "files": {
    "src/lib/parser.ts": {
      "state": "VIEWED",
      "contentHash": "sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
      "updatedAt": "2026-12-06T12:10:00Z",
      "source": "local"
    },
    "src/lib/legacy.ts": {
      "state": "DISMISSED",
      "contentHash": "sha256:4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a",
      "updatedAt": "2026-12-06T12:14:00Z",
      "source": "github"
    }
  }
}
```

### Field rules and sync semantics

- `files`: JSON object mapping safe repo-relative path strings to `ViewedEntry`
  objects. Files absent from `files` are implicitly `UNVIEWED`.
- `state`: `"VIEWED" | "UNVIEWED" | "DISMISSED"`, matching GitHub GraphQL's
  `FileViewedState` enum verbatim.
- `contentHash`: `null`, `"deleted"`, or `"sha256:<64-lowercase-hex>"`,
  computed over the raw working-tree file bytes on disk (or `"deleted"` when
  the file is absent on disk) at the moment the file was marked `VIEWED`.
- `updatedAt`: ISO-8601 UTC timestamp of the last state transition.
- `source`: `"local" | "github"`, recording whether the latest state came from
  a local action or a GitHub pull.
- **Local auto-dismissal rule:** Whenever `entry.state == "VIEWED"` and
  `entry.contentHash` is non-null and differs from the file's current disk hash
  (`sha256:<hex>` or `"deleted"`), a viewer or `review_store.py viewed refresh`
  transitions `state` to `"DISMISSED"`, updates `updatedAt`, sets
  `source: "local"`, and retains the prior `contentHash` until re-marked
  `VIEWED`.
- **Viewer GitHub reconciliation contract (for M4 and M5):**
  - Local toggle in either viewer writes `viewed.json` (`source: "local"`) under
    `viewed.lock` and enqueues the mutation in that viewer's private GitHub
    queue when linked to a PR.
  - On GitHub pull, for every file with no pending unsynced local mutation in
    that viewer's private queue, GitHub's `VIEWED` / `UNVIEWED` / `DISMISSED`
    state updates `viewed.json` (`source: "github"`, populating current disk
    `contentHash` when `VIEWED`).
  - When opening an existing local review in a second viewer or linking a local
    branch to a PR later, any `VIEWED` entry with `source: "local"` whose
    `contentHash` still matches disk is preserved and promoted to GitHub on
    sync.

## Schema 3: `guide.json` and companion markdown artifacts

`guide.json` partitions the diff into ordered review groups with per-file tags.
Live thread counts and viewed/dismissed badges are computed by viewers from
`threads.json` and `viewed.json` rather than duplicated as stale fields inside
`guide.json`.

### Structure (`guide.json`)

```json
{
  "version": 1,
  "comparison": "develop",
  "generatedAt": "2026-12-06T12:00:00Z",
  "groups": [
    {
      "n": 1,
      "kind": "feature",
      "ticket": "AVA-412",
      "name": "review protocol schema and validator",
      "orient": "Defines the canonical XDG layout and versioned JSON contracts.",
      "files": [
        {
          "path": "agent-skills/public-skills/review-protocol/SPEC.md",
          "tag": "normative review artifact contract"
        }
      ]
    },
    {
      "n": 2,
      "kind": "generated",
      "ticket": null,
      "name": "Generated: review not required",
      "orient": "",
      "files": [
        {
          "path": "pnpm-lock.yaml",
          "tag": "lockfile update"
        }
      ]
    }
  ]
}
```

### Field rules and invariants

- `version`: `1`.
- `comparison`: non-empty canonical scope key (`.`, `working`, `staged`, or
  `<base-ref>`).
- `generatedAt`: ISO-8601 UTC timestamp.
- `groups`: array of `GuideGroup` objects:
  - `n`: positive integer (`>= 1`), unique across `groups[]`, preserved across
    regenerations for the life of the review.
  - `kind`: non-empty string (recommended values: `"feature"`, `"bug"`,
    `"refactor"`, `"chore"`, `"docs"`, `"test"`, `"generated"`).
  - `ticket`: optional string or `null`.
  - `name`: non-empty string.
  - `orient`: string (may be empty `""`).
  - `files`: array of `{ "path": <safe-repo-path>, "tag": string }`.
- **Partition invariant:** No `path` may appear more than once across all
  groups. `review_store.py guide check-coverage` verifies that the union of
  `guide.json` paths equals the exact Git diff file set for `comparison`.

### Companion markdown and PDF artifacts

| File | Contract |
| --- | --- |
| `guide.md` | Human-readable markdown rendering of `guide.json` (ordered group sections and file tables). |
| `summary.md` | Markdown bullet list of at most three one-sentence bullets summarizing the diff at a high level (no file inventories or test steps). |
| `test-plan.md` | Numbered list of concrete manual verification steps with fenced command blocks and isolated copyable literals. |
| `walkthrough.md` | Standalone as-built design walkthrough; may be generated without `guide.json` or `threads.json` existing first. Relative links into `walkthrough-assets/` resolve cleanly inside `<branch-key>/<scope-key>/`. |
| `pdfs/<branch-slug>--<scope-slug>-walkthrough.pdf` | Compact PDF rendered from `walkthrough.md` via `markdown-to-pdf --compact`. Descriptive filename remains identifiable when shared or copied outside XDG. |

## Concurrency and atomic write protocol

Both skills (through `review_store.py`) and live viewers (`apps/difit-wrapper`
and `ava-review.nvim`) mutate `threads.json` and `viewed.json` concurrently on
disk. Every writer must follow this exact protocol:

1. **Per-file advisory lock:** Acquire `<target-stem>.lock` (`threads.lock`
   for `threads.json`, `viewed.lock` for `viewed.json`) using POSIX
   `O_CREAT | O_EXCL | O_WRONLY` with mode `0600`. Write diagnostic JSON
   `{"pid": <pid>, "createdAt": "<iso8601>"}` into the lockfile and flush.
2. **Contention and stale eviction:**
   - If `EEXIST`, sleep 25 ms (up to 50 ms) and retry until 5.0 seconds have
     elapsed; fail loudly on timeout rather than clobbering state.
   - If the existing lockfile's modification time (`mtime`) is older than 30
     seconds, treat it as abandoned by a crashed process: remove it once and
     re-attempt exclusive creation.
3. **Read-modify-write under lock:**
   - Read the current file from disk if present; verify `version == 1` (refuse
     `version > 1`).
   - Apply the mutation in memory without dropping or reordering unrelated
     entries.
   - Validate the full resulting document against the schema invariants.
4. **Atomic replacement:**
   - Write pretty UTF-8 JSON + trailing `\n` to a unique sibling temporary file
     `.<filename>.<pid>.<random-hex>.tmp` with mode `0600`.
   - Flush and `fsync` the temporary file.
   - Atomically replace the target via `rename` (`os.replace`).
   - Best-effort `fsync` the parent directory.
5. **Release:** Unlink `<target-stem>.lock` in a `finally`/drop guard.

Viewers detect external writes by watching or polling file `mtime` + size (or
content hash) and comparing against the last bytes they wrote themselves,
importing newly added threads/replies/edits into their live UI without
overwriting inbound writes.

## Commit and staging policy contract

When an agent responds to human comments in `threads.json` and makes code
edits, it resolves the Git write policy in this exact precedence order:

1. **Explicit caller override:** If the user or host prompt explicitly specifies
   a commit policy (for example `"keep edits unstaged"` or `"commit each fix"`),
   follow that instruction.
2. **Default by comparison scope:**
   - `<base-ref>` (branch comparison): run relevant checks and create a focused
     local commit for the change.
   - `.` or `working`: keep edits unstaged in the working tree; do not commit.
   - `staged`: stage every modified and new file with `git add`; do not commit.
3. **Hard boundaries (always apply):** Never run `git push`, never merge, and
   never post or mutate anything on GitHub (no `gh pr comment`, `gh pr review`,
   or GitHub API writes).

## `review_store.py` CLI and library design

`agent-skills/public-skills/review-protocol/tools/review_store.py` is a single
self-contained Python 3.10+ module using only the Python standard library.

### Global options and I/O conventions

- `-h`, `--help` prints structured usage help to stdout and exits `0`.
- `--repo <path>` overrides repository discovery (defaults to current working
  directory).
- `--dir <path>` overrides the resolved XDG review directory directly (useful
  for isolated tests and custom workflows).
- `--comparison <scope>` specifies `.`, `working`, `staged`, or `<base-ref>`
  (defaults to the resolved default base ref).
- **Output contract:** Machine-readable JSON on stdout (or plain path when
  `--raw` is passed to `resolve-dir`); human diagnostics and errors on stderr.
- **Exit codes:** `0` on success, `1` on validation/lock/runtime error, `2` on
  CLI usage error.

### Subcommands

| Command | Behavior |
| --- | --- |
| `resolve-dir [--raw]` | Resolves and prints `{ "reviewDir", "repoKey", "branchKey", "scopeKey", "branch", "comparison", "scopeSlug", "pdfName" }` (or just `reviewDir` with `--raw`). Read-only; does not create directories. |
| `validate <threads\|viewed\|guide> <path>` | Validates `<path>` against all v1 JSON Schema and cross-field invariants (including version gate, unique IDs, safe paths, anchor bounds, and timestamps). |
| `threads list [--open-human] [--file <path>] [--category <cat>]` | Reads `threads.json` (returns `{"version": 1, "threads": []}` when absent) and filters threads. `--open-human` returns only `state == "open"` threads whose last message has `authorRole == "human"`. |
| `threads create [--input <file>]` | Reads one thread input object or JSON array from `--input` or stdin. Each item requires `anchor`, `category`, and either non-empty `messages[]` or shorthand root fields (`author`, `authorRole`, `body`, optional `messageId`), with optional `id`, `severity`, `state` (default `"open"`), and `outdated` (default `false`). Normalizes equal-line ranges to `line`, generates missing `thr-<12-hex>`/`msg-<12-hex>` IDs and UTC timestamps, rejects duplicate thread or message IDs, validates, and appends atomically under `threads.lock`. Prints created threads as JSON. |
| `threads reply <thread-id> --author <name> --role <human\|agent> (--body <text> \| --stdin) [--message-id <id>]` | Appends one validated reply message to `<thread-id>` under `threads.lock`. Rejects unknown `<thread-id>` or duplicate `--message-id`. Prints the updated thread as JSON. |
| `threads set-state <thread-id> <open\|resolved>` | Updates `thread.state` under `threads.lock`. Prints the updated thread as JSON. |
| `viewed list` | Reads `viewed.json` (returns `{"version": 1, "files": {}}` when absent). |
| `viewed set <path> <VIEWED\|UNVIEWED\|DISMISSED> [--source <local\|github>] [--content-hash <hash>]` | Under `viewed.lock`, sets `VIEWED` with computed disk `contentHash` (unless `--content-hash` is provided), sets `UNVIEWED` with `contentHash: null` (keeping the explicit entry so viewers can sync local unmarks to GitHub), or sets `DISMISSED` preserving any existing `contentHash`. Prints the updated entry as JSON. |
| `viewed refresh` | Recomputes disk hashes for every `VIEWED` entry with non-null `contentHash` in `viewed.json`, demotes changed files to `DISMISSED` (`source: "local"`) under `viewed.lock`, and prints `{ "dismissed": [...] }`. |
| `guide check-coverage <guide-json>` | Validates `guide.json` schema and checks exact set equality between `guide.json` file paths and the Git diff file set for `--comparison`. |
| `cleanup [--apply] [--include-detached]` | Scans `<xdg-state-root>/<repo-key>/` for `<branch-key>/` directories whose exact `<branch-slug>-<branch-hash8>` does not match any live local branch in `refs/heads/*`. Skips dot-prefixed directories always and skips `detached-*` directories unless `--include-detached` is passed. Dry-run by default; deletes stale branch directories only when `--apply` is passed. |

### Error handling

- Corrupt JSON, missing `version`, or `version > 1` fails with exit code `1`
  and an actionable message naming the file path and exact violation; the file
  on disk is never overwritten.
- Lock timeout after 5 seconds reports the lockfile path and holder PID from
  the lockfile payload and exits `1`.
- Unsafe file paths (absolute paths, `..`, `.git`, backslashes, control chars)
  are rejected before touching the filesystem or Git.

## Testing and conformance verification

`test_review_store.py` (run with `python3 -m unittest`) verifies:

1. **Path conformance (`fixtures/paths.json`):** SSH SCP, `ssh://`, `https://`,
   uppercase `Owner/Repo`, trailing `.git` and `/`, multi-segment remote
   fallback, local-only repo common-dir sharing across worktrees, detached
   `HEAD`, `slugify` truncation at dash boundaries, FNV-1a `hash8` vectors,
   case-collision separation (`feat/Auth` vs `feat/auth`), and XDG absolute vs
   relative fallback.
2. **Schema conformance (`fixtures/{threads,viewed,guide}/{valid,invalid}/*.json`):**
   Every valid fixture passes `validate`; every invalid fixture fails with an
   expected diagnostic substring (including missing `version`, `version: 2`
   refusal, duplicate thread/message IDs, invalid anchors, reversed ranges,
   unsafe paths, invalid timestamps, unknown properties, and empty bodies).
3. **JSON Schema parity check:** Verify all three `schemas/*.schema.json` files
   are syntactically valid Draft 2020-12 JSON Schemas whose rules match
   `review_store.py` (and validate every valid/invalid fixture directly against
   the JSON Schema files if `jsonschema` is available, plus structural schema
   assertions always run in stdlib).
4. **Concurrency and atomicity tests:** Simultaneous multi-process writes to
   `threads.json` and `viewed.json` lose zero records; live lock blocks and
   times out cleanly when held; stale lock (> 30s `mtime`) is evicted; atomic
   write leaves no `.tmp` files and creates `0600` files in `0700` dirs.
5. **CLI round-trip tests:** `resolve-dir`, `threads create` / `list --open-human`
   / `reply` / `set-state`, `viewed set` / `refresh` auto-dismissal on file
   edit and deletion, `guide check-coverage` (exact match, missing file, extra
   file, duplicate file), and `cleanup` dry-run vs `--apply` in temporary Git
   repositories.
6. **Tool-agnosticism guard test:** Assert that `SPEC.md`, `schemas/**`,
   `fixtures/**`, and `tools/review_store.py` contain none of the forbidden
   tool-specific tokens (`difit`, `jpr-review`, `ava-review.nvim`, `.difit`,
   `JPR_SOCKET`).

## Acceptance criteria

- `agent-skills/public-skills/review-protocol/SPEC.md` documents the complete
  normative protocol with zero tool-specific references.
- `schemas/threads.schema.json`, `schemas/viewed.schema.json`, and
  `schemas/guide.schema.json` validate cleanly as Draft 2020-12 schemas.
- `fixtures/paths.json` and all valid/invalid schema fixtures cover every edge
  case listed above and are language-neutral so M4 and M5 Rust suites can load
  them directly.
- `tools/review_store.py` runs with pure Python 3.10+ stdlib only, implements
  every subcommand in the table above, and passes all tests in
  `tools/test_review_store.py`.
- Zero existing files outside `docs/superpowers/specs/` and
  `agent-skills/public-skills/review-protocol/` are modified by Milestone 1.
