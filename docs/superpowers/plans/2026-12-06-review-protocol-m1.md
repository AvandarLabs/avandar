# Standardized Review Protocol and Artifact Store (Milestone 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver the normative, tool-agnostic review protocol specification, Draft 2020-12 JSON Schemas (`threads`, `viewed`, `guide`), language-neutral conformance fixtures, and a pure Python 3.10+ stdlib CLI and library (`review_store.py`) under `agent-skills/public-skills/review-protocol/`.

**Architecture:** All shared review artifacts live under `$XDG_STATE_HOME/ava-review/<repo-key>/<branch-key>/<scope-key>/` with dot-prefixed subdirectories reserved for viewer-private state. The implementation separates pure addressing, schema validation, lockfile atomic storage, domain operations, and CLI/wizard UX into focused modules under `tools/review_store_lib/` behind the executable `tools/review_store.py` entry point, verified by `unittest` against shared JSON conformance fixtures.

**Tech Stack:** JSON Schema Draft 2020-12, Python 3.10+ standard library only (`argparse`, `dataclasses`, `datetime`, `hashlib`, `json`, `os`, `pathlib`, `re`, `shutil`, `subprocess`, `sys`, `tempfile`, `termios`, `time`, `tty`, `unittest`, `uuid`), Git CLI.

**Design Spec:** `docs/superpowers/specs/2026-12-06-review-protocol-design.md`.

---

## Global constraints

- **Tool-agnosticism:** `SPEC.md`, `schemas/**`, `fixtures/**`, `tools/review_store.py`, and `tools/review_store_lib/**` must contain zero mentions of any viewer or legacy tool token (`difit`, `jpr-review`, `ava-review.nvim`, `.difit`, `JPR_SOCKET`).
- **Zero external dependencies:** `review_store.py` and `review_store_lib/**` must import only Python 3.10+ standard library modules so Milestone 3 skills remain self-contained for `npx skills add`.
- **Code style:** No em dashes anywhere. Functions stay concise (`<= 45` lines) and files stay focused (`<= 400` lines). Use descriptive names (`value`, `next_entry`, `group_number`) and docstrings on public functions, classes, and constants.
- **CLI conventions:** `review_store.py` follows `cli-command-conventions`: `-h`/`--help` on root and every subcommand (takes precedence over everything, exits `0` to stdout), pure JSON (or `--raw`) on stdout, semantic colored progress/warnings/errors on stderr (`NO_COLOR`/`TERM=dumb`/non-TTY safe), indented `  ⚠️` recovery hints after every `❌` error, and interactive TTY choice menus/wizards on bare invocation using `/dev/tty` with Up/Down + `j`/`k` + `g`/`G` + Enter + Esc/Ctrl-C.
- **Scope boundary:** Modify or create files ONLY under `agent-skills/public-skills/review-protocol/` (plus this plan under `docs/superpowers/plans/`).

## File structure

```text
agent-skills/public-skills/review-protocol/
├── SPEC.md
├── schemas/
│   ├── threads.schema.json
│   ├── viewed.schema.json
│   └── guide.schema.json
├── fixtures/
│   ├── paths.json
│   ├── invalid_expectations.json
│   ├── threads/
│   │   ├── valid/
│   │   │   ├── empty.json
│   │   │   ├── full-conversation.json
│   │   │   └── anchors-all-kinds.json
│   │   └── invalid/
│   │       ├── missing-version.json
│   │       ├── future-version.json
│   │       ├── duplicate-thread-id.json
│   │       ├── duplicate-message-id.json
│   │       ├── reversed-range.json
│   │       ├── line-mismatched-bounds.json
│   │       ├── file-anchor-with-lines.json
│   │       ├── diff-anchor-with-file.json
│   │       ├── unsafe-path.json
│   │       ├── empty-body.json
│   │       ├── invalid-timestamp.json
│   │       └── unknown-property.json
│   ├── viewed/
│   │   ├── valid/
│   │   │   ├── empty.json
│   │   │   └── all-states.json
│   │   └── invalid/
│   │       ├── future-version.json
│   │       ├── bad-state.json
│   │       ├── bad-content-hash.json
│   │       ├── unsafe-path.json
│   │       └── unknown-property.json
│   └── guide/
│       ├── valid/
│       │   ├── empty.json
│       │   └── multi-group.json
│       └── invalid/
│           ├── future-version.json
│           ├── duplicate-group-number.json
│           ├── duplicate-file-path.json
│           ├── unsafe-path.json
│           └── unknown-property.json
└── tools/
    ├── review_store.py
    ├── review_store_lib/
    │   ├── __init__.py
    │   ├── addressing.py
    │   ├── schema_validation.py
    │   ├── storage.py
    │   ├── operations.py
    │   ├── cli_theme.py
    │   ├── cli_help.py
    │   ├── cli_wizard.py
    │   └── cli_dispatch.py
    └── tests/
        ├── __init__.py
        ├── test_addressing.py
        ├── test_validation.py
        ├── test_storage_concurrency.py
        ├── test_operations.py
        └── test_cli_ux.py
```

---

### Task 1: Normative `SPEC.md` and Draft 2020-12 JSON Schemas

**Files:**
- Create: `agent-skills/public-skills/review-protocol/SPEC.md`
- Create: `agent-skills/public-skills/review-protocol/schemas/threads.schema.json`
- Create: `agent-skills/public-skills/review-protocol/schemas/viewed.schema.json`
- Create: `agent-skills/public-skills/review-protocol/schemas/guide.schema.json`

- [ ] **Step 1: Write `agent-skills/public-skills/review-protocol/SPEC.md`**

Create `agent-skills/public-skills/review-protocol/SPEC.md` with the complete normative, tool-agnostic protocol specification (no mentions of any specific viewer or legacy tool):

```markdown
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
```

- [ ] **Step 2: Write `agent-skills/public-skills/review-protocol/schemas/threads.schema.json`**

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://avandar.dev/schemas/review-protocol/v1/threads.schema.json",
  "title": "Ava Review Protocol Local Threads (v1)",
  "type": "object",
  "additionalProperties": false,
  "required": ["version", "threads"],
  "properties": {
    "version": {
      "const": 1
    },
    "threads": {
      "type": "array",
      "items": {
        "$ref": "#/$defs/Thread"
      }
    }
  },
  "$defs": {
    "SafeRepoPath": {
      "type": "string",
      "minLength": 1,
      "pattern": "^(?!/)(?!.*/$)(?!.*//)(?!.*\\\\)(?!.*(?:^|/)\\.(?:$|/))(?!.*(?:^|/)\\.\\.(?:$|/))(?!.*(?:^|/)[.][gG][iI][tT](?:$|/))[^\\x00\\r\\n]+$"
    },
    "IsoTimestamp": {
      "type": "string",
      "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d+)?(?:Z|[+-]\\d{2}:\\d{2})$"
    },
    "CommitOid": {
      "type": "string",
      "pattern": "^(?:[0-9a-f]{40}|[0-9a-f]{64})$"
    },
    "AnchorBase": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "kind": {
          "enum": ["line", "range", "file", "diff"]
        },
        "file": {
          "oneOf": [
            { "$ref": "#/$defs/SafeRepoPath" },
            { "type": "null" }
          ]
        },
        "side": {
          "enum": ["LEFT", "RIGHT"]
        },
        "start": {
          "oneOf": [
            { "type": "integer", "minimum": 1 },
            { "type": "null" }
          ]
        },
        "end": {
          "oneOf": [
            { "type": "integer", "minimum": 1 },
            { "type": "null" }
          ]
        },
        "commit": {
          "oneOf": [
            { "$ref": "#/$defs/CommitOid" },
            { "type": "null" }
          ]
        },
        "snapshot": {
          "oneOf": [
            { "type": "string" },
            { "type": "null" }
          ]
        }
      }
    },
    "Anchor": {
      "allOf": [
        { "$ref": "#/$defs/AnchorBase" },
        {
          "oneOf": [
            {
              "required": ["kind", "file", "side", "start", "end"],
              "properties": {
                "kind": { "const": "line" },
                "file": { "$ref": "#/$defs/SafeRepoPath" },
                "side": { "enum": ["LEFT", "RIGHT"] },
                "start": { "type": "integer", "minimum": 1 },
                "end": { "type": "integer", "minimum": 1 }
              }
            },
            {
              "required": ["kind", "file", "side", "start", "end"],
              "properties": {
                "kind": { "const": "range" },
                "file": { "$ref": "#/$defs/SafeRepoPath" },
                "side": { "enum": ["LEFT", "RIGHT"] },
                "start": { "type": "integer", "minimum": 1 },
                "end": { "type": "integer", "minimum": 2 }
              }
            },
            {
              "required": ["kind", "file", "side"],
              "properties": {
                "kind": { "const": "file" },
                "file": { "$ref": "#/$defs/SafeRepoPath" },
                "side": { "enum": ["LEFT", "RIGHT"] },
                "start": { "type": "null" },
                "end": { "type": "null" }
              }
            },
            {
              "required": ["kind", "side"],
              "properties": {
                "kind": { "const": "diff" },
                "file": { "type": "null" },
                "side": { "enum": ["LEFT", "RIGHT"] },
                "start": { "type": "null" },
                "end": { "type": "null" }
              }
            }
          ]
        }
      ]
    },
    "Message": {
      "type": "object",
      "additionalProperties": false,
      "required": ["id", "author", "authorRole", "body", "createdAt", "updatedAt"],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1,
          "pattern": "\\S"
        },
        "author": {
          "type": "string",
          "minLength": 1,
          "pattern": "\\S"
        },
        "authorRole": {
          "enum": ["human", "agent"]
        },
        "body": {
          "type": "string",
          "minLength": 1,
          "pattern": "\\S"
        },
        "createdAt": {
          "$ref": "#/$defs/IsoTimestamp"
        },
        "updatedAt": {
          "$ref": "#/$defs/IsoTimestamp"
        }
      }
    },
    "Thread": {
      "type": "object",
      "additionalProperties": false,
      "required": ["id", "anchor", "state", "outdated", "category", "messages"],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1,
          "pattern": "\\S"
        },
        "anchor": {
          "$ref": "#/$defs/Anchor"
        },
        "state": {
          "enum": ["open", "resolved"]
        },
        "outdated": {
          "type": "boolean"
        },
        "category": {
          "enum": ["comment", "finding", "explainer"]
        },
        "severity": {
          "oneOf": [
            { "enum": ["critical", "high", "medium", "low", "nit"] },
            { "type": "null" }
          ]
        },
        "messages": {
          "type": "array",
          "minItems": 1,
          "items": {
            "$ref": "#/$defs/Message"
          }
        }
      }
    }
  }
}
```

- [ ] **Step 3: Write `agent-skills/public-skills/review-protocol/schemas/viewed.schema.json`**

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://avandar.dev/schemas/review-protocol/v1/viewed.schema.json",
  "title": "Ava Review Protocol Viewed File State (v1)",
  "type": "object",
  "additionalProperties": false,
  "required": ["version", "files"],
  "properties": {
    "version": {
      "const": 1
    },
    "files": {
      "type": "object",
      "propertyNames": {
        "$ref": "#/$defs/SafeRepoPath"
      },
      "additionalProperties": {
        "$ref": "#/$defs/ViewedEntry"
      }
    }
  },
  "$defs": {
    "SafeRepoPath": {
      "type": "string",
      "minLength": 1,
      "pattern": "^(?!/)(?!.*/$)(?!.*//)(?!.*\\\\)(?!.*(?:^|/)\\.(?:$|/))(?!.*(?:^|/)\\.\\.(?:$|/))(?!.*(?:^|/)[.][gG][iI][tT](?:$|/))[^\\x00\\r\\n]+$"
    },
    "IsoTimestamp": {
      "type": "string",
      "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d+)?(?:Z|[+-]\\d{2}:\\d{2})$"
    },
    "ContentHash": {
      "oneOf": [
        { "type": "null" },
        { "const": "deleted" },
        {
          "type": "string",
          "pattern": "^sha256:[0-9a-f]{64}$"
        }
      ]
    },
    "ViewedEntry": {
      "type": "object",
      "additionalProperties": false,
      "required": ["state", "contentHash", "updatedAt", "source"],
      "properties": {
        "state": {
          "enum": ["VIEWED", "UNVIEWED", "DISMISSED"]
        },
        "contentHash": {
          "$ref": "#/$defs/ContentHash"
        },
        "updatedAt": {
          "$ref": "#/$defs/IsoTimestamp"
        },
        "source": {
          "enum": ["local", "github"]
        }
      }
    }
  }
}
```

- [ ] **Step 4: Write `agent-skills/public-skills/review-protocol/schemas/guide.schema.json`**

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://avandar.dev/schemas/review-protocol/v1/guide.schema.json",
  "title": "Ava Review Protocol Structured Diff Guide (v1)",
  "type": "object",
  "additionalProperties": false,
  "required": ["version", "comparison", "generatedAt", "groups"],
  "properties": {
    "version": {
      "const": 1
    },
    "comparison": {
      "type": "string",
      "minLength": 1,
      "pattern": "\\S"
    },
    "generatedAt": {
      "$ref": "#/$defs/IsoTimestamp"
    },
    "groups": {
      "type": "array",
      "items": {
        "$ref": "#/$defs/GuideGroup"
      }
    }
  },
  "$defs": {
    "SafeRepoPath": {
      "type": "string",
      "minLength": 1,
      "pattern": "^(?!/)(?!.*/$)(?!.*//)(?!.*\\\\)(?!.*(?:^|/)\\.(?:$|/))(?!.*(?:^|/)\\.\\.(?:$|/))(?!.*(?:^|/)[.][gG][iI][tT](?:$|/))[^\\x00\\r\\n]+$"
    },
    "IsoTimestamp": {
      "type": "string",
      "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d+)?(?:Z|[+-]\\d{2}:\\d{2})$"
    },
    "GuideFile": {
      "type": "object",
      "additionalProperties": false,
      "required": ["path", "tag"],
      "properties": {
        "path": {
          "$ref": "#/$defs/SafeRepoPath"
        },
        "tag": {
          "type": "string"
        }
      }
    },
    "GuideGroup": {
      "type": "object",
      "additionalProperties": false,
      "required": ["n", "kind", "name", "orient", "files"],
      "properties": {
        "n": {
          "type": "integer",
          "minimum": 1
        },
        "kind": {
          "type": "string",
          "minLength": 1,
          "pattern": "\\S"
        },
        "ticket": {
          "oneOf": [
            { "type": "string", "minLength": 1, "pattern": "\\S" },
            { "type": "null" }
          ]
        },
        "name": {
          "type": "string",
          "minLength": 1,
          "pattern": "\\S"
        },
        "orient": {
          "type": "string"
        },
        "files": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/GuideFile"
          }
        }
      }
    }
  }
}
```

- [ ] **Step 5: Verify schemas parse cleanly and contain no tool-specific tokens or em dashes**

Run:
```bash
python3 - <<'PY'
import json
from pathlib import Path
root = Path("agent-skills/public-skills/review-protocol")
for schema_path in sorted((root / "schemas").glob("*.schema.json")):
    data = json.loads(schema_path.read_text(encoding="utf-8"))
    assert data["$schema"] == "https://json-schema.org/draft/2020-12/schema"
    assert data["additionalProperties"] is False
    print("OK:", schema_path)
for path in [root / "SPEC.md", *sorted((root / "schemas").glob("*.json"))]:
    text = path.read_text(encoding="utf-8")
    assert "\u2014" not in text, f"em dash in {path}"
    for bad in ("difit", "jpr-review", "ava-review.nvim", ".difit", "JPR_SOCKET"):
        assert bad not in text, f"forbidden token {bad} in {path}"
print("ALL CHECKS PASSED")
PY
```
Expected: `OK:` for all 3 schemas and `ALL CHECKS PASSED`.

- [ ] **Step 6: Commit Task 1**

```bash
git add agent-skills/public-skills/review-protocol/SPEC.md agent-skills/public-skills/review-protocol/schemas/
git commit -m "feat(review-protocol): add normative v1 SPEC and Draft 2020-12 schemas"
```

---

### Task 2: Language-Neutral Conformance Fixtures

**Files:**
- Create: `agent-skills/public-skills/review-protocol/fixtures/paths.json`
- Create: `agent-skills/public-skills/review-protocol/fixtures/invalid_expectations.json`
- Create: `agent-skills/public-skills/review-protocol/fixtures/threads/valid/*.json` (3 files)
- Create: `agent-skills/public-skills/review-protocol/fixtures/threads/invalid/*.json` (12 files)
- Create: `agent-skills/public-skills/review-protocol/fixtures/viewed/valid/*.json` (2 files)
- Create: `agent-skills/public-skills/review-protocol/fixtures/viewed/invalid/*.json` (5 files)
- Create: `agent-skills/public-skills/review-protocol/fixtures/guide/valid/*.json` (2 files)
- Create: `agent-skills/public-skills/review-protocol/fixtures/guide/invalid/*.json` (5 files)

- [ ] **Step 1: Write `agent-skills/public-skills/review-protocol/fixtures/paths.json`**

```json
{
  "slugifyCases": [
    { "input": "Feat/Share Modal", "maxLen": 40, "fallback": "branch", "expected": "feat-share-modal" },
    { "input": "--hi--", "maxLen": 40, "fallback": "branch", "expected": "hi" },
    { "input": "///", "maxLen": 40, "fallback": "branch", "expected": "branch" },
    { "input": "///", "maxLen": 37, "fallback": "diff", "expected": "diff" },
    {
      "input": "feat/very-long-branch-name-that-exceeds-forty-characters-at-a-dash",
      "maxLen": 40,
      "fallback": "branch",
      "expected": "feat-very-long-branch-name-that-exceeds"
    }
  ],
  "originUrlCases": [
    { "url": "git@github.com:AvandarLabs/avandar.git", "expected": ["avandarlabs", "avandar"] },
    { "url": "git@github.com:AvandarLabs/avandar", "expected": ["avandarlabs", "avandar"] },
    { "url": "ssh://git@github.com:2222/AvandarLabs/sample-tool.nvim.git", "expected": ["avandarlabs", "sample-tool.nvim"] },
    { "url": "https://github.com/AvandarLabs/avandar.git/", "expected": ["avandarlabs", "avandar"] },
    { "url": "https://user@github.com/Octo.Org/.github.GIT", "expected": ["octo.org", ".github"] },
    { "url": "git://github.com/octo/widgets.git", "expected": ["octo", "widgets"] },
    { "url": "https://gitlab.com/group/sub/repo.git", "expected": null },
    { "url": "/local/path/to/repo", "expected": null },
    { "url": "https://github.com/../escape.git", "expected": null }
  ],
  "reviewPathCases": [
    {
      "name": "absolute xdg with github ssh origin and branch scope",
      "xdgStateHome": "/x/state",
      "home": "/home/u",
      "originUrl": "git@github.com:AvandarLabs/avandar.git",
      "commonGitDir": "/work/avandar/.git",
      "branch": "feat/share",
      "comparison": "develop",
      "expectedRepoKey": "avandarlabs/avandar",
      "expectedBranchKey": "feat-share-8f6ffba1",
      "expectedScopeKey": "at-develop-a942e91a",
      "expectedScopeSlug": "at-develop",
      "expectedPdfName": "feat-share--at-develop-walkthrough.pdf",
      "expectedReviewDir": "/x/state/ava-review/avandarlabs/avandar/feat-share-8f6ffba1/at-develop-a942e91a"
    },
    {
      "name": "relative xdg falls back to home",
      "xdgStateHome": "relative/path",
      "home": "/home/u",
      "originUrl": "https://github.com/AvandarLabs/avandar.git",
      "commonGitDir": "/work/avandar/.git",
      "branch": "feat/Auth",
      "comparison": ".",
      "expectedRepoKey": "avandarlabs/avandar",
      "expectedBranchKey": "feat-auth-5abf8020",
      "expectedScopeKey": "dot",
      "expectedScopeSlug": "dot",
      "expectedPdfName": "feat-auth--dot-walkthrough.pdf",
      "expectedReviewDir": "/home/u/.local/state/ava-review/avandarlabs/avandar/feat-auth-5abf8020/dot"
    },
    {
      "name": "lowercase branch collides in slug but separates by hash",
      "xdgStateHome": null,
      "home": "/home/u",
      "originUrl": "https://github.com/AvandarLabs/avandar.git",
      "commonGitDir": "/work/avandar/.git",
      "branch": "feat/auth",
      "comparison": "working",
      "expectedRepoKey": "avandarlabs/avandar",
      "expectedBranchKey": "feat-auth-da91a100",
      "expectedScopeKey": "working",
      "expectedScopeSlug": "working",
      "expectedPdfName": "feat-auth--working-walkthrough.pdf",
      "expectedReviewDir": "/home/u/.local/state/ava-review/avandarlabs/avandar/feat-auth-da91a100/working"
    },
    {
      "name": "scope hash separates punctuation collisions",
      "xdgStateHome": "/x/state",
      "home": "/home/u",
      "originUrl": "git@github.com:octo/widgets.git",
      "commonGitDir": "/work/widgets/.git",
      "branch": "a/b",
      "comparison": "release/1.0",
      "expectedRepoKey": "octo/widgets",
      "expectedBranchKey": "a-b-3a8e75c1",
      "expectedScopeKey": "at-release-1-0-16846068",
      "expectedScopeSlug": "at-release-1-0",
      "expectedPdfName": "a-b--at-release-1-0-walkthrough.pdf",
      "expectedReviewDir": "/x/state/ava-review/octo/widgets/a-b-3a8e75c1/at-release-1-0-16846068"
    },
    {
      "name": "dashed branch and dashed scope have distinct hashes",
      "xdgStateHome": "/x/state",
      "home": "/home/u",
      "originUrl": "git@github.com:octo/widgets.git",
      "commonGitDir": "/work/widgets/.git",
      "branch": "a-b",
      "comparison": "release-1-0",
      "expectedRepoKey": "octo/widgets",
      "expectedBranchKey": "a-b-2a89df63",
      "expectedScopeKey": "at-release-1-0-5fc1aadd",
      "expectedScopeSlug": "at-release-1-0",
      "expectedPdfName": "a-b--at-release-1-0-walkthrough.pdf",
      "expectedReviewDir": "/x/state/ava-review/octo/widgets/a-b-2a89df63/at-release-1-0-5fc1aadd"
    },
    {
      "name": "local repository without remote uses _local common-dir hash",
      "xdgStateHome": "/x/state",
      "home": "/home/u",
      "originUrl": null,
      "commonGitDir": "/tmp/my repo/.git",
      "branch": "detached-194f6de1e0a2",
      "comparison": "staged",
      "expectedRepoKey": "_local/my-repo-ccd524dd",
      "expectedBranchKey": "detached-194f6de1e0a2-ee6fdcec",
      "expectedScopeKey": "staged",
      "expectedScopeSlug": "staged",
      "expectedPdfName": "detached-194f6de1e0a2--staged-walkthrough.pdf",
      "expectedReviewDir": "/x/state/ava-review/_local/my-repo-ccd524dd/detached-194f6de1e0a2-ee6fdcec/staged"
    }
  ]
}
```

- [ ] **Step 2: Write `agent-skills/public-skills/review-protocol/fixtures/invalid_expectations.json` and all valid/invalid schema fixtures**

Run a deterministic generator script once to create all 29 fixture JSON files cleanly with exact pretty formatting, or write them directly. Below is the exact JSON content for every fixture file:

`fixtures/invalid_expectations.json`:
```json
{
  "threads": {
    "missing-version.json": "version",
    "future-version.json": "version 2",
    "duplicate-thread-id.json": "duplicate thread id",
    "duplicate-message-id.json": "duplicate message id",
    "reversed-range.json": "start",
    "line-mismatched-bounds.json": "end",
    "file-anchor-with-lines.json": "start",
    "diff-anchor-with-file.json": "file",
    "unsafe-path.json": "safe repo-relative path",
    "empty-body.json": "body",
    "invalid-timestamp.json": "ISO-8601",
    "unknown-property.json": "unknown field"
  },
  "viewed": {
    "future-version.json": "version 2",
    "bad-state.json": "state",
    "bad-content-hash.json": "contentHash",
    "unsafe-path.json": "safe repo-relative path",
    "unknown-property.json": "unknown field"
  },
  "guide": {
    "future-version.json": "version 2",
    "duplicate-group-number.json": "duplicate group number",
    "duplicate-file-path.json": "duplicate file path",
    "unsafe-path.json": "safe repo-relative path",
    "unknown-property.json": "unknown field"
  }
}
```

Write all 29 valid and invalid fixture files with this exact Python script (then verify each file):
```bash
python3 - <<'PY'
import json
from pathlib import Path

base = Path("agent-skills/public-skills/review-protocol/fixtures")

fixtures = {
    "threads/valid/empty.json": {"version": 1, "threads": []},
    "threads/valid/full-conversation.json": {
        "version": 1,
        "threads": [
            {
                "id": "thr-001",
                "anchor": {
                    "kind": "range",
                    "file": "src/lib/parser.ts",
                    "side": "RIGHT",
                    "start": 10,
                    "end": 14,
                    "commit": "194f6de1e0a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6",
                    "snapshot": "export function parse(input: string) {\n  return input;\n}",
                },
                "state": "open",
                "outdated": False,
                "category": "finding",
                "severity": "high",
                "messages": [
                    {
                        "id": "msg-001",
                        "author": "claude",
                        "authorRole": "agent",
                        "body": "Cap input size before parsing.",
                        "createdAt": "2026-12-06T12:00:00Z",
                        "updatedAt": "2026-12-06T12:00:00Z",
                    },
                    {
                        "id": "msg-002",
                        "author": "jpsyx",
                        "authorRole": "human",
                        "body": "Good catch, cap at 64 KiB.",
                        "createdAt": "2026-12-06T12:05:00Z",
                        "updatedAt": "2026-12-06T12:05:00Z",
                    },
                ],
            }
        ],
    },
    "threads/valid/anchors-all-kinds.json": {
        "version": 1,
        "threads": [
            {
                "id": "thr-line",
                "anchor": {"kind": "line", "file": "src/a.rs", "side": "LEFT", "start": 5, "end": 5, "commit": None, "snapshot": None},
                "state": "open",
                "outdated": False,
                "category": "explainer",
                "severity": None,
                "messages": [
                    {
                        "id": "msg-line",
                        "author": "codex",
                        "authorRole": "agent",
                        "body": "Legacy fallback removed here.",
                        "createdAt": "2026-12-06T12:00:00Z",
                        "updatedAt": "2026-12-06T12:00:00Z",
                    }
                ],
            },
            {
                "id": "thr-file",
                "anchor": {"kind": "file", "file": "README.md", "side": "RIGHT", "start": None, "end": None},
                "state": "resolved",
                "outdated": False,
                "category": "comment",
                "messages": [
                    {
                        "id": "msg-file",
                        "author": "jpsyx",
                        "authorRole": "human",
                        "body": "Update the install section too.",
                        "createdAt": "2026-12-06T12:01:00Z",
                        "updatedAt": "2026-12-06T12:01:00Z",
                    }
                ],
            },
            {
                "id": "thr-diff",
                "anchor": {"kind": "diff", "file": None, "side": "RIGHT", "start": None, "end": None},
                "state": "open",
                "outdated": True,
                "category": "finding",
                "severity": "nit",
                "messages": [
                    {
                        "id": "msg-diff",
                        "author": "gemini",
                        "authorRole": "agent",
                        "body": "Split schema and migration commits.",
                        "createdAt": "2026-12-06T12:02:00+00:00",
                        "updatedAt": "2026-12-06T12:02:00+00:00",
                    }
                ],
            },
        ],
    },
    "threads/invalid/missing-version.json": {"threads": []},
    "threads/invalid/future-version.json": {"version": 2, "threads": []},
    "threads/invalid/duplicate-thread-id.json": {
        "version": 1,
        "threads": [
            {
                "id": "thr-dup",
                "anchor": {"kind": "file", "file": "a.rs", "side": "RIGHT"},
                "state": "open",
                "outdated": False,
                "category": "comment",
                "messages": [{"id": "m1", "author": "jpsyx", "authorRole": "human", "body": "a", "createdAt": "2026-12-06T12:00:00Z", "updatedAt": "2026-12-06T12:00:00Z"}],
            },
            {
                "id": "thr-dup",
                "anchor": {"kind": "file", "file": "b.rs", "side": "RIGHT"},
                "state": "open",
                "outdated": False,
                "category": "comment",
                "messages": [{"id": "m2", "author": "jpsyx", "authorRole": "human", "body": "b", "createdAt": "2026-12-06T12:00:00Z", "updatedAt": "2026-12-06T12:00:00Z"}],
            },
        ],
    },
    "threads/invalid/duplicate-message-id.json": {
        "version": 1,
        "threads": [
            {
                "id": "thr-1",
                "anchor": {"kind": "file", "file": "a.rs", "side": "RIGHT"},
                "state": "open",
                "outdated": False,
                "category": "comment",
                "messages": [{"id": "msg-dup", "author": "jpsyx", "authorRole": "human", "body": "a", "createdAt": "2026-12-06T12:00:00Z", "updatedAt": "2026-12-06T12:00:00Z"}],
            },
            {
                "id": "thr-2",
                "anchor": {"kind": "file", "file": "b.rs", "side": "RIGHT"},
                "state": "open",
                "outdated": False,
                "category": "comment",
                "messages": [{"id": "msg-dup", "author": "jpsyx", "authorRole": "human", "body": "b", "createdAt": "2026-12-06T12:00:00Z", "updatedAt": "2026-12-06T12:00:00Z"}],
            },
        ],
    },
    "threads/invalid/reversed-range.json": {
        "version": 1,
        "threads": [
            {
                "id": "thr-rev",
                "anchor": {"kind": "range", "file": "a.rs", "side": "RIGHT", "start": 20, "end": 10},
                "state": "open",
                "outdated": False,
                "category": "comment",
                "messages": [{"id": "m1", "author": "jpsyx", "authorRole": "human", "body": "hi", "createdAt": "2026-12-06T12:00:00Z", "updatedAt": "2026-12-06T12:00:00Z"}],
            }
        ],
    },
    "threads/invalid/line-mismatched-bounds.json": {
        "version": 1,
        "threads": [
            {
                "id": "thr-line-bad",
                "anchor": {"kind": "line", "file": "a.rs", "side": "RIGHT", "start": 5, "end": 6},
                "state": "open",
                "outdated": False,
                "category": "comment",
                "messages": [{"id": "m1", "author": "jpsyx", "authorRole": "human", "body": "hi", "createdAt": "2026-12-06T12:00:00Z", "updatedAt": "2026-12-06T12:00:00Z"}],
            }
        ],
    },
    "threads/invalid/file-anchor-with-lines.json": {
        "version": 1,
        "threads": [
            {
                "id": "thr-file-bad",
                "anchor": {"kind": "file", "file": "a.rs", "side": "RIGHT", "start": 1, "end": 1},
                "state": "open",
                "outdated": False,
                "category": "comment",
                "messages": [{"id": "m1", "author": "jpsyx", "authorRole": "human", "body": "hi", "createdAt": "2026-12-06T12:00:00Z", "updatedAt": "2026-12-06T12:00:00Z"}],
            }
        ],
    },
    "threads/invalid/diff-anchor-with-file.json": {
        "version": 1,
        "threads": [
            {
                "id": "thr-diff-bad",
                "anchor": {"kind": "diff", "file": "a.rs", "side": "RIGHT"},
                "state": "open",
                "outdated": False,
                "category": "comment",
                "messages": [{"id": "m1", "author": "jpsyx", "authorRole": "human", "body": "hi", "createdAt": "2026-12-06T12:00:00Z", "updatedAt": "2026-12-06T12:00:00Z"}],
            }
        ],
    },
    "threads/invalid/unsafe-path.json": {
        "version": 1,
        "threads": [
            {
                "id": "thr-unsafe",
                "anchor": {"kind": "file", "file": "../etc/passwd", "side": "RIGHT"},
                "state": "open",
                "outdated": False,
                "category": "comment",
                "messages": [{"id": "m1", "author": "jpsyx", "authorRole": "human", "body": "hi", "createdAt": "2026-12-06T12:00:00Z", "updatedAt": "2026-12-06T12:00:00Z"}],
            }
        ],
    },
    "threads/invalid/empty-body.json": {
        "version": 1,
        "threads": [
            {
                "id": "thr-empty-body",
                "anchor": {"kind": "diff", "file": None, "side": "RIGHT"},
                "state": "open",
                "outdated": False,
                "category": "comment",
                "messages": [{"id": "m1", "author": "jpsyx", "authorRole": "human", "body": "   ", "createdAt": "2026-12-06T12:00:00Z", "updatedAt": "2026-12-06T12:00:00Z"}],
            }
        ],
    },
    "threads/invalid/invalid-timestamp.json": {
        "version": 1,
        "threads": [
            {
                "id": "thr-bad-ts",
                "anchor": {"kind": "diff", "file": None, "side": "RIGHT"},
                "state": "open",
                "outdated": False,
                "category": "comment",
                "messages": [{"id": "m1", "author": "jpsyx", "authorRole": "human", "body": "hi", "createdAt": "2026-12-06 12:00:00", "updatedAt": "2026-12-06T12:00:00Z"}],
            }
        ],
    },
    "threads/invalid/unknown-property.json": {"version": 1, "threads": [], "extraField": True},
    "viewed/valid/empty.json": {"version": 1, "files": {}},
    "viewed/valid/all-states.json": {
        "version": 1,
        "files": {
            "src/a.ts": {
                "state": "VIEWED",
                "contentHash": "sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
                "updatedAt": "2026-12-06T12:00:00Z",
                "source": "local",
            },
            "src/b.ts": {
                "state": "UNVIEWED",
                "contentHash": None,
                "updatedAt": "2026-12-06T12:01:00Z",
                "source": "local",
            },
            "src/removed.ts": {
                "state": "DISMISSED",
                "contentHash": "deleted",
                "updatedAt": "2026-12-06T12:02:00Z",
                "source": "github",
            },
        },
    },
    "viewed/invalid/future-version.json": {"version": 2, "files": {}},
    "viewed/invalid/bad-state.json": {
        "version": 1,
        "files": {"src/a.ts": {"state": "REVIEWED", "contentHash": None, "updatedAt": "2026-12-06T12:00:00Z", "source": "local"}},
    },
    "viewed/invalid/bad-content-hash.json": {
        "version": 1,
        "files": {"src/a.ts": {"state": "VIEWED", "contentHash": "md5:1234", "updatedAt": "2026-12-06T12:00:00Z", "source": "local"}},
    },
    "viewed/invalid/unsafe-path.json": {
        "version": 1,
        "files": {".git/config": {"state": "VIEWED", "contentHash": None, "updatedAt": "2026-12-06T12:00:00Z", "source": "local"}},
    },
    "viewed/invalid/unknown-property.json": {"version": 1, "files": {}, "extra": 1},
    "guide/valid/empty.json": {
        "version": 1,
        "comparison": "develop",
        "generatedAt": "2026-12-06T12:00:00Z",
        "groups": [],
    },
    "guide/valid/multi-group.json": {
        "version": 1,
        "comparison": "develop",
        "generatedAt": "2026-12-06T12:00:00Z",
        "groups": [
            {
                "n": 1,
                "kind": "feature",
                "ticket": "AVA-412",
                "name": "review protocol core",
                "orient": "Adds canonical schemas and path helpers.",
                "files": [{"path": "src/a.ts", "tag": "schema validator"}],
            },
            {
                "n": 2,
                "kind": "generated",
                "ticket": None,
                "name": "Generated: review not required",
                "orient": "",
                "files": [{"path": "pnpm-lock.yaml", "tag": "lockfile"}],
            },
        ],
    },
    "guide/invalid/future-version.json": {"version": 2, "comparison": "develop", "generatedAt": "2026-12-06T12:00:00Z", "groups": []},
    "guide/invalid/duplicate-group-number.json": {
        "version": 1,
        "comparison": "develop",
        "generatedAt": "2026-12-06T12:00:00Z",
        "groups": [
            {"n": 1, "kind": "feature", "name": "one", "orient": "", "files": [{"path": "a.ts", "tag": "a"}]},
            {"n": 1, "kind": "feature", "name": "two", "orient": "", "files": [{"path": "b.ts", "tag": "b"}]},
        ],
    },
    "guide/invalid/duplicate-file-path.json": {
        "version": 1,
        "comparison": "develop",
        "generatedAt": "2026-12-06T12:00:00Z",
        "groups": [
            {"n": 1, "kind": "feature", "name": "one", "orient": "", "files": [{"path": "a.ts", "tag": "a"}]},
            {"n": 2, "kind": "feature", "name": "two", "orient": "", "files": [{"path": "a.ts", "tag": "dup"}]},
        ],
    },
    "guide/invalid/unsafe-path.json": {
        "version": 1,
        "comparison": "develop",
        "generatedAt": "2026-12-06T12:00:00Z",
        "groups": [{"n": 1, "kind": "feature", "name": "one", "orient": "", "files": [{"path": "/abs/a.ts", "tag": "bad"}]}],
    },
    "guide/invalid/unknown-property.json": {
        "version": 1,
        "comparison": "develop",
        "generatedAt": "2026-12-06T12:00:00Z",
        "groups": [],
        "extra": "nope",
    },
}

for rel, payload in fixtures.items():
    target = base / rel
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
print(f"Wrote {len(fixtures)} fixtures.")
PY
```

- [ ] **Step 3: Verify every fixture parses and matches expectations count**

Run:
```bash
python3 - <<'PY'
import json
from pathlib import Path
base = Path("agent-skills/public-skills/review-protocol/fixtures")
expectations = json.loads((base / "invalid_expectations.json").read_text(encoding="utf-8"))
for kind, expected_map in expectations.items():
    actual = sorted(p.name for p in (base / kind / "invalid").glob("*.json"))
    assert actual == sorted(expected_map), f"{kind}: {actual} != {sorted(expected_map)}"
print("Fixture inventory verified.")
PY
```
Expected: `Fixture inventory verified.`

- [ ] **Step 4: Commit Task 2**

```bash
git add agent-skills/public-skills/review-protocol/fixtures/
git commit -m "test(review-protocol): add language-neutral path and schema conformance fixtures"
```

---

### Task 3: Pure Addressing Module (`addressing.py`) and Path Conformance Tests

**Files:**
- Create: `agent-skills/public-skills/review-protocol/tools/review_store_lib/__init__.py`
- Create: `agent-skills/public-skills/review-protocol/tools/review_store_lib/addressing.py`
- Create: `agent-skills/public-skills/review-protocol/tools/tests/__init__.py`
- Create: `agent-skills/public-skills/review-protocol/tools/tests/test_addressing.py`

- [ ] **Step 1: Write failing conformance tests in `tools/tests/test_addressing.py`**

Create empty `tools/review_store_lib/__init__.py` and `tools/tests/__init__.py`, then write `tools/tests/test_addressing.py`:

```python
"""Conformance and Git integration tests for review_store_lib.addressing."""

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parents[1]
FIXTURES_DIR = Path(__file__).resolve().parents[2] / "fixtures"
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from review_store_lib import addressing  # noqa: E402


class TestAddressingConformance(unittest.TestCase):
    """Verify byte-exact compliance against fixtures/paths.json."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.vectors = json.loads(
            (FIXTURES_DIR / "paths.json").read_text(encoding="utf-8")
        )

    def test_slugify_vectors(self) -> None:
        for case in self.vectors["slugifyCases"]:
            with self.subTest(input=case["input"]):
                actual = addressing.slugify(
                    case["input"], case["maxLen"], case["fallback"]
                )
                self.assertEqual(actual, case["expected"])

    def test_origin_url_vectors(self) -> None:
        for case in self.vectors["originUrlCases"]:
            with self.subTest(url=case["url"]):
                parsed = addressing.parse_origin_owner_repo(case["url"])
                expected = tuple(case["expected"]) if case["expected"] else None
                self.assertEqual(parsed, expected)

    def test_review_path_vectors(self) -> None:
        for case in self.vectors["reviewPathCases"]:
            with self.subTest(name=case["name"]):
                resolved = addressing.create_review_paths_from_inputs(
                    xdg_state_home=case["xdgStateHome"],
                    home_dir=Path(case["home"]),
                    origin_url=case["originUrl"],
                    common_git_dir=Path(case["commonGitDir"]),
                    branch=case["branch"],
                    comparison=case["comparison"],
                )
                self.assertEqual(resolved.repo_key, case["expectedRepoKey"])
                self.assertEqual(resolved.branch_key, case["expectedBranchKey"])
                self.assertEqual(resolved.scope_key, case["expectedScopeKey"])
                self.assertEqual(resolved.scope_slug, case["expectedScopeSlug"])
                self.assertEqual(resolved.pdf_name, case["expectedPdfName"])
                self.assertEqual(str(resolved.review_dir), case["expectedReviewDir"])

    def test_safe_repo_path_validation(self) -> None:
        for good in ("src/a.ts", ".github/workflows/ci.yml", ".gitignore", "a/b.gitkeep"):
            self.assertTrue(addressing.is_safe_repo_path(good), good)
        for bad in (
            "",
            "/etc/passwd",
            "src/",
            "src//a.ts",
            "./a.ts",
            "a/./b.ts",
            "../a.ts",
            "a/../b.ts",
            ".git/config",
            "sub/.GIT/HEAD",
            "a\\b.ts",
            "a\nb.ts",
            "a\x00b.ts",
        ):
            self.assertFalse(addressing.is_safe_repo_path(bad), repr(bad))


class TestGitResolution(unittest.TestCase):
    """Verify Git repo, default base branch, and worktree common-dir sharing."""

    def test_local_repo_and_linked_worktree_share_repo_key(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            main_repo = tmp_path / "plain-project"
            main_repo.mkdir()
            subprocess.run(["git", "init", "-b", "develop"], cwd=main_repo, check=True, capture_output=True)
            subprocess.run(["git", "config", "user.email", "t@example.com"], cwd=main_repo, check=True)
            subprocess.run(["git", "config", "user.name", "Test"], cwd=main_repo, check=True)
            (main_repo / "README.md").write_text("hi\n", encoding="utf-8")
            subprocess.run(["git", "add", "README.md"], cwd=main_repo, check=True)
            subprocess.run(["git", "commit", "-m", "init"], cwd=main_repo, check=True, capture_output=True)
            wt_dir = tmp_path / "wt-feature"
            subprocess.run(
                ["git", "worktree", "add", "-b", "feat/demo", str(wt_dir)],
                cwd=main_repo,
                check=True,
                capture_output=True,
            )

            env = {"XDG_STATE_HOME": str(tmp_path / "state"), "HOME": str(tmp_path / "home")}
            main_paths = addressing.resolve_review_paths_from_git(main_repo, None, env)
            wt_paths = addressing.resolve_review_paths_from_git(wt_dir, None, env)

            self.assertEqual(main_paths.repo_key, wt_paths.repo_key)
            self.assertTrue(main_paths.repo_key.startswith("_local/plain-project-"))
            self.assertEqual(wt_paths.comparison, "develop")
            self.assertEqual(wt_paths.branch, "feat/demo")


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 2: Run test to verify it fails**

Run: `python3 -m unittest agent-skills/public-skills/review-protocol/tools/tests/test_addressing.py -v`
Expected: FAIL with `ImportError` (cannot import `addressing`).

- [ ] **Step 3: Implement `agent-skills/public-skills/review-protocol/tools/review_store_lib/addressing.py`**

```python
"""Deterministic XDG state addressing, slugging, hashing, and Git inspection."""

from __future__ import annotations

import os
import re
import subprocess
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path

APP_NAMESPACE = "ava-review"
FNV1A_OFFSET_BASIS = 0x811C9DC5
FNV1A_PRIME = 0x01000193
WORKTREE_SCOPES = frozenset({".", "working", "staged"})

_URL_REMOTE_RE = re.compile(
    r"^(?:ssh|https|http|git)://(?:[^/@\s]+@)?[^/:\s]+(?::\d+)?/(.+)$"
)
_SCP_REMOTE_RE = re.compile(r"^(?:[^/@:\s]+@)?[^/:\s]+:([^/\s].*)$")


@dataclass(frozen=True)
class ReviewPaths:
    """Resolved deterministic directory and metadata for one review scope."""

    xdg_state_root: Path
    repo_key: str
    branch_key: str
    scope_key: str
    branch: str
    comparison: str
    scope_slug: str
    pdf_name: str
    review_dir: Path

    def to_dict(self) -> dict[str, str]:
        """Serialize resolved paths to the JSON contract for resolve-dir."""
        return {
            "reviewDir": str(self.review_dir),
            "repoKey": self.repo_key,
            "branchKey": self.branch_key,
            "scopeKey": self.scope_key,
            "branch": self.branch,
            "comparison": self.comparison,
            "scopeSlug": self.scope_slug,
            "pdfName": self.pdf_name,
        }


def fnv1a_32_hex(payload: bytes) -> str:
    """Compute 32-bit FNV-1a digest formatted as 8 lowercase hex characters."""
    digest = FNV1A_OFFSET_BASIS
    for byte_value in payload:
        digest ^= byte_value
        digest = (digest * FNV1A_PRIME) & 0xFFFFFFFF
    return f"{digest:08x}"


def slugify(value: str, max_len: int, fallback: str) -> str:
    """Fold to lowercase ASCII alphanumerics separated by single dashes."""
    chars: list[str] = []
    previous_was_dash = False
    for character in value:
        code = ord(character)
        if 65 <= code <= 90:
            character = chr(code + 32)
            code += 32
        if (97 <= code <= 122) or (48 <= code <= 57):
            chars.append(character)
            previous_was_dash = False
        elif not previous_was_dash and chars:
            chars.append("-")
            previous_was_dash = True
    slug = "".join(chars).rstrip("-")
    if len(slug) > max_len:
        slug = slug[:max_len].rstrip("-")
    return slug or fallback


def is_safe_repo_path(path_text: str) -> bool:
    """Return True iff path_text is a safe POSIX repo-relative file path."""
    if not isinstance(path_text, str) or not path_text:
        return False
    if path_text.startswith("/") or path_text.endswith("/"):
        return False
    if any(bad in path_text for bad in ("\\", "\x00", "\r", "\n")):
        return False
    for segment in path_text.split("/"):
        if segment in ("", ".", "..") or segment.lower() == ".git":
            return False
    return True


def _is_valid_remote_segment(segment: str) -> bool:
    if segment in ("", ".", "..") or "/" in segment or "\\" in segment:
        return False
    return all(33 <= ord(ch) <= 126 for ch in segment)


def parse_origin_owner_repo(origin_url: str) -> tuple[str, str] | None:
    """Parse a two-segment lowercased (owner, repo) pair from a Git remote URL."""
    trimmed = origin_url.strip()
    if not trimmed:
        return None
    match = _URL_REMOTE_RE.match(trimmed) or _SCP_REMOTE_RE.match(trimmed)
    if not match:
        return None
    raw_path = match.group(1)
    if raw_path.endswith("/"):
        raw_path = raw_path[:-1]
    if raw_path.lower().endswith(".git"):
        raw_path = raw_path[:-4]
    parts = raw_path.split("/")
    if len(parts) != 2:
        return None
    owner, repo = parts[0], parts[1]
    if not _is_valid_remote_segment(owner) or not _is_valid_remote_segment(repo):
        return None
    return owner.lower(), repo.lower()


def resolve_xdg_state_root(xdg_state_home: str | None, home_dir: Path) -> Path:
    """Resolve <XDG_STATE_HOME>/ava-review when absolute, else ~/.local/state/ava-review."""
    if xdg_state_home and Path(xdg_state_home).is_absolute():
        return Path(xdg_state_home) / APP_NAMESPACE
    return home_dir / ".local" / "state" / APP_NAMESPACE


def build_repo_key(origin_url: str | None, common_git_dir: Path) -> str:
    """Build <owner>/<repo> from origin URL or _local/<slug>-<hash8> fallback."""
    if origin_url:
        parsed = parse_origin_owner_repo(origin_url)
        if parsed is not None:
            return f"{parsed[0]}/{parsed[1]}"
    dir_name = (
        common_git_dir.parent.name
        if common_git_dir.name == ".git" and common_git_dir.parent.name
        else common_git_dir.name
    )
    dir_slug = slugify(dir_name, 32, "repo")
    root_hash = fnv1a_32_hex(str(common_git_dir).encode("utf-8"))
    return f"_local/{dir_slug}-{root_hash}"


def build_branch_key(branch: str) -> tuple[str, str]:
    """Return (branch_slug, branch_key) for branch."""
    branch_slug = slugify(branch, 40, "branch")
    branch_hash = fnv1a_32_hex(branch.encode("utf-8"))
    return branch_slug, f"{branch_slug}-{branch_hash}"


def build_scope_parts(comparison: str) -> tuple[str, str, str]:
    """Return (canonical_comparison, scope_slug, scope_key) for comparison."""
    canonical = comparison.strip()
    if not canonical:
        raise ValueError("Comparison scope must not be empty.")
    if canonical == ".":
        return ".", "dot", "dot"
    if canonical in ("working", "staged"):
        return canonical, canonical, canonical
    scope_slug = f"at-{slugify(canonical, 37, 'diff')}"
    scope_hash = fnv1a_32_hex(canonical.encode("utf-8"))
    return canonical, scope_slug, f"{scope_slug}-{scope_hash}"


def create_review_paths_from_inputs(
    *,
    xdg_state_home: str | None,
    home_dir: Path,
    origin_url: str | None,
    common_git_dir: Path,
    branch: str,
    comparison: str,
) -> ReviewPaths:
    """Pure constructor computing all review path components from resolved inputs."""
    state_root = resolve_xdg_state_root(xdg_state_home, home_dir)
    repo_key = build_repo_key(origin_url, common_git_dir)
    branch_slug, branch_key = build_branch_key(branch)
    canonical_comparison, scope_slug, scope_key = build_scope_parts(comparison)
    pdf_name = f"{branch_slug}--{scope_slug}-walkthrough.pdf"
    review_dir = state_root / repo_key / branch_key / scope_key
    return ReviewPaths(
        xdg_state_root=state_root,
        repo_key=repo_key,
        branch_key=branch_key,
        scope_key=scope_key,
        branch=branch,
        comparison=canonical_comparison,
        scope_slug=scope_slug,
        pdf_name=pdf_name,
        review_dir=review_dir,
    )


def run_git(repo_dir: Path, args: list[str], *, check: bool = True) -> subprocess.CompletedProcess[str]:
    """Run git in repo_dir with repository override env vars cleared."""
    clean_env = {
        key: value
        for key, value in os.environ.items()
        if key
        not in {
            "GIT_DIR",
            "GIT_WORK_TREE",
            "GIT_INDEX_FILE",
            "GIT_OBJECT_DIRECTORY",
            "GIT_ALTERNATE_OBJECT_DIRECTORIES",
            "GIT_COMMON_DIR",
            "GIT_SHALLOW_FILE",
            "GIT_PREFIX",
        }
    }
    return subprocess.run(
        ["git", *args],
        cwd=repo_dir,
        env=clean_env,
        capture_output=True,
        text=True,
        check=check,
    )


def resolve_default_comparison(repo_root: Path) -> str:
    """Resolve default base branch: develop, origin/develop, main, origin/main, else main."""
    candidates = (
        ("refs/heads/develop", "develop"),
        ("refs/remotes/origin/develop", "origin/develop"),
        ("refs/heads/main", "main"),
        ("refs/remotes/origin/main", "origin/main"),
    )
    for ref_path, label in candidates:
        result = run_git(repo_root, ["rev-parse", "--verify", "--quiet", ref_path], check=False)
        if result.returncode == 0:
            return label
    return "main"


def resolve_current_branch(repo_root: Path) -> str:
    """Return active branch name or detached-<short-12-sha> when HEAD is detached."""
    symbolic = run_git(repo_root, ["symbolic-ref", "--quiet", "--short", "HEAD"], check=False)
    if symbolic.returncode == 0 and symbolic.stdout.strip():
        return symbolic.stdout.strip()
    head_sha = run_git(repo_root, ["rev-parse", "--short=12", "HEAD"], check=False)
    if head_sha.returncode == 0 and head_sha.stdout.strip():
        return f"detached-{head_sha.stdout.strip()}"
    return "detached-unborn"


def resolve_repo_root(start_dir: Path) -> Path:
    """Resolve the repository worktree root for start_dir."""
    completed = run_git(start_dir, ["rev-parse", "--show-toplevel"])
    return Path(completed.stdout.strip()).resolve()


def resolve_common_git_dir(repo_root: Path) -> Path:
    """Resolve the canonicalized absolute common .git directory for repo_root."""
    completed = run_git(repo_root, ["rev-parse", "--path-format=absolute", "--git-common-dir"])
    return Path(completed.stdout.strip()).resolve()


def read_origin_url(repo_root: Path) -> str | None:
    """Return git remote origin URL when configured, else None."""
    completed = run_git(repo_root, ["remote", "get-url", "origin"], check=False)
    if completed.returncode != 0:
        return None
    return completed.stdout.strip() or None


def list_local_branch_keys(repo_root: Path) -> set[str]:
    """Return exact <branch-key> strings for every local branch under refs/heads."""
    completed = run_git(
        repo_root, ["for-each-ref", "--format=%(refname:short)", "refs/heads"]
    )
    return {
        build_branch_key(branch.strip())[1]
        for branch in completed.stdout.splitlines()
        if branch.strip()
    }


def resolve_review_paths_from_git(
    start_dir: Path,
    comparison: str | None,
    env: Mapping[str, str] | None = None,
) -> ReviewPaths:
    """Inspect Git state at start_dir and compute canonical ReviewPaths."""
    active_env = os.environ if env is None else env
    repo_root = resolve_repo_root(start_dir)
    common_git_dir = resolve_common_git_dir(repo_root)
    origin_url = read_origin_url(repo_root)
    branch = resolve_current_branch(repo_root)
    selected_comparison = (
        comparison.strip()
        if comparison and comparison.strip()
        else resolve_default_comparison(repo_root)
    )
    home_dir = Path(active_env.get("HOME", str(Path.home())))
    return create_review_paths_from_inputs(
        xdg_state_home=active_env.get("XDG_STATE_HOME"),
        home_dir=home_dir,
        origin_url=origin_url,
        common_git_dir=common_git_dir,
        branch=branch,
        comparison=selected_comparison,
    )
```

- [ ] **Step 4: Run test to verify it passes**

Run: `python3 -m unittest agent-skills/public-skills/review-protocol/tools/tests/test_addressing.py -v`
Expected: PASS (all 5 tests OK).

- [ ] **Step 5: Commit Task 3**

```bash
git add agent-skills/public-skills/review-protocol/tools/
git commit -m "feat(review-protocol): implement deterministic XDG addressing module and conformance tests"
```

---

### Task 4: Pure Schema Validator (`schema_validation.py`) and Fixture Tests

**Files:**
- Create: `agent-skills/public-skills/review-protocol/tools/review_store_lib/schema_validation.py`
- Create: `agent-skills/public-skills/review-protocol/tools/tests/test_validation.py`

- [ ] **Step 1: Write failing conformance tests in `tools/tests/test_validation.py`**

```python
"""Conformance tests validating all fixtures against schema_validation and schemas."""

from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parents[1]
PROTOCOL_DIR = Path(__file__).resolve().parents[2]
FIXTURES_DIR = PROTOCOL_DIR / "fixtures"
SCHEMAS_DIR = PROTOCOL_DIR / "schemas"
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from review_store_lib import schema_validation  # noqa: E402


class TestSchemaValidationFixtures(unittest.TestCase):
    """Run every valid and invalid conformance fixture for threads, viewed, guide."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.expectations = json.loads(
            (FIXTURES_DIR / "invalid_expectations.json").read_text(encoding="utf-8")
        )

    def test_all_valid_fixtures_pass(self) -> None:
        for kind in ("threads", "viewed", "guide"):
            for path in sorted((FIXTURES_DIR / kind / "valid").glob("*.json")):
                with self.subTest(kind=kind, fixture=path.name):
                    errors = schema_validation.validate_file(kind, path)
                    self.assertEqual(errors, [], f"unexpected errors: {errors}")

    def test_all_invalid_fixtures_fail_with_expected_diagnostic(self) -> None:
        for kind, expected_map in self.expectations.items():
            for filename, expected_substring in expected_map.items():
                path = FIXTURES_DIR / kind / "invalid" / filename
                with self.subTest(kind=kind, fixture=filename):
                    errors = schema_validation.validate_file(kind, path)
                    self.assertTrue(errors, f"expected errors for {path}")
                    joined = "\n".join(errors).lower()
                    self.assertIn(expected_substring.lower(), joined)

    def test_future_version_raises_version_error_on_check_envelope(self) -> None:
        with self.assertRaises(schema_validation.UnsupportedVersionError) as ctx:
            schema_validation.check_envelope_version({"version": 2})
        self.assertIn("version 2", str(ctx.exception))

    def test_schema_files_have_draft_2020_12_and_closed_objects(self) -> None:
        for kind in ("threads", "viewed", "guide"):
            schema = json.loads((SCHEMAS_DIR / f"{kind}.schema.json").read_text(encoding="utf-8"))
            self.assertEqual(schema["$schema"], "https://json-schema.org/draft/2020-12/schema")
            self.assertEqual(schema["properties"]["version"]["const"], 1)
            self.assertIs(schema["additionalProperties"], False)


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 2: Run test to verify it fails**

Run: `python3 -m unittest agent-skills/public-skills/review-protocol/tools/tests/test_validation.py -v`
Expected: FAIL with `ImportError` (cannot import `schema_validation`).

- [ ] **Step 3: Implement `agent-skills/public-skills/review-protocol/tools/review_store_lib/schema_validation.py`**

```python
"""Pure v1 envelope and cross-field schema validators for protocol JSON files."""

from __future__ import annotations

import json
import re
from datetime import datetime
from pathlib import Path
from typing import Any

from review_store_lib.addressing import is_safe_repo_path

SUPPORTED_VERSION = 1
ALLOWED_ANCHOR_KINDS = frozenset({"line", "range", "file", "diff"})
ALLOWED_SIDES = frozenset({"LEFT", "RIGHT"})
ALLOWED_THREAD_STATES = frozenset({"open", "resolved"})
ALLOWED_CATEGORIES = frozenset({"comment", "finding", "explainer"})
ALLOWED_SEVERITIES = frozenset({"critical", "high", "medium", "low", "nit"})
ALLOWED_ROLES = frozenset({"human", "agent"})
ALLOWED_VIEWED_STATES = frozenset({"VIEWED", "UNVIEWED", "DISMISSED"})
ALLOWED_VIEWED_SOURCES = frozenset({"local", "github"})

_ISO_TZ_RE = re.compile(
    r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$"
)
_COMMIT_OID_RE = re.compile(r"^(?:[0-9a-f]{40}|[0-9a-f]{64})$")
_SHA256_HASH_RE = re.compile(r"^sha256:[0-9a-f]{64}$")


class UnsupportedVersionError(ValueError):
    """Raised when a state file declares a newer version than v1."""


def is_positive_int(value: Any) -> bool:
    """Return True iff value is a positive integer (excluding booleans)."""
    return isinstance(value, int) and not isinstance(value, bool) and value >= 1


def is_nonempty_str(value: Any) -> bool:
    """Return True iff value is a string containing non-whitespace characters."""
    return isinstance(value, str) and bool(value.strip())


def is_iso8601_with_tz(value: Any) -> bool:
    """Return True iff value is a valid RFC 3339 / ISO-8601 timestamp with timezone."""
    if not isinstance(value, str) or not _ISO_TZ_RE.match(value):
        return False
    try:
        datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return False
    return True


def check_envelope_version(data: Any) -> list[str]:
    """Validate top-level object and version == 1; raise UnsupportedVersionError if > 1."""
    if not isinstance(data, dict):
        return ["top-level value must be a JSON object"]
    version = data.get("version")
    if isinstance(version, bool) or not isinstance(version, int):
        return ["missing or non-integer 'version' field (expected 1)"]
    if version > SUPPORTED_VERSION:
        raise UnsupportedVersionError(
            f"file uses format version {version}, but this tool supports up to "
            f"version {SUPPORTED_VERSION} (upgrade before writing)"
        )
    if version < SUPPORTED_VERSION:
        return [f"unsupported format version {version} (expected {SUPPORTED_VERSION})"]
    return []


def _check_allowed_keys(
    mapping: dict[str, Any], allowed: frozenset[str], where: str, errors: list[str]
) -> None:
    for key in sorted(mapping.keys() - allowed):
        errors.append(f"{where}: unknown field '{key}'")


def _validate_anchor(anchor: Any, where: str, errors: list[str]) -> None:
    if not isinstance(anchor, dict):
        errors.append(f"{where}.anchor: must be an object")
        return
    _check_allowed_keys(
        anchor,
        frozenset({"kind", "file", "side", "start", "end", "commit", "snapshot"}),
        f"{where}.anchor",
        errors,
    )
    kind = anchor.get("kind")
    if kind not in ALLOWED_ANCHOR_KINDS:
        errors.append(f"{where}.anchor.kind: must be one of {sorted(ALLOWED_ANCHOR_KINDS)}")
        return
    if anchor.get("side") not in ALLOWED_SIDES:
        errors.append(f"{where}.anchor.side: must be 'LEFT' or 'RIGHT'")
    commit = anchor.get("commit")
    if commit is not None and (not isinstance(commit, str) or not _COMMIT_OID_RE.match(commit)):
        errors.append(f"{where}.anchor.commit: must be null or 40/64 lowercase hex chars")
    snapshot = anchor.get("snapshot")
    if snapshot is not None and not isinstance(snapshot, str):
        errors.append(f"{where}.anchor.snapshot: must be null or string")
    _validate_anchor_bounds(anchor, kind, where, errors)


def _validate_anchor_bounds(
    anchor: dict[str, Any], kind: str, where: str, errors: list[str]
) -> None:
    file_path = anchor.get("file")
    start = anchor.get("start")
    end = anchor.get("end")
    if kind == "diff":
        if file_path is not None:
            errors.append(f"{where}.anchor.file: must be null for 'diff' anchor")
    elif not is_safe_repo_path(file_path):
        errors.append(f"{where}.anchor.file: must be a safe repo-relative path")

    if kind in ("file", "diff"):
        if start is not None or end is not None:
            errors.append(f"{where}.anchor: start and end must be null for '{kind}' anchor")
        return

    if not is_positive_int(start) or not is_positive_int(end):
        errors.append(f"{where}.anchor: start and end must be positive integers for '{kind}'")
        return
    if kind == "line" and end != start:
        errors.append(f"{where}.anchor.end: must equal start ({start}) for 'line' anchor")
    if kind == "range" and start >= end:
        errors.append(f"{where}.anchor.start: must be strictly less than end for 'range' anchor")


def _validate_message(
    message: Any, where: str, seen_message_ids: set[str], errors: list[str]
) -> None:
    if not isinstance(message, dict):
        errors.append(f"{where}: must be an object")
        return
    _check_allowed_keys(
        message,
        frozenset({"id", "author", "authorRole", "body", "createdAt", "updatedAt"}),
        where,
        errors,
    )
    message_id = message.get("id")
    if not is_nonempty_str(message_id):
        errors.append(f"{where}.id: must be a non-empty string")
    elif message_id in seen_message_ids:
        errors.append(f"{where}.id: duplicate message id '{message_id}'")
    else:
        seen_message_ids.add(message_id)
    if not is_nonempty_str(message.get("author")):
        errors.append(f"{where}.author: must be a non-empty string")
    if message.get("authorRole") not in ALLOWED_ROLES:
        errors.append(f"{where}.authorRole: must be 'human' or 'agent'")
    if not is_nonempty_str(message.get("body")):
        errors.append(f"{where}.body: must be a non-empty string")
    for field_name in ("createdAt", "updatedAt"):
        if not is_iso8601_with_tz(message.get(field_name)):
            errors.append(f"{where}.{field_name}: must be a valid ISO-8601 timestamp with timezone")


def _validate_thread(
    thread: Any,
    where: str,
    seen_thread_ids: set[str],
    seen_message_ids: set[str],
    errors: list[str],
) -> None:
    if not isinstance(thread, dict):
        errors.append(f"{where}: must be an object")
        return
    _check_allowed_keys(
        thread,
        frozenset({"id", "anchor", "state", "outdated", "category", "severity", "messages"}),
        where,
        errors,
    )
    thread_id = thread.get("id")
    if not is_nonempty_str(thread_id):
        errors.append(f"{where}.id: must be a non-empty string")
    elif thread_id in seen_thread_ids:
        errors.append(f"{where}.id: duplicate thread id '{thread_id}'")
    else:
        seen_thread_ids.add(thread_id)
    _validate_anchor(thread.get("anchor"), where, errors)
    if thread.get("state") not in ALLOWED_THREAD_STATES:
        errors.append(f"{where}.state: must be 'open' or 'resolved'")
    if not isinstance(thread.get("outdated"), bool):
        errors.append(f"{where}.outdated: must be a boolean")
    if thread.get("category") not in ALLOWED_CATEGORIES:
        errors.append(f"{where}.category: must be one of {sorted(ALLOWED_CATEGORIES)}")
    severity = thread.get("severity")
    if severity is not None and severity not in ALLOWED_SEVERITIES:
        errors.append(f"{where}.severity: must be null or one of {sorted(ALLOWED_SEVERITIES)}")
    messages = thread.get("messages")
    if not isinstance(messages, list) or not messages:
        errors.append(f"{where}.messages: must be a non-empty array")
        return
    for msg_index, message in enumerate(messages):
        _validate_message(message, f"{where}.messages[{msg_index}]", seen_message_ids, errors)


def validate_threads_document(data: Any) -> list[str]:
    """Validate a decoded threads.json object against all v1 rules."""
    try:
        errors = check_envelope_version(data)
    except UnsupportedVersionError as exc:
        return [str(exc)]
    if errors:
        return errors
    _check_allowed_keys(data, frozenset({"version", "threads"}), "root", errors)
    threads = data.get("threads")
    if not isinstance(threads, list):
        errors.append("root.threads: must be an array")
        return errors
    seen_thread_ids: set[str] = set()
    seen_message_ids: set[str] = set()
    for thread_index, thread in enumerate(threads):
        _validate_thread(
            thread, f"threads[{thread_index}]", seen_thread_ids, seen_message_ids, errors
        )
    return errors


def _is_valid_content_hash(value: Any) -> bool:
    if value is None or value == "deleted":
        return True
    return isinstance(value, str) and bool(_SHA256_HASH_RE.match(value))


def validate_viewed_document(data: Any) -> list[str]:
    """Validate a decoded viewed.json object against all v1 rules."""
    try:
        errors = check_envelope_version(data)
    except UnsupportedVersionError as exc:
        return [str(exc)]
    if errors:
        return errors
    _check_allowed_keys(data, frozenset({"version", "files"}), "root", errors)
    files = data.get("files")
    if not isinstance(files, dict):
        errors.append("root.files: must be an object")
        return errors
    for path_key, entry in files.items():
        where = f"files[{path_key!r}]"
        if not is_safe_repo_path(path_key):
            errors.append(f"{where}: key must be a safe repo-relative path")
        if not isinstance(entry, dict):
            errors.append(f"{where}: must be an object")
            continue
        _check_allowed_keys(
            entry, frozenset({"state", "contentHash", "updatedAt", "source"}), where, errors
        )
        if entry.get("state") not in ALLOWED_VIEWED_STATES:
            errors.append(f"{where}.state: must be one of {sorted(ALLOWED_VIEWED_STATES)}")
        if "contentHash" not in entry or not _is_valid_content_hash(entry.get("contentHash")):
            errors.append(f"{where}.contentHash: must be null, 'deleted', or 'sha256:<64-hex>'")
        if not is_iso8601_with_tz(entry.get("updatedAt")):
            errors.append(f"{where}.updatedAt: must be a valid ISO-8601 timestamp with timezone")
        if entry.get("source") not in ALLOWED_VIEWED_SOURCES:
            errors.append(f"{where}.source: must be 'local' or 'github'")
    return errors


def _validate_guide_group(
    group: Any,
    where: str,
    seen_group_numbers: set[int],
    seen_file_paths: set[str],
    errors: list[str],
) -> None:
    if not isinstance(group, dict):
        errors.append(f"{where}: must be an object")
        return
    _check_allowed_keys(
        group, frozenset({"n", "kind", "ticket", "name", "orient", "files"}), where, errors
    )
    group_number = group.get("n")
    if not is_positive_int(group_number):
        errors.append(f"{where}.n: must be a positive integer")
    elif group_number in seen_group_numbers:
        errors.append(f"{where}.n: duplicate group number {group_number}")
    else:
        seen_group_numbers.add(group_number)
    if not is_nonempty_str(group.get("kind")):
        errors.append(f"{where}.kind: must be a non-empty string")
    ticket = group.get("ticket")
    if ticket is not None and not is_nonempty_str(ticket):
        errors.append(f"{where}.ticket: must be null or a non-empty string")
    if not is_nonempty_str(group.get("name")):
        errors.append(f"{where}.name: must be a non-empty string")
    if not isinstance(group.get("orient"), str):
        errors.append(f"{where}.orient: must be a string")
    files = group.get("files")
    if not isinstance(files, list):
        errors.append(f"{where}.files: must be an array")
        return
    for file_index, entry in enumerate(files):
        f_where = f"{where}.files[{file_index}]"
        if not isinstance(entry, dict):
            errors.append(f"{f_where}: must be an object")
            continue
        _check_allowed_keys(entry, frozenset({"path", "tag"}), f_where, errors)
        file_path = entry.get("path")
        if not is_safe_repo_path(file_path):
            errors.append(f"{f_where}.path: must be a safe repo-relative path")
        elif file_path in seen_file_paths:
            errors.append(f"{f_where}.path: duplicate file path '{file_path}'")
        else:
            seen_file_paths.add(file_path)
        if not isinstance(entry.get("tag"), str):
            errors.append(f"{f_where}.tag: must be a string")


def validate_guide_document(data: Any) -> list[str]:
    """Validate a decoded guide.json object against all v1 rules."""
    try:
        errors = check_envelope_version(data)
    except UnsupportedVersionError as exc:
        return [str(exc)]
    if errors:
        return errors
    _check_allowed_keys(
        data, frozenset({"version", "comparison", "generatedAt", "groups"}), "root", errors
    )
    if not is_nonempty_str(data.get("comparison")):
        errors.append("root.comparison: must be a non-empty string")
    if not is_iso8601_with_tz(data.get("generatedAt")):
        errors.append("root.generatedAt: must be a valid ISO-8601 timestamp with timezone")
    groups = data.get("groups")
    if not isinstance(groups, list):
        errors.append("root.groups: must be an array")
        return errors
    seen_group_numbers: set[int] = set()
    seen_file_paths: set[str] = set()
    for group_index, group in enumerate(groups):
        _validate_guide_group(
            group, f"groups[{group_index}]", seen_group_numbers, seen_file_paths, errors
        )
    return errors


def validate_document(kind: str, data: Any) -> list[str]:
    """Dispatch validation by schema kind ('threads', 'viewed', or 'guide')."""
    if kind == "threads":
        return validate_threads_document(data)
    if kind == "viewed":
        return validate_viewed_document(data)
    if kind == "guide":
        return validate_guide_document(data)
    raise ValueError(f"Unknown schema kind: {kind!r}")


def validate_file(kind: str, path: Path) -> list[str]:
    """Read path as UTF-8 JSON and validate it against kind."""
    try:
        raw_text = path.read_text(encoding="utf-8")
    except OSError as exc:
        return [f"could not read {path}: {exc}"]
    try:
        data = json.loads(raw_text)
    except json.JSONDecodeError as exc:
        return [f"invalid JSON at line {exc.lineno} col {exc.colno}: {exc.msg}"]
    return validate_document(kind, data)
```

- [ ] **Step 4: Run test to verify it passes**

Run: `python3 -m unittest agent-skills/public-skills/review-protocol/tools/tests/test_validation.py -v`
Expected: PASS (all 4 test methods and every fixture subtest OK).

- [ ] **Step 5: Commit Task 4**

```bash
git add agent-skills/public-skills/review-protocol/tools/review_store_lib/schema_validation.py agent-skills/public-skills/review-protocol/tools/tests/test_validation.py
git commit -m "feat(review-protocol): implement v1 schema validators and fixture conformance suite"
```

---

### Task 5: Advisory Lockfile and Atomic JSON Storage (`storage.py`) + Concurrency Tests

**Files:**
- Create: `agent-skills/public-skills/review-protocol/tools/review_store_lib/storage.py`
- Create: `agent-skills/public-skills/review-protocol/tools/tests/test_storage_concurrency.py`

- [ ] **Step 1: Write failing concurrency and atomicity tests in `tools/tests/test_storage_concurrency.py`**

```python
"""Tests for advisory lockfiles, stale eviction, atomic writes, and version gating."""

from __future__ import annotations

import json
import multiprocessing
import os
import stat
import sys
import tempfile
import time
import unittest
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parents[1]
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from review_store_lib import schema_validation, storage  # noqa: E402


def _append_worker(target_str: str, worker_id: int, count: int) -> None:
    target = Path(target_str)
    for item_index in range(count):
        def mutate(doc: dict) -> tuple[dict, None]:
            doc["threads"].append(
                {
                    "id": f"thr-{worker_id}-{item_index}",
                    "anchor": {"kind": "diff", "file": None, "side": "RIGHT", "start": None, "end": None},
                    "state": "open",
                    "outdated": False,
                    "category": "comment",
                    "messages": [
                        {
                            "id": f"msg-{worker_id}-{item_index}",
                            "author": f"w{worker_id}",
                            "authorRole": "agent",
                            "body": "hello",
                            "createdAt": "2026-12-06T12:00:00Z",
                            "updatedAt": "2026-12-06T12:00:00Z",
                        }
                    ],
                }
            )
            return doc, None

        storage.mutate_json_locked(
            target,
            kind="threads",
            default_factory=lambda: {"version": 1, "threads": []},
            mutator=mutate,
        )


class TestStorageConcurrency(unittest.TestCase):
    """Verify lock exclusivity, stale eviction, atomic replacement, and permissions."""

    def test_multiprocess_concurrent_writes_lose_no_records(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "review" / "threads.json"
            ctx = multiprocessing.get_context("spawn")
            workers = [
                ctx.Process(target=_append_worker, args=(str(target), idx, 8))
                for idx in range(4)
            ]
            for proc in workers:
                proc.start()
            for proc in workers:
                proc.join(timeout=20)
                self.assertEqual(proc.exitcode, 0)

            payload = json.loads(target.read_text(encoding="utf-8"))
            self.assertEqual(len(payload["threads"]), 32)
            self.assertEqual(
                stat.S_IMODE(target.stat().st_mode), 0o600
            )
            self.assertEqual(
                stat.S_IMODE(target.parent.stat().st_mode), 0o700
            )
            leftovers = [p for p in target.parent.iterdir() if p.name.endswith(".tmp") or p.name.endswith(".lock")]
            self.assertEqual(leftovers, [])

    def test_live_lock_times_out_with_holder_pid(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "threads.json"
            lock_path = storage.build_lock_path(target)
            lock_path.write_text(json.dumps({"pid": 99999, "createdAt": "2026-12-06T12:00:00Z"}), encoding="utf-8")

            with self.assertRaises(storage.LockTimeoutError) as ctx:
                with storage.acquire_file_lock(lock_path, timeout_seconds=0.15, stale_seconds=30.0):
                    pass
            self.assertIn("99999", str(ctx.exception))

    def test_stale_lock_older_than_threshold_is_evicted(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "threads.json"
            lock_path = storage.build_lock_path(target)
            lock_path.write_text(json.dumps({"pid": 12345, "createdAt": "2026-01-01T00:00:00Z"}), encoding="utf-8")
            old_time = time.time() - 60.0
            os.utime(lock_path, (old_time, old_time))

            with storage.acquire_file_lock(lock_path, timeout_seconds=1.0, stale_seconds=30.0):
                self.assertTrue(lock_path.exists())
            self.assertFalse(lock_path.exists())

    def test_future_version_file_is_refused_without_overwriting(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "threads.json"
            original = '{"version": 2, "threads": [], "futureField": "keep"}\n'
            target.write_text(original, encoding="utf-8")

            with self.assertRaises(schema_validation.UnsupportedVersionError):
                storage.mutate_json_locked(
                    target,
                    kind="threads",
                    default_factory=lambda: {"version": 1, "threads": []},
                    mutator=lambda doc: (doc, None),
                )
            self.assertEqual(target.read_text(encoding="utf-8"), original)


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 2: Run test to verify it fails**

Run: `python3 -m unittest agent-skills/public-skills/review-protocol/tools/tests/test_storage_concurrency.py -v`
Expected: FAIL with `ImportError` (cannot import `storage`).

- [ ] **Step 3: Implement `agent-skills/public-skills/review-protocol/tools/review_store_lib/storage.py`**

```python
"""Advisory exclusive lockfiles (O_CREAT|O_EXCL) and atomic 0600 JSON storage."""

from __future__ import annotations

import errno
import json
import os
import secrets
import time
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, TypeVar

from review_store_lib import schema_validation

LOCK_TIMEOUT_SECONDS = 5.0
LOCK_STALE_SECONDS = 30.0
LOCK_RETRY_MIN_SECONDS = 0.025
LOCK_RETRY_MAX_SECONDS = 0.050

ResultT = TypeVar("ResultT")


class StorageError(RuntimeError):
    """Base error for review store persistence failures."""


class LockTimeoutError(StorageError):
    """Raised when an advisory lock cannot be acquired within timeout."""


class CorruptStateError(StorageError):
    """Raised when an existing state file fails JSON or schema validation."""


def utc_now_iso8601() -> str:
    """Return current UTC time formatted as RFC 3339 with trailing Z."""
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def build_lock_path(target_path: Path) -> Path:
    """Return sibling <stem>.lock path for target_path."""
    return target_path.with_suffix(".lock")


def ensure_secure_dir(directory: Path) -> None:
    """Create directory tree and set final directory permissions to 0700."""
    directory.mkdir(parents=True, exist_ok=True)
    os.chmod(directory, 0o700)


def _try_create_lock(lock_path: Path) -> bool:
    ensure_secure_dir(lock_path.parent)
    flags = os.O_CREAT | os.O_EXCL | os.O_WRONLY
    try:
        fd = os.open(lock_path, flags, 0o600)
    except OSError as exc:
        if exc.errno == errno.EEXIST:
            return False
        raise StorageError(f"could not create lock {lock_path}: {exc}") from exc
    payload = json.dumps({"pid": os.getpid(), "createdAt": utc_now_iso8601()}) + "\n"
    try:
        os.write(fd, payload.encode("utf-8"))
        os.fsync(fd)
    finally:
        os.close(fd)
    return True


def _evict_if_stale(lock_path: Path, stale_seconds: float) -> bool:
    try:
        stat_result = lock_path.stat()
    except FileNotFoundError:
        return True
    if (time.time() - stat_result.st_mtime) <= stale_seconds:
        return False
    try:
        lock_path.unlink()
        return True
    except FileNotFoundError:
        return True
    except OSError:
        return False


def _read_lock_holder(lock_path: Path) -> str:
    try:
        data = json.loads(lock_path.read_text(encoding="utf-8"))
        pid = data.get("pid")
        created_at = data.get("createdAt")
        return f"pid={pid}, createdAt={created_at}"
    except (OSError, json.JSONDecodeError, AttributeError):
        return "unknown holder"


@contextmanager
def acquire_file_lock(
    lock_path: Path,
    *,
    timeout_seconds: float = LOCK_TIMEOUT_SECONDS,
    stale_seconds: float = LOCK_STALE_SECONDS,
) -> Iterator[None]:
    """Acquire exclusive advisory lockfile with stale eviction and bounded wait."""
    deadline = time.monotonic() + timeout_seconds
    retry_delay = LOCK_RETRY_MIN_SECONDS
    evicted_once = False
    while True:
        if _try_create_lock(lock_path):
            break
        if not evicted_once and _evict_if_stale(lock_path, stale_seconds):
            evicted_once = True
            continue
        if time.monotonic() >= deadline:
            holder = _read_lock_holder(lock_path)
            raise LockTimeoutError(
                f"timed out after {timeout_seconds:.1f}s waiting for {lock_path} ({holder})"
            )
        time.sleep(retry_delay)
        retry_delay = min(retry_delay * 1.25, LOCK_RETRY_MAX_SECONDS)
    try:
        yield
    finally:
        try:
            lock_path.unlink()
        except FileNotFoundError:
            pass


def _fsync_parent_dir(directory: Path) -> None:
    try:
        dir_fd = os.open(directory, os.O_RDONLY)
    except OSError:
        return
    try:
        os.fsync(dir_fd)
    except OSError:
        pass
    finally:
        os.close(dir_fd)


def atomic_write_json(target_path: Path, data: dict[str, Any]) -> None:
    """Atomically write pretty UTF-8 JSON with trailing newline and mode 0600."""
    ensure_secure_dir(target_path.parent)
    encoded = (json.dumps(data, indent=2) + "\n").encode("utf-8")
    nonce = secrets.token_hex(6)
    tmp_path = target_path.with_name(f".{target_path.name}.{os.getpid()}.{nonce}.tmp")
    fd = os.open(tmp_path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    try:
        os.write(fd, encoded)
        os.fsync(fd)
    except Exception:
        os.close(fd)
        tmp_path.unlink(missing_ok=True)
        raise
    os.close(fd)
    os.replace(tmp_path, target_path)
    _fsync_parent_dir(target_path.parent)


def read_validated_json(
    target_path: Path,
    *,
    kind: str,
    default_factory: Callable[[], dict[str, Any]],
) -> dict[str, Any]:
    """Read target_path, enforcing version <= 1 and schema validity."""
    if not target_path.exists():
        return default_factory()
    try:
        raw_text = target_path.read_text(encoding="utf-8")
    except OSError as exc:
        raise CorruptStateError(f"could not read {target_path}: {exc}") from exc
    try:
        data = json.loads(raw_text)
    except json.JSONDecodeError as exc:
        raise CorruptStateError(
            f"invalid JSON in {target_path} at line {exc.lineno} col {exc.colno}: {exc.msg}"
        ) from exc
    schema_validation.check_envelope_version(data)
    errors = schema_validation.validate_document(kind, data)
    if errors:
        raise CorruptStateError(f"invalid {kind} file {target_path}: {'; '.join(errors)}")
    return data


def mutate_json_locked(
    target_path: Path,
    *,
    kind: str,
    default_factory: Callable[[], dict[str, Any]],
    mutator: Callable[[dict[str, Any]], tuple[dict[str, Any], ResultT]],
) -> ResultT:
    """Read, mutate, validate, and atomically write target_path under its lock."""
    lock_path = build_lock_path(target_path)
    with acquire_file_lock(lock_path):
        current = read_validated_json(target_path, kind=kind, default_factory=default_factory)
        updated, result = mutator(current)
        errors = schema_validation.validate_document(kind, updated)
        if errors:
            raise ValueError(f"mutation produced invalid {kind} document: {'; '.join(errors)}")
        atomic_write_json(target_path, updated)
        return result
```

- [ ] **Step 4: Run test to verify it passes**

Run: `python3 -m unittest agent-skills/public-skills/review-protocol/tools/tests/test_storage_concurrency.py -v`
Expected: PASS (all 4 tests OK).

- [ ] **Step 5: Commit Task 5**

```bash
git add agent-skills/public-skills/review-protocol/tools/review_store_lib/storage.py agent-skills/public-skills/review-protocol/tools/tests/test_storage_concurrency.py
git commit -m "feat(review-protocol): add lockfile concurrency and atomic JSON storage"
```

---

### Task 6: Domain Operations (`operations.py`) and Integration Tests

**Files:**
- Create: `agent-skills/public-skills/review-protocol/tools/review_store_lib/operations.py`
- Create: `agent-skills/public-skills/review-protocol/tools/tests/test_operations.py`

- [ ] **Step 1: Write failing integration tests in `tools/tests/test_operations.py`**

```python
"""Integration tests for threads, viewed, guide coverage, and cleanup operations."""

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parents[1]
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from review_store_lib import addressing, operations  # noqa: E402


def _init_git_repo(repo_dir: Path) -> None:
    repo_dir.mkdir(parents=True, exist_ok=True)
    subprocess.run(["git", "init", "-b", "develop"], cwd=repo_dir, check=True, capture_output=True)
    subprocess.run(["git", "config", "user.email", "t@example.com"], cwd=repo_dir, check=True)
    subprocess.run(["git", "config", "user.name", "Test"], cwd=repo_dir, check=True)
    (repo_dir / "a.txt").write_text("base\n", encoding="utf-8")
    subprocess.run(["git", "add", "a.txt"], cwd=repo_dir, check=True)
    subprocess.run(["git", "commit", "-m", "base"], cwd=repo_dir, check=True, capture_output=True)


class TestThreadOperations(unittest.TestCase):
    """Test threads create, list, reply, set-state, normalization, and duplicate rejection."""

    def test_thread_lifecycle_and_open_human_filter(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            review_dir = Path(tmp) / "review"
            created = operations.create_threads(
                review_dir,
                [
                    {
                        "anchor": {"kind": "range", "file": "src/a.ts", "side": "RIGHT", "start": 5, "end": 5},
                        "category": "comment",
                        "author": "jpsyx",
                        "authorRole": "human",
                        "body": "Why is this nullable?",
                    },
                    {
                        "anchor": {"kind": "file", "file": "src/b.ts"},
                        "category": "finding",
                        "severity": "medium",
                        "author": "claude",
                        "authorRole": "agent",
                        "body": "Missing guard.",
                    },
                ],
            )
            self.assertEqual(len(created), 2)
            self.assertEqual(created[0]["anchor"]["kind"], "line")
            self.assertEqual(created[1]["anchor"]["side"], "RIGHT")

            open_human = operations.list_threads(review_dir, open_human_only=True)
            self.assertEqual([t["id"] for t in open_human["threads"]], [created[0]["id"]])

            replied = operations.reply_to_thread(
                review_dir,
                created[0]["id"],
                author="claude",
                author_role="agent",
                body="Optional when draft is unsaved.",
            )
            self.assertEqual(len(replied["messages"]), 2)
            self.assertEqual(operations.list_threads(review_dir, open_human_only=True)["threads"], [])

            resolved = operations.set_thread_state(review_dir, created[0]["id"], "resolved")
            self.assertEqual(resolved["state"], "resolved")

    def test_duplicate_thread_or_message_id_is_rejected(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            review_dir = Path(tmp) / "review"
            operations.create_threads(
                review_dir,
                {
                    "id": "thr-fixed",
                    "anchor": {"kind": "diff"},
                    "category": "comment",
                    "author": "jpsyx",
                    "authorRole": "human",
                    "body": "first",
                    "messageId": "msg-fixed",
                },
            )
            with self.assertRaises(ValueError):
                operations.create_threads(
                    review_dir,
                    {
                        "id": "thr-fixed",
                        "anchor": {"kind": "diff"},
                        "category": "comment",
                        "author": "jpsyx",
                        "authorRole": "human",
                        "body": "dup",
                    },
                )
            with self.assertRaises(ValueError):
                operations.reply_to_thread(
                    review_dir,
                    "thr-fixed",
                    author="claude",
                    author_role="agent",
                    body="dup msg",
                    message_id="msg-fixed",
                )


class TestViewedGuideAndCleanup(unittest.TestCase):
    """Test viewed set/refresh, guide coverage, and stale-branch cleanup."""

    def test_viewed_set_unmark_and_refresh_auto_dismisses(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            repo_dir = Path(tmp) / "repo"
            review_dir = Path(tmp) / "review"
            repo_dir.mkdir()
            (repo_dir / "a.txt").write_text("v1\n", encoding="utf-8")
            (repo_dir / "b.txt").write_text("keep\n", encoding="utf-8")

            entry_a = operations.set_viewed(review_dir, repo_dir, "a.txt", "VIEWED", source="local")
            self.assertTrue(entry_a["contentHash"].startswith("sha256:"))
            entry_b = operations.set_viewed(review_dir, repo_dir, "b.txt", "UNVIEWED", source="local")
            self.assertIsNone(entry_b["contentHash"])
            self.assertEqual(entry_b["state"], "UNVIEWED")

            (repo_dir / "a.txt").write_text("v2\n", encoding="utf-8")
            refreshed = operations.refresh_viewed(review_dir, repo_dir)
            self.assertEqual(refreshed["dismissed"], ["a.txt"])
            state = operations.list_viewed(review_dir)
            self.assertEqual(state["files"]["a.txt"]["state"], "DISMISSED")
            self.assertEqual(state["files"]["b.txt"]["state"], "UNVIEWED")

    def test_guide_check_coverage_detects_exact_missing_and_extra(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            repo_dir = Path(tmp) / "repo"
            _init_git_repo(repo_dir)
            subprocess.run(["git", "checkout", "-b", "feat/x"], cwd=repo_dir, check=True, capture_output=True)
            (repo_dir / "a.txt").write_text("changed\n", encoding="utf-8")
            (repo_dir / "new.txt").write_text("added\n", encoding="utf-8")
            subprocess.run(["git", "add", "a.txt", "new.txt"], cwd=repo_dir, check=True)
            subprocess.run(["git", "commit", "-m", "feat"], cwd=repo_dir, check=True, capture_output=True)

            guide_path = Path(tmp) / "guide.json"
            guide_path.write_text(
                json.dumps(
                    {
                        "version": 1,
                        "comparison": "develop",
                        "generatedAt": "2026-12-06T12:00:00Z",
                        "groups": [
                            {
                                "n": 1,
                                "kind": "feature",
                                "name": "core",
                                "orient": "",
                                "files": [
                                    {"path": "a.txt", "tag": "edited"},
                                    {"path": "new.txt", "tag": "added"},
                                ],
                            }
                        ],
                    }
                ),
                encoding="utf-8",
            )
            ok_report = operations.check_guide_coverage(repo_dir, guide_path, "develop")
            self.assertTrue(ok_report["ok"])

            bad_guide = json.loads(guide_path.read_text(encoding="utf-8"))
            bad_guide["groups"][0]["files"] = [{"path": "a.txt", "tag": "edited"}, {"path": "ghost.txt", "tag": "extra"}]
            guide_path.write_text(json.dumps(bad_guide), encoding="utf-8")
            bad_report = operations.check_guide_coverage(repo_dir, guide_path, "develop")
            self.assertFalse(bad_report["ok"])
            self.assertEqual(bad_report["missing"], ["new.txt"])
            self.assertEqual(bad_report["extra"], ["ghost.txt"])

    def test_cleanup_preserves_live_dot_and_detached_dirs_by_default(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            repo_dir = Path(tmp) / "repo"
            state_home = Path(tmp) / "state"
            _init_git_repo(repo_dir)
            env = {"XDG_STATE_HOME": str(state_home), "HOME": str(Path(tmp) / "home")}
            paths = addressing.resolve_review_paths_from_git(repo_dir, "develop", env)
            repo_bucket = paths.xdg_state_root / paths.repo_key

            live_dir = repo_bucket / paths.branch_key / paths.scope_key
            stale_dir = repo_bucket / "feat-gone-12345678" / "dot"
            detached_dir = repo_bucket / "detached-abcdef123456-11223344" / "dot"
            private_dir = repo_bucket / ".viewer-private"
            for folder in (live_dir, stale_dir, detached_dir, private_dir):
                folder.mkdir(parents=True, exist_ok=True)

            dry = operations.cleanup_stale_branches(repo_dir, env=env, apply=False)
            self.assertEqual(dry["stale"], [str(stale_dir.parent)])
            self.assertTrue(stale_dir.exists())

            applied = operations.cleanup_stale_branches(repo_dir, env=env, apply=True)
            self.assertEqual(applied["removed"], [str(stale_dir.parent)])
            self.assertFalse(stale_dir.parent.exists())
            self.assertTrue(live_dir.exists())
            self.assertTrue(detached_dir.exists())
            self.assertTrue(private_dir.exists())

            with_detached = operations.cleanup_stale_branches(
                repo_dir, env=env, apply=True, include_detached=True
            )
            self.assertEqual(with_detached["removed"], [str(detached_dir.parent)])
            self.assertFalse(detached_dir.parent.exists())


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 2: Run test to verify it fails**

Run: `python3 -m unittest agent-skills/public-skills/review-protocol/tools/tests/test_operations.py -v`
Expected: FAIL with `ImportError` (cannot import `operations`).

- [ ] **Step 3: Implement `agent-skills/public-skills/review-protocol/tools/review_store_lib/operations.py`**

```python
"""Domain operations for threads, viewed state, guide coverage, and cleanup."""

from __future__ import annotations

import hashlib
import shutil
import uuid
from collections.abc import Mapping
from pathlib import Path
from typing import Any

from review_store_lib import addressing, schema_validation, storage


def _empty_threads() -> dict[str, Any]:
    return {"version": 1, "threads": []}


def _empty_viewed() -> dict[str, Any]:
    return {"version": 1, "files": {}}


def _new_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:12]}"


def _normalize_anchor(raw_anchor: Any) -> dict[str, Any]:
    if not isinstance(raw_anchor, dict):
        raise ValueError("thread anchor must be a JSON object")
    anchor = dict(raw_anchor)
    kind = anchor.get("kind")
    if kind in ("file", "diff"):
        anchor.setdefault("side", "RIGHT")
        anchor.setdefault("start", None)
        anchor.setdefault("end", None)
    if kind == "diff":
        anchor.setdefault("file", None)
    if kind == "range" and anchor.get("start") is not None and anchor.get("start") == anchor.get("end"):
        anchor["kind"] = "line"
    return anchor


def _normalize_message_input(raw_message: dict[str, Any], now_iso: str) -> dict[str, Any]:
    created_at = raw_message.get("createdAt") or now_iso
    updated_at = raw_message.get("updatedAt") or created_at
    return {
        "id": raw_message.get("id") or _new_id("msg"),
        "author": raw_message.get("author"),
        "authorRole": raw_message.get("authorRole"),
        "body": raw_message.get("body"),
        "createdAt": created_at,
        "updatedAt": updated_at,
    }


def _normalize_thread_input(raw_item: Any, now_iso: str) -> dict[str, Any]:
    if not isinstance(raw_item, dict):
        raise ValueError("each thread input must be a JSON object")
    raw_messages = raw_item.get("messages")
    if raw_messages is None:
        messages = [
            _normalize_message_input(
                {
                    "id": raw_item.get("messageId"),
                    "author": raw_item.get("author"),
                    "authorRole": raw_item.get("authorRole"),
                    "body": raw_item.get("body"),
                    "createdAt": raw_item.get("createdAt"),
                    "updatedAt": raw_item.get("updatedAt"),
                },
                now_iso,
            )
        ]
    elif isinstance(raw_messages, list) and raw_messages:
        messages = [_normalize_message_input(item, now_iso) for item in raw_messages]
    else:
        raise ValueError("messages must be a non-empty array when provided")
    thread: dict[str, Any] = {
        "id": raw_item.get("id") or _new_id("thr"),
        "anchor": _normalize_anchor(raw_item.get("anchor")),
        "state": raw_item.get("state", "open"),
        "outdated": raw_item.get("outdated", False),
        "category": raw_item.get("category"),
        "messages": messages,
    }
    if "severity" in raw_item:
        thread["severity"] = raw_item["severity"]
    return thread


def _collect_existing_ids(doc: dict[str, Any]) -> tuple[set[str], set[str]]:
    thread_ids: set[str] = set()
    message_ids: set[str] = set()
    for thread in doc["threads"]:
        thread_ids.add(thread["id"])
        for message in thread["messages"]:
            message_ids.add(message["id"])
    return thread_ids, message_ids


def list_threads(
    review_dir: Path,
    *,
    open_human_only: bool = False,
    file_path: str | None = None,
    category: str | None = None,
) -> dict[str, Any]:
    """Read threads.json and return filtered threads."""
    doc = storage.read_validated_json(
        review_dir / "threads.json", kind="threads", default_factory=_empty_threads
    )
    filtered = doc["threads"]
    if open_human_only:
        filtered = [
            thread
            for thread in filtered
            if thread["state"] == "open" and thread["messages"][-1]["authorRole"] == "human"
        ]
    if file_path is not None:
        filtered = [thread for thread in filtered if thread["anchor"].get("file") == file_path]
    if category is not None:
        filtered = [thread for thread in filtered if thread["category"] == category]
    return {"version": 1, "threads": filtered}


def create_threads(review_dir: Path, payload: Any) -> list[dict[str, Any]]:
    """Normalize, validate, and append one or more threads under threads.lock."""
    items = payload if isinstance(payload, list) else [payload]
    now_iso = storage.utc_now_iso8601()
    normalized = [_normalize_thread_input(item, now_iso) for item in items]

    def mutate(doc: dict[str, Any]) -> tuple[dict[str, Any], list[dict[str, Any]]]:
        existing_threads, existing_messages = _collect_existing_ids(doc)
        for thread in normalized:
            if thread["id"] in existing_threads:
                raise ValueError(f"duplicate thread id '{thread['id']}'")
            existing_threads.add(thread["id"])
            for message in thread["messages"]:
                if message["id"] in existing_messages:
                    raise ValueError(f"duplicate message id '{message['id']}'")
                existing_messages.add(message["id"])
        doc["threads"].extend(normalized)
        return doc, normalized

    return storage.mutate_json_locked(
        review_dir / "threads.json",
        kind="threads",
        default_factory=_empty_threads,
        mutator=mutate,
    )


def reply_to_thread(
    review_dir: Path,
    thread_id: str,
    *,
    author: str,
    author_role: str,
    body: str,
    message_id: str | None = None,
) -> dict[str, Any]:
    """Append a validated reply to thread_id under threads.lock."""
    now_iso = storage.utc_now_iso8601()
    new_message = {
        "id": message_id or _new_id("msg"),
        "author": author,
        "authorRole": author_role,
        "body": body,
        "createdAt": now_iso,
        "updatedAt": now_iso,
    }

    def mutate(doc: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
        _, existing_messages = _collect_existing_ids(doc)
        if new_message["id"] in existing_messages:
            raise ValueError(f"duplicate message id '{new_message['id']}'")
        for thread in doc["threads"]:
            if thread["id"] == thread_id:
                thread["messages"].append(new_message)
                return doc, thread
        raise KeyError(f"unknown thread id '{thread_id}'")

    return storage.mutate_json_locked(
        review_dir / "threads.json",
        kind="threads",
        default_factory=_empty_threads,
        mutator=mutate,
    )


def set_thread_state(review_dir: Path, thread_id: str, state: str) -> dict[str, Any]:
    """Update thread.state ('open' or 'resolved') under threads.lock."""
    if state not in schema_validation.ALLOWED_THREAD_STATES:
        raise ValueError(f"state must be 'open' or 'resolved' (got {state!r})")

    def mutate(doc: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
        for thread in doc["threads"]:
            if thread["id"] == thread_id:
                thread["state"] = state
                return doc, thread
        raise KeyError(f"unknown thread id '{thread_id}'")

    return storage.mutate_json_locked(
        review_dir / "threads.json",
        kind="threads",
        default_factory=_empty_threads,
        mutator=mutate,
    )


def compute_disk_content_hash(repo_root: Path, rel_path: str) -> str:
    """Compute 'sha256:<hex>' of repo_root/rel_path, or 'deleted' when absent."""
    if not addressing.is_safe_repo_path(rel_path):
        raise ValueError(f"path must be a safe repo-relative path (got {rel_path!r})")
    full_path = repo_root / rel_path
    if not full_path.exists():
        return "deleted"
    if full_path.is_symlink():
        digest = hashlib.sha256(str(full_path.readlink()).encode("utf-8")).hexdigest()
        return f"sha256:{digest}"
    digest = hashlib.sha256(full_path.read_bytes()).hexdigest()
    return f"sha256:{digest}"


def list_viewed(review_dir: Path) -> dict[str, Any]:
    """Read viewed.json, returning an empty v1 envelope when absent."""
    return storage.read_validated_json(
        review_dir / "viewed.json", kind="viewed", default_factory=_empty_viewed
    )


def set_viewed(
    review_dir: Path,
    repo_root: Path | None,
    rel_path: str,
    state: str,
    *,
    source: str = "local",
    content_hash: str | None = None,
) -> dict[str, Any]:
    """Update a single file's viewed entry under viewed.lock."""
    if not addressing.is_safe_repo_path(rel_path):
        raise ValueError(f"path must be a safe repo-relative path (got {rel_path!r})")
    if state not in schema_validation.ALLOWED_VIEWED_STATES:
        raise ValueError(f"state must be one of {sorted(schema_validation.ALLOWED_VIEWED_STATES)}")
    if source not in schema_validation.ALLOWED_VIEWED_SOURCES:
        raise ValueError(f"source must be 'local' or 'github' (got {source!r})")
    now_iso = storage.utc_now_iso8601()

    def mutate(doc: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
        prior = doc["files"].get(rel_path)
        resolved_hash: str | None
        if state == "VIEWED":
            if content_hash is not None:
                resolved_hash = content_hash
            elif repo_root is not None:
                resolved_hash = compute_disk_content_hash(repo_root, rel_path)
            else:
                resolved_hash = None
        elif state == "UNVIEWED":
            resolved_hash = None
        else:
            resolved_hash = content_hash if content_hash is not None else (
                prior.get("contentHash") if prior else None
            )
        entry = {
            "state": state,
            "contentHash": resolved_hash,
            "updatedAt": now_iso,
            "source": source,
        }
        doc["files"][rel_path] = entry
        return doc, entry

    return storage.mutate_json_locked(
        review_dir / "viewed.json",
        kind="viewed",
        default_factory=_empty_viewed,
        mutator=mutate,
    )


def refresh_viewed(review_dir: Path, repo_root: Path) -> dict[str, list[str]]:
    """Demote VIEWED entries whose disk contentHash changed to DISMISSED."""
    now_iso = storage.utc_now_iso8601()

    def mutate(doc: dict[str, Any]) -> tuple[dict[str, Any], list[str]]:
        dismissed: list[str] = []
        for rel_path, entry in doc["files"].items():
            if entry["state"] != "VIEWED" or entry["contentHash"] is None:
                continue
            current_hash = compute_disk_content_hash(repo_root, rel_path)
            if current_hash != entry["contentHash"]:
                entry["state"] = "DISMISSED"
                entry["updatedAt"] = now_iso
                entry["source"] = "local"
                dismissed.append(rel_path)
        dismissed.sort()
        return doc, dismissed

    dismissed_paths = storage.mutate_json_locked(
        review_dir / "viewed.json",
        kind="viewed",
        default_factory=_empty_viewed,
        mutator=mutate,
    )
    return {"dismissed": dismissed_paths}


def _diff_files_for_comparison(repo_root: Path, comparison: str) -> set[str]:
    if comparison == "staged":
        lines = addressing.run_git(repo_root, ["diff", "--name-only", "--staged"]).stdout.splitlines()
        return {line for line in lines if line}
    if comparison in (".", "working"):
        args = ["diff", "--name-only", "HEAD"] if comparison == "." else ["diff", "--name-only"]
        tracked = addressing.run_git(repo_root, args).stdout.splitlines()
        untracked = addressing.run_git(
            repo_root, ["ls-files", "--others", "--exclude-standard"]
        ).stdout.splitlines()
        return {line for line in [*tracked, *untracked] if line}
    lines = addressing.run_git(repo_root, ["diff", "--name-only", f"{comparison}...HEAD"]).stdout.splitlines()
    return {line for line in lines if line}


def check_guide_coverage(
    repo_root: Path, guide_path: Path, comparison: str | None
) -> dict[str, Any]:
    """Validate guide.json schema and verify exact file coverage against git diff."""
    errors = schema_validation.validate_file("guide", guide_path)
    if errors:
        return {"ok": False, "validationErrors": errors, "missing": [], "extra": []}
    guide_doc = storage.read_validated_json(
        guide_path, kind="guide", default_factory=lambda: {}
    )
    active_comparison = comparison or guide_doc["comparison"]
    guide_paths = {
        file_entry["path"]
        for group in guide_doc["groups"]
        for file_entry in group["files"]
    }
    diff_paths = _diff_files_for_comparison(repo_root, active_comparison)
    missing = sorted(diff_paths - guide_paths)
    extra = sorted(guide_paths - diff_paths)
    return {
        "ok": not missing and not extra,
        "comparison": active_comparison,
        "guideCount": len(guide_paths),
        "diffCount": len(diff_paths),
        "missing": missing,
        "extra": extra,
    }


def cleanup_stale_branches(
    start_dir: Path,
    *,
    env: Mapping[str, str] | None = None,
    apply: bool = False,
    include_detached: bool = False,
) -> dict[str, Any]:
    """Find (and with apply=True, delete) branch directories absent from refs/heads."""
    repo_root = addressing.resolve_repo_root(start_dir)
    paths = addressing.resolve_review_paths_from_git(repo_root, None, env)
    repo_bucket = paths.xdg_state_root / paths.repo_key
    live_branch_keys = addressing.list_local_branch_keys(repo_root)
    stale_dirs: list[Path] = []
    if repo_bucket.is_dir():
        for child in sorted(repo_bucket.iterdir()):
            if not child.is_dir() or child.name.startswith("."):
                continue
            if child.name.startswith("detached-") and not include_detached:
                continue
            if child.name not in live_branch_keys:
                stale_dirs.append(child)
    removed: list[str] = []
    if apply:
        for stale in stale_dirs:
            shutil.rmtree(stale)
            removed.append(str(stale))
    return {
        "repoBucket": str(repo_bucket),
        "apply": apply,
        "stale": [str(path) for path in stale_dirs],
        "removed": removed,
    }
```

- [ ] **Step 4: Run test to verify it passes**

Run: `python3 -m unittest agent-skills/public-skills/review-protocol/tools/tests/test_operations.py -v`
Expected: PASS (all 5 tests OK).

- [ ] **Step 5: Commit Task 6**

```bash
git add agent-skills/public-skills/review-protocol/tools/review_store_lib/operations.py agent-skills/public-skills/review-protocol/tools/tests/test_operations.py
git commit -m "feat(review-protocol): implement threads, viewed, guide coverage, and cleanup operations"
```

---

### Task 7: CLI Surface (`cli_theme.py`, `cli_help.py`, `cli_wizard.py`, `cli_dispatch.py`, `review_store.py`) + UX & Tool-Agnosticism Verification

**Files:**
- Create: `agent-skills/public-skills/review-protocol/tools/review_store_lib/cli_theme.py`
- Create: `agent-skills/public-skills/review-protocol/tools/review_store_lib/cli_help.py`
- Create: `agent-skills/public-skills/review-protocol/tools/review_store_lib/cli_wizard.py`
- Create: `agent-skills/public-skills/review-protocol/tools/review_store_lib/cli_dispatch.py`
- Create: `agent-skills/public-skills/review-protocol/tools/review_store.py`
- Create: `agent-skills/public-skills/review-protocol/tools/tests/test_cli_ux.py`

- [ ] **Step 1: Write failing CLI UX and tool-agnosticism tests in `tools/tests/test_cli_ux.py`**

```python
"""CLI conventions, help precedence, error formatting, wizard nav, and tool-agnosticism tests."""

from __future__ import annotations

import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parents[1]
PROTOCOL_DIR = Path(__file__).resolve().parents[2]
SCRIPT_PATH = TOOLS_DIR / "review_store.py"
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from review_store_lib import cli_theme, cli_wizard  # noqa: E402


class TestCliHelpAndOutput(unittest.TestCase):
    """Verify help precedence, plain mode, stderr error shape, and pure JSON stdout."""

    def _run_cli(self, args: list[str], *, cwd: Path | None = None, env_extra: dict[str, str] | None = None, stdin_text: str | None = None) -> subprocess.CompletedProcess[str]:
        env = dict(os.environ)
        env["NO_COLOR"] = "1"
        if env_extra:
            env.update(env_extra)
        return subprocess.run(
            [sys.executable, str(SCRIPT_PATH), *args],
            cwd=cwd,
            env=env,
            input=stdin_text,
            capture_output=True,
            text=True,
            check=False,
        )

    def test_root_and_subcommand_help_work_outside_git_repo_with_no_side_effects(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            for help_args in (
                ["--help"],
                ["-h"],
                ["resolve-dir", "--help"],
                ["validate", "--help"],
                ["threads", "--help"],
                ["threads", "list", "--help"],
                ["threads", "create", "--help"],
                ["threads", "reply", "--help"],
                ["threads", "set-state", "--help"],
                ["viewed", "--help"],
                ["viewed", "set", "--help"],
                ["guide", "--help"],
                ["guide", "check-coverage", "--help"],
                ["cleanup", "--help"],
            ):
                with self.subTest(args=help_args):
                    proc = self._run_cli(help_args, cwd=Path(tmp))
                    self.assertEqual(proc.returncode, 0, proc.stderr)
                    self.assertIn("Usage:", proc.stdout)
                    self.assertIn("Examples:", proc.stdout)
                    self.assertEqual(proc.stderr, "")

    def test_unattended_bare_invocation_fails_with_indented_recovery_hint(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            proc = self._run_cli([], cwd=Path(tmp))
            self.assertEqual(proc.returncode, 2)
            self.assertEqual(proc.stdout, "")
            self.assertIn("❌", proc.stderr)
            self.assertIn("\n  ⚠️", proc.stderr)
            self.assertIn("Usage:", proc.stderr)

    def test_end_to_end_json_stdout_and_stderr_progress(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            review_dir = Path(tmp) / "review"
            payload = json.dumps(
                {
                    "anchor": {"kind": "file", "file": "src/app.ts"},
                    "category": "finding",
                    "severity": "low",
                    "author": "claude",
                    "authorRole": "agent",
                    "body": "Simplify condition.",
                }
            )
            created = self._run_cli(["--dir", str(review_dir), "threads", "create"], stdin_text=payload)
            self.assertEqual(created.returncode, 0, created.stderr)
            parsed = json.loads(created.stdout)
            self.assertEqual(len(parsed["threads"]), 1)
            self.assertNotIn("\x1b[", created.stderr)

            listed = self._run_cli(["--dir", str(review_dir), "threads", "list"])
            self.assertEqual(listed.returncode, 0, listed.stderr)
            self.assertEqual(len(json.loads(listed.stdout)["threads"]), 1)


class TestWizardNavigation(unittest.TestCase):
    """Verify j/k/arrows/g/G wrapping, bold-green cursor, and Esc cancellation."""

    def test_menu_navigation_and_selection(self) -> None:
        keys = iter(["j", "j", "j", "g", "G", "k", "\r"])
        buffer = io.StringIO()
        theme = cli_theme.Theme(is_color_enabled=True)
        selected = cli_wizard.run_choice_menu(
            "Choose action",
            [("a", "First"), ("b", "Second"), ("c", "Third")],
            read_key=lambda: next(keys),
            writer=buffer,
            theme=theme,
        )
        self.assertEqual(selected, "b")
        self.assertIn("\x1b[1;32m", buffer.getvalue())

    def test_menu_cancellation_returns_none(self) -> None:
        keys = iter(["\x1b"])
        buffer = io.StringIO()
        theme = cli_theme.Theme(is_color_enabled=False)
        selected = cli_wizard.run_choice_menu(
            "Choose action",
            [("a", "First"), ("b", "Second")],
            read_key=lambda: next(keys),
            writer=buffer,
            theme=theme,
        )
        self.assertIsNone(selected)


class TestProtocolToolAgnosticism(unittest.TestCase):
    """Guard against any viewer-specific token or em dash leaking into review-protocol."""

    def test_no_forbidden_tokens_or_em_dashes_in_protocol_files(self) -> None:
        forbidden = (
            "dif" + "it",
            "jpr-" + "review",
            "ava-review." + "nvim",
            ".dif" + "it",
            "JPR_" + "SOCKET",
        )
        targets = [
            PROTOCOL_DIR / "SPEC.md",
            *sorted((PROTOCOL_DIR / "schemas").rglob("*.json")),
            *sorted((PROTOCOL_DIR / "fixtures").rglob("*.json")),
            SCRIPT_PATH,
            *sorted((TOOLS_DIR / "review_store_lib").rglob("*.py")),
        ]
        self.assertGreater(len(targets), 10)
        for target in targets:
            text = target.read_text(encoding="utf-8")
            self.assertNotIn("\u2014", text, f"em dash found in {target}")
            for token in forbidden:
                self.assertNotIn(token, text, f"forbidden token {token!r} found in {target}")


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 2: Run test to verify it fails**

Run: `python3 -m unittest agent-skills/public-skills/review-protocol/tools/tests/test_cli_ux.py -v`
Expected: FAIL with `ImportError` (cannot import `cli_theme` / `cli_wizard`).

- [ ] **Step 3: Implement `cli_theme.py` and `cli_help.py`**

`agent-skills/public-skills/review-protocol/tools/review_store_lib/cli_theme.py`:
```python
"""Shared semantic terminal theme and structured diagnostic emitters."""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from typing import TextIO

PROGRAM_NAME = "review_store.py"


@dataclass(frozen=True)
class Theme:
    """Semantic ANSI styling honoring NO_COLOR, TERM=dumb, and stream TTY state."""

    is_color_enabled: bool

    def _wrap(self, code: str, text: str) -> str:
        if not self.is_color_enabled:
            return text
        return f"\x1b[{code}m{text}\x1b[0m"

    def heading(self, text: str) -> str:
        return self._wrap("1;36", text)

    def accent(self, text: str) -> str:
        return self._wrap("1;37", text)

    def value(self, text: str) -> str:
        return self._wrap("36", text)

    def muted(self, text: str) -> str:
        return self._wrap("2", text)

    def success(self, text: str) -> str:
        return self._wrap("1;32", text)

    def warning(self, text: str) -> str:
        return self._wrap("1;33", text)

    def error(self, text: str) -> str:
        return self._wrap("1;31", text)

    def prompt(self, text: str) -> str:
        return self._wrap("1;32", text)

    def selected(self, text: str) -> str:
        return self._wrap("1;32", text)


def create_theme(stream: TextIO, env: Mapping[str, str]) -> Theme:
    """Create a Theme for stream respecting NO_COLOR and TERM=dumb."""
    is_tty = bool(getattr(stream, "isatty", lambda: False)())
    has_no_color = bool(env.get("NO_COLOR", ""))
    is_dumb = env.get("TERM", "") == "dumb"
    return Theme(is_color_enabled=is_tty and not has_no_color and not is_dumb)


def emit_progress(stderr: TextIO, theme: Theme, message: str) -> None:
    """Emit a progress update to stderr and flush promptly."""
    stderr.write(f"{theme.muted(f'⏳ {message}')}\n")
    stderr.flush()


def emit_success(stderr: TextIO, theme: Theme, message: str) -> None:
    """Emit a green success diagnostic to stderr and flush."""
    stderr.write(f"{theme.success(f'✅ {message}')}\n")
    stderr.flush()


def emit_warning(stderr: TextIO, theme: Theme, message: str) -> None:
    """Emit a yellow warning diagnostic to stderr and flush."""
    stderr.write(f"{theme.warning(f'⚠️ {message}')}\n")
    stderr.flush()


def emit_error(
    stderr: TextIO,
    theme: Theme,
    message: str,
    recovery: str,
    *,
    usage_text: str | None = None,
) -> None:
    """Emit red error followed by indented yellow recovery hint to stderr."""
    stderr.write(f"{theme.error(f'❌ {PROGRAM_NAME}: {message}')}\n")
    stderr.write(f"{theme.warning(f'  ⚠️ {recovery}')}\n")
    if usage_text:
        stderr.write(f"\n{usage_text}\n")
    stderr.flush()
```

`agent-skills/public-skills/review-protocol/tools/review_store_lib/cli_help.py`:
```python
"""Single-source help text for review_store.py root, groups, and subcommands."""

from __future__ import annotations

from review_store_lib.cli_theme import PROGRAM_NAME, Theme


def build_help_text(topic: tuple[str, ...], theme: Theme) -> str:
    """Build formatted help output for root () or any command path tuple."""
    builders = {
        (): _root_help,
        ("resolve-dir",): _resolve_dir_help,
        ("validate",): _validate_help,
        ("threads",): _threads_group_help,
        ("threads", "list"): _threads_list_help,
        ("threads", "create"): _threads_create_help,
        ("threads", "reply"): _threads_reply_help,
        ("threads", "set-state"): _threads_set_state_help,
        ("viewed",): _viewed_group_help,
        ("viewed", "list"): _viewed_list_help,
        ("viewed", "set"): _viewed_set_help,
        ("viewed", "refresh"): _viewed_refresh_help,
        ("guide",): _guide_group_help,
        ("guide", "check-coverage"): _guide_coverage_help,
        ("cleanup",): _cleanup_help,
    }
    builder = builders.get(topic, _root_help)
    return builder(theme)


def _root_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent(PROGRAM_NAME)}: Read, validate, and mutate canonical Ava Review Protocol artifacts.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [-h | --help] [--repo <path>] [--dir <path>] [--comparison <scope>] <command> [args...]",
        "",
        f"{theme.heading('Global Options:')}",
        "  -h, --help                Show help on stdout and exit 0.",
        "  --repo <path>             Repository path for Git discovery (default: current directory).",
        "  --dir <path>              Explicit review directory override (skips XDG resolution).",
        "  --comparison <scope>      Diff scope: '.', 'working', 'staged', or <base-ref> (default: repo base branch).",
        "",
        f"{theme.heading('Commands:')}",
        "  resolve-dir               Print canonical XDG review directory and keys.",
        "  validate                  Validate a threads, viewed, or guide JSON file.",
        "  threads <action>          List, create, reply to, or update state of local threads.",
        "  viewed <action>           List, set, or refresh file viewed/dismissed states.",
        "  guide <action>            Verify guide.json schema and diff file coverage.",
        "  cleanup                   List or prune stale branch directories under XDG state.",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} resolve-dir --raw",
        f"  python3 {PROGRAM_NAME} --comparison develop threads list --open-human",
    ])


def _resolve_dir_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('resolve-dir')}: Resolve canonical XDG review directory and addressing keys.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [--repo <path>] [--comparison <scope>] resolve-dir [--raw]",
        "",
        f"{theme.heading('Options:')}",
        "  --raw                     Print only the absolute reviewDir path on stdout.",
        "  -h, --help                Show this help and exit 0.",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} resolve-dir",
        f"  python3 {PROGRAM_NAME} --comparison . resolve-dir --raw",
    ])


def _validate_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('validate')}: Validate a protocol JSON file against v1 schema invariants.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} validate <threads|viewed|guide> <file>",
        "",
        f"{theme.heading('Arguments:')}",
        "  <threads|viewed|guide>    Schema kind to validate against.",
        "  <file>                    Path to the JSON file to check.",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} validate threads /path/to/threads.json",
        f"  python3 {PROGRAM_NAME} validate guide /path/to/guide.json",
    ])


def _threads_group_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('threads')}: Inspect and mutate canonical local review threads.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [global options] threads <list|create|reply|set-state> [args...]",
        "",
        f"{theme.heading('Subcommands:')}",
        "  list                      List threads with optional filters.",
        "  create                    Append one or more new threads from JSON input.",
        "  reply                     Append a reply message to an existing thread.",
        "  set-state                 Mark a thread 'open' or 'resolved'.",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} threads list --open-human",
        f"  python3 {PROGRAM_NAME} threads reply thr-1 --author claude --role agent --body 'Done.'",
    ])


def _threads_list_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('threads list')}: Print local threads as JSON, optionally filtered.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [global options] threads list [--open-human] [--file <path>] [--category <comment|finding|explainer>]",
        "",
        f"{theme.heading('Options:')}",
        "  --open-human              Return only open threads whose latest message has authorRole 'human'.",
        "  --file <path>             Filter by exact anchor.file repo-relative path.",
        "  --category <kind>         Filter by 'comment', 'finding', or 'explainer'.",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} threads list",
        f"  python3 {PROGRAM_NAME} threads list --open-human --file src/app.ts",
    ])


def _threads_create_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('threads create')}: Validate and append new local threads under threads.lock.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [global options] threads create [--input <file>]",
        "",
        f"{theme.heading('Options:')}",
        "  --input <file>            Read JSON object or array from <file> (default: stdin).",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} threads create --input findings.json",
        f"  cat finding.json | python3 {PROGRAM_NAME} threads create",
    ])


def _threads_reply_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('threads reply')}: Append a reply message to an existing local thread.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [global options] threads reply <thread-id> --author <name> --role <human|agent> (--body <text> | --stdin) [--message-id <id>]",
        "",
        f"{theme.heading('Options:')}",
        "  --author <name>           Display handle or agent name (required).",
        "  --role <human|agent>      Message authorRole (required).",
        "  --body <text>             Reply markdown text (mutually exclusive with --stdin).",
        "  --stdin                   Read reply markdown text from stdin.",
        "  --message-id <id>         Explicit message ID (default: generated msg-<12-hex>).",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} threads reply thr-1 --author claude --role agent --body 'Done.'",
        f"  printf 'Explained here.' | python3 {PROGRAM_NAME} threads reply thr-1 --author claude --role agent --stdin",
    ])


def _threads_set_state_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('threads set-state')}: Set a local thread's state to open or resolved.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [global options] threads set-state <thread-id> <open|resolved>",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} threads set-state thr-1 resolved",
        f"  python3 {PROGRAM_NAME} threads set-state thr-1 open",
    ])


def _viewed_group_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('viewed')}: Inspect and update canonical viewed/dismissed file states.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [global options] viewed <list|set|refresh> [args...]",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} viewed list",
        f"  python3 {PROGRAM_NAME} viewed set src/app.ts VIEWED",
    ])


def _viewed_list_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('viewed list')}: Print viewed.json as JSON.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [global options] viewed list",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} viewed list",
        f"  python3 {PROGRAM_NAME} --comparison . viewed list",
    ])


def _viewed_set_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('viewed set')}: Set one file's viewed state under viewed.lock.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [global options] viewed set <path> <VIEWED|UNVIEWED|DISMISSED> [--source <local|github>] [--content-hash <hash>]",
        "",
        f"{theme.heading('Options:')}",
        "  --source <local|github>   Origin of state update (default: local).",
        "  --content-hash <hash>     Override computed disk sha256 hash.",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} viewed set src/app.ts VIEWED",
        f"  python3 {PROGRAM_NAME} viewed set src/app.ts UNVIEWED --source local",
    ])


def _viewed_refresh_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('viewed refresh')}: Re-hash VIEWED files on disk and demote edited files to DISMISSED.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [global options] viewed refresh",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} viewed refresh",
        f"  python3 {PROGRAM_NAME} --repo /path/to/repo viewed refresh",
    ])


def _guide_group_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('guide')}: Validate structured diff guides.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [global options] guide check-coverage <guide-json>",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} guide check-coverage /path/to/guide.json",
        f"  python3 {PROGRAM_NAME} --comparison . guide check-coverage /path/to/guide.json",
    ])


def _guide_coverage_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('guide check-coverage')}: Validate guide.json and verify exact file parity with git diff.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [--repo <path>] [--comparison <scope>] guide check-coverage <guide-json>",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} guide check-coverage /path/to/guide.json",
        f"  python3 {PROGRAM_NAME} --comparison develop guide check-coverage /path/to/guide.json",
    ])


def _cleanup_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('cleanup')}: List or remove stale branch review directories under XDG state.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [--repo <path>] cleanup [--apply] [--include-detached]",
        "",
        f"{theme.heading('Options:')}",
        "  --apply                   Delete stale directories (default: dry-run only).",
        "  --include-detached        Also treat detached-* branch directories as stale.",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} cleanup",
        f"  python3 {PROGRAM_NAME} cleanup --apply",
    ])
```

- [ ] **Step 4: Implement `cli_wizard.py`, `cli_dispatch.py`, and executable `review_store.py`**

`agent-skills/public-skills/review-protocol/tools/review_store_lib/cli_wizard.py`:
```python
"""Controlling-terminal interactive choice menus and prompts for bare CLI calls."""

from __future__ import annotations

import os
import sys
import termios
import tty
from collections.abc import Callable, Sequence
from typing import TextIO

from review_store_lib.cli_theme import Theme


def open_controlling_tty() -> tuple[TextIO, TextIO, Callable[[], None]] | None:
    """Open /dev/tty when available for interactive prompts without touching stdout/stdin data."""
    if sys.stdin.isatty() and sys.stderr.isatty():
        return sys.stdin, sys.stderr, lambda: None
    try:
        tty_in = open("/dev/tty", encoding="utf-8")
        tty_out = open("/dev/tty", "w", encoding="utf-8")
        return tty_in, tty_out, lambda: (tty_in.close(), tty_out.close())
    except OSError:
        return None


def read_terminal_key(reader: TextIO) -> str:
    """Read a single keypress or arrow escape sequence from a TTY in raw mode."""
    fd = reader.fileno()
    old_settings = termios.tcgetattr(fd)
    try:
        tty.setraw(fd)
        first = os.read(fd, 1).decode("utf-8", errors="ignore")
        if first != "\x1b":
            return first
        second = os.read(fd, 1).decode("utf-8", errors="ignore")
        if second == "[":
            third = os.read(fd, 1).decode("utf-8", errors="ignore")
            return f"\x1b[{third}"
        return first
    finally:
        termios.tcsetattr(fd, termios.TCSADRAIN, old_settings)


def run_choice_menu(
    title: str,
    options: Sequence[tuple[str, str]],
    *,
    read_key: Callable[[], str],
    writer: TextIO,
    theme: Theme,
) -> str | None:
    """Render an interactive menu supporting arrows, j/k wrap, g/G, Enter, and Esc/Ctrl-C."""
    if not options:
        return None
    index = 0
    count = len(options)
    while True:
        writer.write(f"\n{theme.heading(title)} {theme.muted('(j/k or arrows, g/G, Enter, Esc)')}\n")
        for row_idx, (opt_id, label) in enumerate(options):
            if row_idx == index:
                writer.write(f"  {theme.selected(f'> {label} [{opt_id}]')}\n")
            else:
                writer.write(f"    {label} {theme.muted(f'[{opt_id}]')}\n")
        writer.flush()
        key = read_key()
        if key in ("\r", "\n"):
            return options[index][0]
        if key in ("\x1b", "\x03", "q"):
            return None
        if key in ("j", "\x1b[B"):
            index = (index + 1) % count
        elif key in ("k", "\x1b[A"):
            index = (index - 1) % count
        elif key == "g":
            index = 0
        elif key == "G":
            index = count - 1
        elif key.isdigit() and 1 <= int(key) <= count:
            index = int(key) - 1


def prompt_line(
    label: str,
    *,
    default: str | None,
    reader: TextIO,
    writer: TextIO,
    theme: Theme,
) -> str | None:
    """Prompt for a text value with visible default; return None on EOF or Ctrl-C."""
    suffix = f" [{default}]" if default is not None else ""
    writer.write(f"{theme.prompt(label)}{theme.muted(suffix)}: ")
    writer.flush()
    try:
        raw = reader.readline()
    except KeyboardInterrupt:
        writer.write("\n")
        writer.flush()
        return None
    if raw == "":
        return None
    trimmed = raw.strip()
    return trimmed if trimmed else (default if default is not None else "")


def _collect_wizard_action_args(
    action: str,
    prefix: list[str],
    read_key: Callable[[], str],
    writer: TextIO,
    theme: Theme,
) -> list[str] | None:
    if action == "resolve-dir":
        choice = run_choice_menu(
            "Output format",
            [("json", "JSON metadata"), ("raw", "Raw directory path")],
            read_key=read_key,
            writer=writer,
            theme=theme,
        )
        return None if choice is None else [*prefix, "resolve-dir", *(["--raw"] if choice == "raw" else [])]
    if action == "threads-list":
        choice = run_choice_menu(
            "Thread filter",
            [("all", "All local threads"), ("open-human", "Only open human-authored threads")],
            read_key=read_key,
            writer=writer,
            theme=theme,
        )
        return None if choice is None else [*prefix, "threads", "list", *(["--open-human"] if choice == "open-human" else [])]
    if action == "viewed-list":
        return [*prefix, "viewed", "list"]
    if action == "viewed-refresh":
        return [*prefix, "viewed", "refresh"]
    choice = run_choice_menu(
        "Cleanup mode",
        [("dry", "Dry run (list stale branch dirs only)"), ("apply", "Apply (delete stale branch dirs)")],
        read_key=read_key,
        writer=writer,
        theme=theme,
    )
    return None if choice is None else ["cleanup", *(["--apply"] if choice == "apply" else [])]


def run_root_wizard(env: dict[str, str]) -> list[str] | None:
    """Interactive menu when review_store.py is invoked bare in a TTY."""
    terminal = open_controlling_tty()
    if terminal is None:
        return None
    reader, writer, close_tty = terminal
    theme = Theme(is_color_enabled=not env.get("NO_COLOR") and env.get("TERM") != "dumb")
    read_key = lambda: read_terminal_key(reader)
    try:
        action = run_choice_menu(
            "Select review_store action",
            [
                ("resolve-dir", "Resolve canonical XDG review directory"),
                ("threads-list", "List local review threads"),
                ("viewed-list", "List viewed file states"),
                ("viewed-refresh", "Refresh viewed files against disk"),
                ("cleanup", "Check or clean stale branch directories"),
            ],
            read_key=read_key,
            writer=writer,
            theme=theme,
        )
        if action is None:
            return None
        comparison = prompt_line(
            "Comparison scope (blank for repo default)",
            default="",
            reader=reader,
            writer=writer,
            theme=theme,
        )
        if comparison is None:
            return None
        prefix = ["--comparison", comparison] if comparison else []
        return _collect_wizard_action_args(action, prefix, read_key, writer, theme)
    finally:
        close_tty()
```

`agent-skills/public-skills/review-protocol/tools/review_store_lib/cli_dispatch.py`:
```python
"""Help-first argument parsing and command dispatch for review_store.py."""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from collections.abc import Mapping
from pathlib import Path
from typing import Any, NoReturn, TextIO

from review_store_lib import (
    addressing,
    cli_help,
    cli_theme,
    cli_wizard,
    operations,
    schema_validation,
    storage,
)

KNOWN_COMMANDS = frozenset({"resolve-dir", "validate", "threads", "viewed", "guide", "cleanup"})
GROUP_SUBCOMMANDS = {
    "threads": frozenset({"list", "create", "reply", "set-state"}),
    "viewed": frozenset({"list", "set", "refresh"}),
    "guide": frozenset({"check-coverage"}),
}


class _CliUsageError(ValueError):
    """Raised by _SilentArgumentParser so errors use our single-source stderr format."""


class _SilentArgumentParser(argparse.ArgumentParser):
    """ArgumentParser that raises _CliUsageError instead of printing raw usage."""

    def error(self, message: str) -> NoReturn:
        raise _CliUsageError(message)


def _detect_help_topic(raw_args: list[str]) -> tuple[str, ...] | None:
    if not any(arg in ("-h", "--help") for arg in raw_args):
        return None
    topic: list[str] = []
    index = 0
    while index < len(raw_args):
        token = raw_args[index]
        if token in ("--repo", "--dir", "--comparison"):
            index += 2
            continue
        if token.startswith("-"):
            index += 1
            continue
        if not topic and token in KNOWN_COMMANDS:
            topic.append(token)
        elif len(topic) == 1 and token in GROUP_SUBCOMMANDS.get(topic[0], frozenset()):
            topic.append(token)
            break
        index += 1
    return tuple(topic)


def _register_threads_subparser(sub: argparse._SubParsersAction[Any]) -> None:
    p_threads = sub.add_parser("threads", add_help=False)
    t_sub = p_threads.add_subparsers(dest="action")
    t_list = t_sub.add_parser("list", add_help=False)
    t_list.add_argument("--open-human", action="store_true")
    t_list.add_argument("--file", dest="file_path", default=None)
    t_list.add_argument("--category", choices=["comment", "finding", "explainer"], default=None)

    t_create = t_sub.add_parser("create", add_help=False)
    t_create.add_argument("--input", dest="input_path", default=None)

    t_reply = t_sub.add_parser("reply", add_help=False)
    t_reply.add_argument("thread_id")
    t_reply.add_argument("--author", required=True)
    t_reply.add_argument("--role", required=True, choices=["human", "agent"])
    body_group = t_reply.add_mutually_exclusive_group(required=True)
    body_group.add_argument("--body", default=None)
    body_group.add_argument("--stdin", action="store_true")
    t_reply.add_argument("--message-id", default=None)

    t_state = t_sub.add_parser("set-state", add_help=False)
    t_state.add_argument("thread_id")
    t_state.add_argument("state", choices=["open", "resolved"])


def _register_viewed_subparser(sub: argparse._SubParsersAction[Any]) -> None:
    p_viewed = sub.add_parser("viewed", add_help=False)
    v_sub = p_viewed.add_subparsers(dest="action")
    v_sub.add_parser("list", add_help=False)
    v_set = v_sub.add_parser("set", add_help=False)
    v_set.add_argument("path")
    v_set.add_argument("state", choices=["VIEWED", "UNVIEWED", "DISMISSED"])
    v_set.add_argument("--source", default="local", choices=["local", "github"])
    v_set.add_argument("--content-hash", default=None)
    v_sub.add_parser("refresh", add_help=False)


def _build_parser() -> _SilentArgumentParser:
    parser = _SilentArgumentParser(prog=cli_theme.PROGRAM_NAME, add_help=False)
    parser.add_argument("--repo", default=None)
    parser.add_argument("--dir", dest="review_dir", default=None)
    parser.add_argument("--comparison", default=None)
    sub = parser.add_subparsers(dest="command")

    p_resolve = sub.add_parser("resolve-dir", add_help=False)
    p_resolve.add_argument("--raw", action="store_true")

    p_val = sub.add_parser("validate", add_help=False)
    p_val.add_argument("kind", choices=["threads", "viewed", "guide"])
    p_val.add_argument("path")

    _register_threads_subparser(sub)
    _register_viewed_subparser(sub)

    p_guide = sub.add_parser("guide", add_help=False)
    g_sub = p_guide.add_subparsers(dest="action")
    g_cov = g_sub.add_parser("check-coverage", add_help=False)
    g_cov.add_argument("guide_path")

    p_clean = sub.add_parser("cleanup", add_help=False)
    p_clean.add_argument("--apply", action="store_true")
    p_clean.add_argument("--include-detached", action="store_true")
    return parser


def _resolve_target_dir(
    args: argparse.Namespace, env: Mapping[str, str]
) -> tuple[Path, Path | None]:
    repo_start = Path(args.repo) if args.repo else Path.cwd()
    if args.review_dir:
        repo_root = Path(args.repo).resolve() if args.repo else None
        return Path(args.review_dir), repo_root
    paths = addressing.resolve_review_paths_from_git(repo_start, args.comparison, env)
    return paths.review_dir, addressing.resolve_repo_root(repo_start)


def _write_json(stdout: TextIO, payload: Any) -> None:
    stdout.write(json.dumps(payload, indent=2) + "\n")
    stdout.flush()


def _execute_command(
    args: argparse.Namespace,
    stdin: TextIO,
    stdout: TextIO,
    stderr: TextIO,
    theme: cli_theme.Theme,
    env: Mapping[str, str],
) -> int:
    if args.command == "resolve-dir":
        repo_start = Path(args.repo) if args.repo else Path.cwd()
        paths = addressing.resolve_review_paths_from_git(repo_start, args.comparison, env)
        if args.raw:
            stdout.write(f"{paths.review_dir}\n")
            stdout.flush()
        else:
            _write_json(stdout, paths.to_dict())
        return 0

    if args.command == "validate":
        errors = schema_validation.validate_file(args.kind, Path(args.path))
        _write_json(stdout, {"ok": not errors, "kind": args.kind, "path": args.path, "errors": errors})
        if errors:
            cli_theme.emit_error(
                stderr,
                theme,
                f"Validation failed for {args.path} ({len(errors)} error(s)).",
                f"Fix the reported fields and re-run: python3 {cli_theme.PROGRAM_NAME} validate {args.kind} {args.path}",
            )
            return 1
        cli_theme.emit_success(stderr, theme, f"Valid {args.kind} document: {args.path}")
        return 0

    if args.command == "threads":
        return _execute_threads(args, stdin, stdout, stderr, theme, env)
    if args.command == "viewed":
        return _execute_viewed(args, stdout, stderr, theme, env)
    if args.command == "guide":
        repo_root = addressing.resolve_repo_root(Path(args.repo) if args.repo else Path.cwd())
        report = operations.check_guide_coverage(repo_root, Path(args.guide_path), args.comparison)
        _write_json(stdout, report)
        return 0 if report["ok"] else 1
    if args.command == "cleanup":
        repo_start = Path(args.repo) if args.repo else Path.cwd()
        cli_theme.emit_progress(stderr, theme, "Scanning XDG review state for stale branches...")
        report = operations.cleanup_stale_branches(
            repo_start, env=env, apply=args.apply, include_detached=args.include_detached
        )
        _write_json(stdout, report)
        return 0
    return 2


def _execute_threads(
    args: argparse.Namespace,
    stdin: TextIO,
    stdout: TextIO,
    stderr: TextIO,
    theme: cli_theme.Theme,
    env: Mapping[str, str],
) -> int:
    review_dir, _ = _resolve_target_dir(args, env)
    if args.action == "list":
        _write_json(
            stdout,
            operations.list_threads(
                review_dir,
                open_human_only=args.open_human,
                file_path=args.file_path,
                category=args.category,
            ),
        )
        return 0
    if args.action == "create":
        raw_text = Path(args.input_path).read_text(encoding="utf-8") if args.input_path else stdin.read()
        created = operations.create_threads(review_dir, json.loads(raw_text))
        _write_json(stdout, {"threads": created})
        cli_theme.emit_success(stderr, theme, f"Created {len(created)} thread(s) in {review_dir / 'threads.json'}")
        return 0
    if args.action == "reply":
        body = stdin.read() if args.stdin else args.body
        updated = operations.reply_to_thread(
            review_dir,
            args.thread_id,
            author=args.author,
            author_role=args.role,
            body=body,
            message_id=args.message_id,
        )
        _write_json(stdout, {"thread": updated})
        cli_theme.emit_success(stderr, theme, f"Appended reply to {args.thread_id}")
        return 0
    if args.action == "set-state":
        updated = operations.set_thread_state(review_dir, args.thread_id, args.state)
        _write_json(stdout, {"thread": updated})
        cli_theme.emit_success(stderr, theme, f"Set {args.thread_id} to {args.state}")
        return 0
    return 2


def _execute_viewed(
    args: argparse.Namespace,
    stdout: TextIO,
    stderr: TextIO,
    theme: cli_theme.Theme,
    env: Mapping[str, str],
) -> int:
    review_dir, repo_root = _resolve_target_dir(args, env)
    if args.action == "list":
        _write_json(stdout, operations.list_viewed(review_dir))
        return 0
    if args.action == "set":
        entry = operations.set_viewed(
            review_dir,
            repo_root,
            args.path,
            args.state,
            source=args.source,
            content_hash=args.content_hash,
        )
        _write_json(stdout, {"path": args.path, "entry": entry})
        cli_theme.emit_success(stderr, theme, f"Marked {args.path} as {args.state}")
        return 0
    if args.action == "refresh":
        active_repo = repo_root or addressing.resolve_repo_root(Path.cwd())
        report = operations.refresh_viewed(review_dir, active_repo)
        _write_json(stdout, report)
        return 0
    return 2


def run_cli(
    argv: list[str],
    *,
    stdin: TextIO | None = None,
    stdout: TextIO | None = None,
    stderr: TextIO | None = None,
    env: Mapping[str, str] | None = None,
) -> int:
    """Main CLI entry point returning exit codes 0 (ok), 1 (runtime), or 2 (usage)."""
    active_stdin = sys.stdin if stdin is None else stdin
    active_stdout = sys.stdout if stdout is None else stdout
    active_stderr = sys.stderr if stderr is None else stderr
    active_env = dict(os.environ if env is None else env)
    stderr_theme = cli_theme.create_theme(active_stderr, active_env)

    raw_args = argv[1:]
    help_topic = _detect_help_topic(raw_args)
    if help_topic is not None:
        stdout_theme = cli_theme.create_theme(active_stdout, active_env)
        active_stdout.write(cli_help.build_help_text(help_topic, stdout_theme) + "\n")
        active_stdout.flush()
        return 0

    if not raw_args:
        if active_stdin.isatty() and active_stderr.isatty():
            wizard_args = cli_wizard.run_root_wizard(active_env)
            if wizard_args is None:
                cli_theme.emit_warning(active_stderr, stderr_theme, "Cancelled.")
                return 130
            raw_args = wizard_args
        else:
            cli_theme.emit_error(
                active_stderr,
                stderr_theme,
                "Missing command in non-interactive mode.",
                f"Pass a subcommand, e.g.: python3 {cli_theme.PROGRAM_NAME} resolve-dir",
                usage_text=cli_help.build_help_text((), stderr_theme),
            )
            return 2

    parser = _build_parser()
    try:
        parsed = parser.parse_args(raw_args)
    except _CliUsageError as exc:
        cli_theme.emit_error(
            active_stderr,
            stderr_theme,
            str(exc),
            f"Check usage and retry with `python3 {cli_theme.PROGRAM_NAME} --help`.",
            usage_text=cli_help.build_help_text((), stderr_theme),
        )
        return 2

    if parsed.command in GROUP_SUBCOMMANDS and not getattr(parsed, "action", None):
        cli_theme.emit_error(
            active_stderr,
            stderr_theme,
            f"Missing subcommand for '{parsed.command}'.",
            f"Run `python3 {cli_theme.PROGRAM_NAME} {parsed.command} --help` for valid subcommands.",
            usage_text=cli_help.build_help_text((parsed.command,), stderr_theme),
        )
        return 2

    try:
        return _execute_command(parsed, active_stdin, active_stdout, active_stderr, stderr_theme, active_env)
    except subprocess.CalledProcessError as exc:
        detail = (exc.stderr or exc.stdout or str(exc)).strip()
        cli_theme.emit_error(
            active_stderr,
            stderr_theme,
            f"Git command failed: {detail}",
            f"Run inside a Git repository or pass `--repo <path>` / `--dir <path>`.",
        )
        return 1
    except (
        ValueError,
        KeyError,
        json.JSONDecodeError,
        schema_validation.UnsupportedVersionError,
        storage.StorageError,
        OSError,
    ) as exc:
        cli_theme.emit_error(
            active_stderr,
            stderr_theme,
            str(exc),
            f"Inspect the input or state file and retry, or run `python3 {cli_theme.PROGRAM_NAME} --help`.",
        )
        return 1
```

`agent-skills/public-skills/review-protocol/tools/review_store.py`:
```python
#!/usr/bin/env python3
"""Executable CLI entry point for Ava Review Protocol artifact operations."""

from __future__ import annotations

import sys

from review_store_lib.cli_dispatch import run_cli

if __name__ == "__main__":
    raise SystemExit(run_cli(sys.argv))
```

Make `review_store.py` executable: `chmod +x agent-skills/public-skills/review-protocol/tools/review_store.py`.

- [ ] **Step 5: Run full Milestone 1 test suite and verify scope**

Run:
```bash
python3 -m unittest discover -s agent-skills/public-skills/review-protocol/tools/tests -v
git status -sb
```
Expected: Every test in `test_addressing.py`, `test_validation.py`, `test_storage_concurrency.py`, `test_operations.py`, and `test_cli_ux.py` PASSES (`OK`), and `git status` shows changes ONLY under `agent-skills/public-skills/review-protocol/` (and `docs/superpowers/`).

- [ ] **Step 6: Commit Task 7**

```bash
git add agent-skills/public-skills/review-protocol/tools/
git commit -m "feat(review-protocol): add review_store CLI, wizard, help contract, and UX tests"
```

---

## Final verification before branch finish

Run these checks from the worktree root after Task 7 completes:

```bash
python3 -m unittest discover -s agent-skills/public-skills/review-protocol/tools/tests -v
python3 agent-skills/public-skills/review-protocol/tools/review_store.py --help
python3 agent-skills/public-skills/review-protocol/tools/review_store.py resolve-dir
git diff --stat origin/develop...HEAD
```

Confirm:
- All unit, conformance, concurrency, integration, UX, and tool-agnosticism tests pass.
- `review_store.py --help` exits `0` with clean usage and examples on stdout.
- `review_store.py resolve-dir` prints valid JSON for this worktree with zero side effects.
- `git diff --stat origin/develop...HEAD` contains ONLY files under `docs/superpowers/` and `agent-skills/public-skills/review-protocol/`.
