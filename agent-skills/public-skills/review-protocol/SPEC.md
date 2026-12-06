# Ava Review Protocol Specification (v1)

Normative, tool-agnostic storage and schema specification for local code-review
threads, file viewed progress, structured diff guides, and companion review
documentation.

## 1. Storage root and deterministic addressing

### 1.1 XDG state root

- When `XDG_STATE_HOME` is set and is an absolute path:
  `<XDG_STATE_HOME>/ava-review`
- Otherwise:
  `<HOME>/.local/state/ava-review`

Directories created under this root use mode `0700`. State JSON files and
lockfiles use mode `0600`.

### 1.2 Byte-level primitives

- `slugify(value, max_len, fallback)`:
  1. Scan Unicode scalar values of `value`.
  2. Fold ASCII `A`-`Z` to `a`-`z`.
  3. Keep ASCII alphanumerics (`a`-`z`, `0`-`9`); collapse any contiguous run of
     other characters into one `-`, omitting leading dashes.
  4. Trim trailing `-`, truncate to `max_len` ASCII bytes, and trim any trailing
     `-` exposed by truncation.
  5. Return `fallback` when empty.
- `fnv1a_32_hex(bytes)`:
  32-bit FNV-1a (`offset_basis = 0x811c9dc5`, `prime = 0x01000193`, wrapping
  32-bit arithmetic) formatted as 8 lowercase zero-padded hex digits.

### 1.3 Repository key (`<repo-key>`)

1. Read `git remote get-url origin`.
2. Parse `(owner, repo)` from either SCP-like SSH
   (`[user@]host:owner/repo[.git][/]`) or URL form
   (`(ssh|https|http|git)://[user@]host[:port]/owner/repo[.git][/]`).
   Strip one trailing `/` then one case-insensitive `.git`. Require exactly two
   non-empty segments neither `.` nor `..`, with no `/` or `\` and ASCII
   printable non-whitespace characters. Lowercase both segments to produce
   `<owner>/<repo>`.
3. If `origin` is absent or does not parse into two segments: resolve the
   canonical common Git directory (`git rev-parse --path-format=absolute
   --git-common-dir`, symlinks resolved). Let `dir_name` be the basename of its
   parent directory (or its own basename for a bare repository). Return
   `_local/<slugify(dir_name, 32, "repo")>-<fnv1a_32_hex(UTF8(common_dir))>`.

### 1.4 Comparison scope and keys

| Comparison input | Canonical scope key | Scope slug | Scope directory (`<scope-key>`) | Diff semantics |
| --- | --- | --- | --- | --- |
| `.` | `.` | `dot` | `dot` | `git diff HEAD` plus untracked files |
| `working` | `working` | `working` | `working` | `git diff` plus untracked files |
| `staged` | `staged` | `staged` | `staged` | `git diff --staged` |
| `<base-ref>` | trimmed `<base-ref>` | `at-<slugify(ref, 37, "diff")>` | `<scope-slug>-<fnv1a_32_hex(UTF8(key))>` | `git diff <base-ref>...HEAD` |

Default comparison when omitted: check `refs/heads/develop`,
`refs/remotes/origin/develop`, `refs/heads/main`, `refs/remotes/origin/main` in
order; return the first existing ref name (`develop`, `origin/develop`, `main`,
`origin/main`), else `"main"`.

### 1.5 Branch key and full directory layout

1. `branch`: `git symbolic-ref --quiet --short HEAD`, or
   `detached-<short-12-sha>` (or `detached-unborn`) when detached.
2. `branch_slug = slugify(branch, 40, "branch")`.
3. `branch_key = "<branch_slug>-<fnv1a_32_hex(UTF8(branch))>"`.
4. Review directory: `<xdg-state-root>/<repo-key>/<branch-key>/<scope-key>/`.

Shared files inside `<xdg-state-root>/<repo-key>/<branch-key>/<scope-key>/`:

- `threads.json` and ephemeral `threads.lock`
- `viewed.json` and ephemeral `viewed.lock`
- `guide.json` and rendered `guide.md`
- `summary.md` (at most three one-sentence bullets)
- `test-plan.md` (numbered manual verification steps)
- `walkthrough.md`, `walkthrough-assets/`, and
  `pdfs/<branch-slug>--<scope-slug>-walkthrough.pdf`

Dot-prefixed subdirectories (`.<viewer-name>/`) at `<xdg-state-root>/`,
`<repo-key>/`, or `<branch-key>/<scope-key>/` are reserved for viewer-private
state. Protocol tools never read or write inside dot-prefixed directories.

## 2. Common JSON rules

- Every JSON file is a UTF-8 pretty-printed (2-space indent) object ending with
  `\n` and carrying required `"version": 1`.
- Missing or non-integer `version` is corrupt. `version > 1` must be refused
  without overwriting. `version < 1` is invalid.
- Safe repo-relative paths are non-empty POSIX relative strings with no `\`,
  NUL, `\r`, `\n`, leading/trailing `/`, empty segments, `.`, `..`, or `.git`
  (case-insensitive).
- Timestamps are RFC 3339 / ISO-8601 strings with explicit timezone (`Z` or
  `±HH:MM`); canonical writers emit UTC `Z`.

## 3. Schemas

Normative Draft 2020-12 JSON Schemas live in `schemas/`:

- `schemas/threads.schema.json`: local-only review threads (`id`, `anchor`,
  `state`, `outdated`, `category`, optional `severity`, non-empty `messages[]`
  with `id`, `author`, `authorRole: "human" | "agent"`, `body`, `createdAt`,
  `updatedAt`). Cross-field invariants: unique thread IDs, globally unique
  message IDs across the file, `line` requires `start == end >= 1`, `range`
  requires `1 <= start < end`, `file` requires `file != null` and null bounds,
  `diff` requires `file == null` and null bounds. Open agent work is derived as
  `state == "open"` and `messages[-1].authorRole == "human"`.
- `schemas/viewed.schema.json`: per-file map keyed by safe repo-relative path
  with `state` (`VIEWED` | `UNVIEWED` | `DISMISSED`), `contentHash` (`null`,
  `"deleted"`, or `"sha256:<64-lowercase-hex>"`), `updatedAt`, and `source`
  (`local` | `github`). When a `VIEWED` entry's non-null `contentHash` differs
  from current disk content, tools demote it to `DISMISSED` (`source: "local"`).
- `schemas/guide.schema.json`: `comparison`, `generatedAt`, and `groups[]` with
  unique 1-based `n`, `kind`, optional `ticket`, `name`, `orient`, and
  `files: [{ path, tag }]`. Cross-field invariants: unique `n` across groups and
  unique `path` across all groups.

## 4. Concurrency and atomic writes

Writers mutating `threads.json` or `viewed.json` must:

1. Create `<stem>.lock` exclusively (`O_CREAT | O_EXCL | O_WRONLY`, mode `0600`)
   containing `{"pid": <pid>, "createdAt": "<iso8601>"}`.
2. Retry with 25-50 ms backoff up to 5.0 seconds on `EEXIST`. If an existing
   lockfile's `mtime` is older than 30 seconds, unlink it once as stale and
   retry.
3. Read, validate `version == 1`, mutate in memory, and validate the full
   output document.
4. Write to a unique sibling `.tmp` file (`0600`), flush and `fsync`, replace
   atomically via `rename`, best-effort `fsync` the parent directory, and unlink
   the lockfile in a cleanup guard.

## 5. Commit and staging policy for responding to comments

1. An explicit caller instruction overrides defaults.
2. Otherwise: branch comparison (`<base-ref>`) commits locally after running
   checks; `.` and `working` leave edits unstaged; `staged` stages edits with
   `git add` without committing.
3. Never push, merge, or perform remote forge mutations.
