# Difit Wrapper Lift-and-Shift (Milestone 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move the Rust `dif` review TUI and browser shell from `agent-skills/public-skills/skills/diff-review/scripts/dif/` to `apps/difit-wrapper/`, drop the committed prebuilt binary, eliminate all upward references into `agent-skills/`, and wire workspace, lint, formatter, and CI checks.

**Architecture:** `apps/difit-wrapper/` becomes a self-contained workspace app (`@avandar/difit-wrapper`, `"private": true`) built from source with Cargo via `run.sh` (which inlines reviewer handle resolution). Repo JS/CSS linters and formatters exclude `apps/difit-wrapper/src/web/frontend/**` (compile-time `include_str!` IIFE fragments) and `apps/difit-wrapper/target/**`, while a dedicated cached Rust CI job in `.github/workflows/pr-develop.yaml` enforces `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, and `cargo test`. Legacy `agent-skills/public-skills/skills/diff-review/` path references are updated minimally so `/diff-review` remains functional until Milestone 6 retires it.

**Tech Stack:** Rust 2024 edition (`cargo`, `rustfmt`, `clippy`), POSIX shell (`sh`), pnpm workspace, oxlint, oxfmt, stylelint, Vitest, Python 3 `unittest`, GitHub Actions.

**Design Spec:** `docs/superpowers/specs/2026-12-06-difit-wrapper-m2-design.md`.

---

## Global constraints

- **Strict M2 boundary:** Do not adapt `apps/difit-wrapper` to the M1 XDG directory layout or JSON schemas (M4), do not split or retire `/diff-review` (M3/M6), and do not refactor `src/web/frontend/**`.
- **Zero upward references:** `apps/difit-wrapper/` must contain zero references into `agent-skills/` or `scripts/get-reviewer-name.sh` / `../ensure-command.py`, enforced by `apps/difit-wrapper/tests/decoupling_guard.rs`.
- **No prebuilt binary:** `apps/difit-wrapper/bin/` must be removed; `run.sh` builds and runs `target/release/dif` via Cargo.
- **No em dashes:** Use periods, colons, or interjection hyphens in all prose and comments.
- **Worktree commits only:** Commit after each task on `feat/difit-wrapper-m2`. Do not push, merge, or open a PR.

## File structure

```text
apps/difit-wrapper/                                     # Moved from agent-skills/.../scripts/dif/ (bin/ removed)
├── package.json                                        # Create: @avandar/difit-wrapper private workspace manifest
├── Cargo.toml                                          # Modify: remove unused chrono, allow clippy::assert_is_empty
├── Cargo.lock                                          # Modify: refreshed after removing unused chrono
├── AGENTS.md                                           # Modify: standalone workspace app docs (no ../../ skill links)
├── CLAUDE.md -> AGENTS.md                              # Preserved relative symlink
├── README.md                                           # Modify: apps/difit-wrapper path and Cargo build docs
├── dif                                                 # Modify: remove ../ensure-command.py reference
├── run.sh                                              # Modify: Cargo-only build + inlined reviewer-name lookup
├── docs/data-model.md                                  # Modify: remove scripts/get-reviewer-name.sh reference
├── src/
│   ├── difit/
│   │   ├── imports.rs                                  # Modify: update reviewer_name() doc comment
│   │   └── server.rs                                   # Modify: #[allow(clippy::too_many_arguments)] on spawn()
│   ├── inject/dispatch.rs                              # Modify: update REVIEWER doc comment
│   └── tui/
│       ├── mod.rs                                      # Format: cargo fmt
│       └── start_review/
│           ├── draw.rs                                 # Modify: std::iter::once(Line::default()) + cargo fmt
│           └── keys.rs                                 # Format: cargo fmt
└── tests/
    ├── decoupling_guard.rs                             # Create: enforces zero upward agent-skills refs and no bin/
    ├── difit_roundtrip.rs                              # Format: cargo fmt
    └── web_shell.rs                                    # Modify: #[allow(clippy::too_many_lines)] on large test

package.json                                            # Modify: diff-review path + test:difit-wrapper script
pnpm-lock.yaml                                          # Modify: register apps/difit-wrapper workspace importer
.oxlintrc.json                                          # Modify: ignore apps/difit-wrapper/{src/web/frontend,target}/**
.oxfmtignore                                            # Modify: ignore apps/difit-wrapper/{src/web/frontend,target}/**
.stylelintignore                                        # Modify: ignore apps/difit-wrapper/{src/web/frontend,target}
scripts/format-changed-files/ignore-patterns.txt        # Modify: ignore apps/difit-wrapper/{src/web/frontend,target}/
.github/workflows/pr-develop.yaml                       # Modify: add cached difit-wrapper Rust CI job
scripts/ci/should-skip-ci/__tests__/ShouldSkipCi.test.ts # Modify: update moved fixture path + add difit-wrapper doc case

agent-skills/public-skills/skills/diff-review/
├── SKILL.md                                            # Modify: point slug refs to apps/difit-wrapper/src/
├── contracts/reporting.md                              # Modify: point fallback runner to apps/difit-wrapper/run.sh
└── scripts/
    ├── ensure-command.py                               # Modify: prefer apps/difit-wrapper/run.sh
    └── test_ensure_command.py                          # Create: unittest coverage for ensure-command.py
```

---

### Task 1: Move `scripts/dif` to `apps/difit-wrapper` and remove prebuilt `bin/dif`

**Files:**
- Move: `agent-skills/public-skills/skills/diff-review/scripts/dif/` -> `apps/difit-wrapper/`
- Delete: `apps/difit-wrapper/bin/dif`

- [ ] **Step 1: Move the crate with `git mv` and remove `bin/`**

Run:

```bash
git mv agent-skills/public-skills/skills/diff-review/scripts/dif apps/difit-wrapper
git rm -r apps/difit-wrapper/bin
```

Expected: `git mv` and `git rm` both exit `0`.

- [ ] **Step 2: Verify directory move, symlink integrity, and removal of `bin/dif`**

Run:

```bash
test -d apps/difit-wrapper/src && test ! -e agent-skills/public-skills/skills/diff-review/scripts/dif && test ! -e apps/difit-wrapper/bin && readlink apps/difit-wrapper/CLAUDE.md
```

Expected: prints `AGENTS.md` and exits `0`.

- [ ] **Step 3: Commit the history-preserving move**

```bash
git commit -m "refactor(difit-wrapper): move dif crate from diff-review skill to apps/difit-wrapper"
```

---

### Task 2: Remove prebuilt fallback and all upward `agent-skills/` references (TDD)

**Files:**
- Create: `apps/difit-wrapper/tests/decoupling_guard.rs`
- Modify: `apps/difit-wrapper/run.sh`
- Modify: `apps/difit-wrapper/dif`
- Modify: `apps/difit-wrapper/AGENTS.md`
- Modify: `apps/difit-wrapper/README.md`
- Modify: `apps/difit-wrapper/docs/data-model.md:27-38`
- Modify: `apps/difit-wrapper/src/difit/imports.rs:89-100`
- Modify: `apps/difit-wrapper/src/inject/dispatch.rs:19-28`

- [ ] **Step 1: Write the failing decoupling guard test**

Create `apps/difit-wrapper/tests/decoupling_guard.rs`:

```rust
//! Guard test ensuring `apps/difit-wrapper` remains decoupled from
//! `agent-skills/` and does not carry or reference a prebuilt `bin/dif` binary.

use std::fs;
use std::path::{Path, PathBuf};

const FORBIDDEN_PATTERNS: &[&str] = &[
    "agent-skills/",
    "../get-reviewer-name.sh",
    "scripts/get-reviewer-name.sh",
    "../ensure-command.py",
    "scripts/ensure-command.py",
    "../../SKILL.md",
    "../../contracts/",
    "../../modes/",
    "../../walkthrough/",
    "bin/dif",
];

fn collect_files(root: &Path, collected: &mut Vec<PathBuf>) {
    let entries = fs::read_dir(root)
        .unwrap_or_else(|error| panic!("failed to read {}: {error}", root.display()));
    for entry_result in entries {
        let entry = entry_result
            .unwrap_or_else(|error| panic!("failed to read dir entry in {}: {error}", root.display()));
        let path = entry.path();
        let file_name = entry.file_name();
        if path.is_dir() {
            if file_name == "target" || file_name == ".git" {
                continue;
            }
            collect_files(&path, collected);
        } else {
            collected.push(path);
        }
    }
}

#[test]
fn bin_directory_is_absent() {
    let manifest_dir = Path::new(env!("CARGO_MANIFEST_DIR"));
    assert!(
        !manifest_dir.join("bin").exists(),
        "prebuilt bin/ directory must not exist in apps/difit-wrapper"
    );
}

#[test]
fn no_upward_agent_skills_or_legacy_bundle_references() {
    let manifest_dir = Path::new(env!("CARGO_MANIFEST_DIR"));
    let mut files = Vec::new();
    collect_files(manifest_dir, &mut files);
    files.sort();

    let mut violations = Vec::new();
    for file_path in files {
        let rel_path = file_path
            .strip_prefix(manifest_dir)
            .expect("collected file lives under CARGO_MANIFEST_DIR");
        if rel_path == Path::new("tests/decoupling_guard.rs") {
            continue;
        }
        let Ok(contents) = fs::read_to_string(&file_path) else {
            continue;
        };
        for (line_index, line) in contents.lines().enumerate() {
            for pattern in FORBIDDEN_PATTERNS {
                if line.contains(pattern) {
                    let line_number = line_index + 1;
                    violations.push(format!(
                        "{}:{line_number}: forbidden reference `{pattern}` -> {}",
                        rel_path.display(),
                        line.trim()
                    ));
                }
            }
        }
    }

    assert!(
        violations.is_empty(),
        "found forbidden upward or legacy-bundle references in apps/difit-wrapper:\n{}",
        violations.join("\n")
    );
}
```

- [ ] **Step 2: Run the guard test to verify it fails (RED)**

Run:

```bash
(cd apps/difit-wrapper && cargo test --test decoupling_guard)
```

Expected: `bin_directory_is_absent` PASSES; `no_upward_agent_skills_or_legacy_bundle_references` FAILS listing violations in `AGENTS.md`, `README.md`, `dif`, `docs/data-model.md`, `run.sh`, `src/difit/imports.rs`, and `src/inject/dispatch.rs`.

- [ ] **Step 3: Rewrite `apps/difit-wrapper/run.sh` to build via Cargo and inline reviewer-name lookup**

Replace the full contents of `apps/difit-wrapper/run.sh`:

```sh
#!/bin/sh
# run.sh - build (if needed) and exec the `dif` review TUI binary.
#
# Entry point invoked by the root `pnpm diff-review` script and the optional
# `dif` zsh wrapper in this directory. Rebuilds target/release/dif via Cargo
# whenever Cargo.toml, Cargo.lock, or any file under src/ is newer than the
# binary, then forwards all arguments to `dif`.
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
BUILT="$SCRIPT_DIR/target/release/dif"
MANIFEST="$SCRIPT_DIR/Cargo.toml"
LOCKFILE="$SCRIPT_DIR/Cargo.lock"
SRC_DIR="$SCRIPT_DIR/src"

need_build=0
if [ ! -x "$BUILT" ]; then
  need_build=1
elif [ "$MANIFEST" -nt "$BUILT" ]; then
  need_build=1
elif [ -f "$LOCKFILE" ] && [ "$LOCKFILE" -nt "$BUILT" ]; then
  need_build=1
elif [ -n "$(find "$SRC_DIR" -type f -newer "$BUILT" -print 2>/dev/null | head -n 1)" ]; then
  # Any file under src/ - not just *.rs. The web-shell frontend
  # (src/web/frontend/*.js|css|html) is `include_str!`'d into the binary, so a
  # frontend-only edit must rebuild too; a *.rs-only check silently ships a
  # stale UI.
  need_build=1
fi

if [ "$need_build" -eq 1 ]; then
  if ! command -v cargo >/dev/null 2>&1; then
    echo "dif: cargo is required to build apps/difit-wrapper from source." >&2
    echo "Install Rust (https://rustup.rs) and re-run." >&2
    exit 1
  fi
  echo "Building dif..." >&2
  ( cd "$SCRIPT_DIR" && cargo build --release ) || exit 1
  touch "$BUILT" 2>/dev/null || true
fi

if [ ! -x "$BUILT" ]; then
  echo "dif: expected runnable binary at $BUILT after cargo build --release" >&2
  exit 1
fi

# Attribute the reviewer's own difit comments to their real handle (gh/git) so
# they read as e.g. "jpsyx" rather than difit's generic default. Respect an
# already-set value so callers can override.
resolve_reviewer_name() {
  if command -v gh >/dev/null 2>&1; then
    login=$(gh api user --jq .login 2>/dev/null || true)
    if [ -n "${login:-}" ] && [ "$login" != "null" ]; then
      printf '%s\n' "$login"
      return 0
    fi
  fi

  name=$(git config user.name 2>/dev/null || true)
  if [ -n "${name:-}" ]; then
    printf '%s\n' "$name"
    return 0
  fi

  printf 'reviewer\n'
}

if [ -z "${DIFF_REVIEW_REVIEWER:-}" ]; then
  DIFF_REVIEW_REVIEWER=$(resolve_reviewer_name 2>/dev/null || echo reviewer)
  export DIFF_REVIEW_REVIEWER
fi

exec "$BUILT" "$@"
```

- [ ] **Step 4: Update `apps/difit-wrapper/dif`**

Replace lines 1-9 of `apps/difit-wrapper/dif`:

```sh
# dif - review a local diff in difit as a live conversation with claude.
#
# Optional global entry point: source this file as a zsh function (e.g. from
# your ~/.zshrc) so `dif` is on your PATH. It delegates to the directly-runnable
# `run.sh` in this directory, which owns the build/exec logic. In this repo,
# the primary entry point is `pnpm diff-review`; this wrapper is only for users
# who also want a global `dif` command.
```

- [ ] **Step 5: Update `apps/difit-wrapper/AGENTS.md`**

Update the intro (lines 1-8), the coupling section (lines 35-78), and the build note (lines 144-146) in `apps/difit-wrapper/AGENTS.md`:

- Lines 1-8:
```markdown
# AGENTS.md

You are an AI agent working in `apps/difit-wrapper/`.
This file is the single entry point for anything an agent needs to know about
the app. **Read it before changing code.** (Other agent tools - Codex,
opencode, Cursor - also resolve `AGENTS.md`; `CLAUDE.md` is a symlink to this
file so Claude Code picks it up too.)
```

- Lines 35-78:
```markdown
## Review workflow boundary

`dif` renders and orchestrates live reviews against the on-disk `.difit/`
artifacts (transcript, diff guide, summary, test plan, and reviewed state)
documented in `docs/data-model.md` and `docs/integrations.md`. Keep this crate
self-contained: never add upward path references into external skill directories.

- **Respect the artifact boundary.** This Rust crate renders, watches, mirrors,
  and triggers review artifacts; prose and content generation rules belong to
  the external review skill that writes those files, not this crate.
- **The diff guide must stay current.** Whenever code changes during a review,
  the guide markdown under `.difit/` must be regenerated so it always reflects
  the present diff. `dif` triggers regeneration (`Ctrl+G`) and renders the
  result.
- **The diff never waits on the LLM.** difit needs only git, so `dif` always
  starts difit, the poller, the session metadata, and the browser shell at
  launch - even with no prepared review. It creates the transcript as `[]`
  first and shows the diff immediately. Nothing in this crate may reintroduce a
  wait for review artifacts before showing the diff.
- **A launch never starts a review.** The LLM pane comes up **idle**: nothing is
  typed into it at launch, fresh or resumed. With no prepared review, `dif` asks
  in the start-review modal (`tui/start_review/`), and *only* an explicit Yes
  injects `/diff-review [comparison]`; a No starts nothing. Generating a review
  costs the user real tokens and time, so it is always their call. Nothing in
  this crate may reintroduce an automatic kickoff - if you find yourself passing
  a prompt to `session::build_llm_command` on a launch path, stop.
  Once a review *is* running, the guide, summary, test plan, and `claude` threads
  fill in as they are written.
- **The transcript is a two-way channel.** The poller mirrors difit's state into
  it, *and* imports back out of it: a write the poller did not make is an
  out-of-band round, so entries difit has never held are POSTed to
  `/api/comment-imports` instead of being overwritten. difit remains the source
  of truth for the conversation; see `docs/integrations.md`.
```

- Lines 144-146:
```markdown
The `run.sh` script (invoked by `pnpm diff-review` and the optional `dif` zsh
wrapper) builds `target/release/dif` via Cargo whenever sources change and
execs it. Users never need to run `cargo run` manually.
```

- [ ] **Step 6: Update `apps/difit-wrapper/README.md`**

Update lines 1-6 and lines 54-65 of `apps/difit-wrapper/README.md`:

- Lines 1-6:
```markdown
# `dif`: review a diff in difit as a live conversation with an LLM

`dif` is a Rust TUI in `apps/difit-wrapper/` that wraps
[difit](https://github.com/yoshiko-pg/difit). Run it from the repo root with
`pnpm diff-review` (or source `apps/difit-wrapper/dif` for a global `dif`
command). It opens a two-pane terminal shell:
```

- Lines 54-65:
```markdown
## Build / test

`run.sh` (invoked by `pnpm diff-review` and the `dif` zsh wrapper) compiles
`target/release/dif` from source via Cargo whenever `Cargo.toml`, `Cargo.lock`,
or any file under `src/` changes. You can also build, lint, and test directly:

```sh
cargo build --release   # produces target/release/dif
cargo fmt --check       # formatting check
cargo clippy --all-targets -- -D warnings
cargo test              # full suite
```
```

- [ ] **Step 7: Update `docs/data-model.md`, `src/difit/imports.rs`, and `src/inject/dispatch.rs`**

- In `apps/difit-wrapper/docs/data-model.md` lines 31-34, replace:
```markdown
resolved handle (`reviewer_name()` in `src/difit/imports.rs`, from the
`DIFF_REVIEW_REVIEWER` env var that `run.sh` sets via
`scripts/get-reviewer-name.sh`, defaulting to `"reviewer"`). So the reviewer's
```
with:
```markdown
resolved handle (`reviewer_name()` in `src/difit/imports.rs`, from the
`DIFF_REVIEW_REVIEWER` env var that `run.sh` resolves from `gh` /
`git config user.name`, defaulting to `"reviewer"`). So the reviewer's
```

- In `apps/difit-wrapper/src/difit/imports.rs` lines 91-93, replace:
```rust
/// Resolved at runtime from the `DIFF_REVIEW_REVIEWER` env var (set by `run.sh`
/// from `scripts/get-reviewer-name.sh`), defaulting to `"reviewer"` when
/// unset/empty. Never hardcoded to a person.
```
with:
```rust
/// Resolved at runtime from the `DIFF_REVIEW_REVIEWER` env var (set by `run.sh`
/// from `gh` or `git config user.name`), defaulting to `"reviewer"` when
/// unset/empty. Never hardcoded to a person.
```

- In `apps/difit-wrapper/src/inject/dispatch.rs` lines 22-24, replace:
```rust
/// [`crate::difit::imports::reviewer_name`] (from the `DIFF_REVIEW_REVIEWER`
/// env var, set by `run.sh` via `scripts/get-reviewer-name.sh`), which relabels
/// difit's `"User"` default to the reviewer's real handle. Reviewer *matching*
```
with:
```rust
/// [`crate::difit::imports::reviewer_name`] (from the `DIFF_REVIEW_REVIEWER`
/// env var, set by `run.sh`), which relabels
/// difit's `"User"` default to the reviewer's real handle. Reviewer *matching*
```

- [ ] **Step 8: Verify POSIX syntax of `run.sh` and re-run decoupling guard (GREEN)**

Run:

```bash
test -x apps/difit-wrapper/run.sh && sh -n apps/difit-wrapper/run.sh && (cd apps/difit-wrapper && cargo test --test decoupling_guard)
```

Expected: `sh -n` exits `0` and both tests in `decoupling_guard` PASS (`2 passed; 0 failed`).

- [ ] **Step 9: Commit Task 2**

```bash
git add apps/difit-wrapper/tests/decoupling_guard.rs \
  apps/difit-wrapper/run.sh \
  apps/difit-wrapper/dif \
  apps/difit-wrapper/AGENTS.md \
  apps/difit-wrapper/README.md \
  apps/difit-wrapper/docs/data-model.md \
  apps/difit-wrapper/src/difit/imports.rs \
  apps/difit-wrapper/src/inject/dispatch.rs
git commit -m "refactor(difit-wrapper): inline reviewer lookup and enforce zero upward agent-skills refs"
```

---

### Task 3: Satisfy strict `cargo fmt` and `cargo clippy --all-targets -- -D warnings`

**Files:**
- Modify: `apps/difit-wrapper/Cargo.toml:12-53`
- Modify: `apps/difit-wrapper/Cargo.lock`
- Modify: `apps/difit-wrapper/src/difit/server.rs:100-110`
- Modify: `apps/difit-wrapper/src/tui/start_review/draw.rs:75-78`
- Modify: `apps/difit-wrapper/tests/web_shell.rs:75-77`
- Format: `apps/difit-wrapper/src/tui/mod.rs`, `apps/difit-wrapper/src/tui/start_review/draw.rs`, `apps/difit-wrapper/src/tui/start_review/keys.rs`, `apps/difit-wrapper/tests/difit_roundtrip.rs`, `apps/difit-wrapper/tests/decoupling_guard.rs`

- [ ] **Step 1: Confirm baseline strict `fmt` and `clippy` failures**

Run:

```bash
(cd apps/difit-wrapper && cargo fmt --check || true)
(cd apps/difit-wrapper && cargo clippy --all-targets -- -D warnings || true)
```

Expected: `cargo fmt --check` reports diffs in `src/tui/mod.rs`, `src/tui/start_review/draw.rs`, `src/tui/start_review/keys.rs`, and `tests/difit_roundtrip.rs`; `cargo clippy` reports `too_many_arguments` (`src/difit/server.rs:101`), `iter_on_single_items` (`src/tui/start_review/draw.rs:75`), `too_many_lines` (`tests/web_shell.rs:76`), `assert_is_empty` in unit tests, and unused dependency `chrono`.

- [ ] **Step 2: Update `apps/difit-wrapper/Cargo.toml`**

1. Remove the unused dependency line:
```toml
chrono = { version = "0.4", default-features = false, features = ["clock"] }
```

2. Add `assert_is_empty = "allow"` under `[lints.clippy]`:
```toml
[lints.clippy]
pedantic = { level = "warn", priority = -1 }
nursery = { level = "warn", priority = -1 }
assert_is_empty = "allow"
doc_markdown = "allow"
struct_excessive_bools = "allow"
missing_errors_doc = "allow"
missing_panics_doc = "allow"
```

- [ ] **Step 3: Apply the three minimal Clippy fixes**

1. In `apps/difit-wrapper/src/tui/start_review/draw.rs` lines 75-77, replace:
```rust
    [Line::default()]
        .into_iter()
        .chain(body)
```
with:
```rust
    std::iter::once(Line::default())
        .chain(body)
```

2. In `apps/difit-wrapper/src/difit/server.rs` line 100, add `#[allow(clippy::too_many_arguments)]` above `pub fn spawn`:
```rust
/// Spawn difit in a read-only PTY pane.
#[allow(clippy::too_many_arguments)]
pub fn spawn(
```

3. In `apps/difit-wrapper/tests/web_shell.rs` line 75, add `#[allow(clippy::too_many_lines)]` above `fn serves_shell_assets_and_fails_soft_without_difit`:
```rust
#[test]
#[allow(clippy::too_many_lines)]
fn serves_shell_assets_and_fails_soft_without_difit() {
```

- [ ] **Step 4: Run `cargo fmt` and verify strict `fmt`, `clippy`, and `test`**

Run:

```bash
(cd apps/difit-wrapper && cargo fmt && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test)
```

Expected:
- `cargo fmt --check` exits `0` with no output.
- `cargo clippy --all-targets -- -D warnings` exits `0` with zero warnings (including zero manifest warnings).
- `cargo test` exits `0` with all unit and integration tests passing.

- [ ] **Step 5: Commit Task 3**

```bash
git add apps/difit-wrapper/Cargo.toml \
  apps/difit-wrapper/Cargo.lock \
  apps/difit-wrapper/src/difit/server.rs \
  apps/difit-wrapper/src/tui/mod.rs \
  apps/difit-wrapper/src/tui/start_review/draw.rs \
  apps/difit-wrapper/src/tui/start_review/keys.rs \
  apps/difit-wrapper/tests/decoupling_guard.rs \
  apps/difit-wrapper/tests/difit_roundtrip.rs \
  apps/difit-wrapper/tests/web_shell.rs
git commit -m "chore(difit-wrapper): satisfy cargo fmt and clippy strict checks"
```

---

### Task 4: Wire pnpm workspace, root scripts, and repo lint/formatter ignores

**Files:**
- Create: `apps/difit-wrapper/package.json`
- Modify: `package.json:18-32`
- Modify: `pnpm-lock.yaml`
- Modify: `.oxlintrc.json:43-69`
- Modify: `.oxfmtignore:31-51`
- Modify: `.stylelintignore:1-14`
- Modify: `scripts/format-changed-files/ignore-patterns.txt:13-22`

- [ ] **Step 1: Create `apps/difit-wrapper/package.json`**

Create `apps/difit-wrapper/package.json`:

```json
{
  "name": "@avandar/difit-wrapper",
  "version": "0.0.0",
  "private": true,
  "description": "Difit review TUI and browser shell wrapper",
  "license": "CPAL-1.0",
  "scripts": {
    "dev": "sh run.sh",
    "build": "cargo build --release",
    "test": "cargo test",
    "lint": "cargo clippy --all-targets -- -D warnings",
    "format:check": "cargo fmt --check"
  }
}
```

- [ ] **Step 2: Update root `package.json`**

In `package.json`:

1. Update line 19:
```json
    "diff-review": "sh apps/difit-wrapper/run.sh",
```

2. Add `"test:difit-wrapper"` right after `"test:dev-fanout-server"` (line 29):
```json
    "test:dev-fanout-server": "pnpm --filter @avandar/dev-fanout-server test",
    "test:difit-wrapper": "pnpm --filter @avandar/difit-wrapper test",
```

- [ ] **Step 3: Refresh `pnpm-lock.yaml` for the new workspace importer**

Run:

```bash
pnpm install --lockfile-only && pnpm install --frozen-lockfile
```

Expected: Both commands exit `0`, and `git diff pnpm-lock.yaml` adds only the `apps/difit-wrapper: {}` importer entry.

- [ ] **Step 4: Update `.oxlintrc.json`, `.oxfmtignore`, `.stylelintignore`, and `scripts/format-changed-files/ignore-patterns.txt`**

1. In `.oxlintrc.json`, add two entries to `ignorePatterns` right after `"apps/desktop/.electrobun-cache/**"`:
```json
    "apps/difit-wrapper/src/web/frontend/**",
    "apps/difit-wrapper/target/**",
```

2. In `.oxfmtignore`, update lines 31-46 to move the IIFE explanation onto `apps/difit-wrapper/` and add both paths:
```text
# Trees oxlint already excludes, kept in sync so the formatter and the linter
# agree on what is "our" code. Most are gitignored too, but not all:
# `agent-skills/` is vendored skill content that we do not restyle, and
# `apps/difit-wrapper/src/web/frontend/` holds compile-time `include_str!`
# IIFE fragments (`shell.js` / `boot.js`) that no JS parser can read standalone.
.claude
.claude/**
.cursor
.cursor/**
.opencode
.opencode/**
agent-skills/**
apps/desktop/build/**
apps/desktop/bundle/**
apps/desktop/.electrobun-cache/**
apps/difit-wrapper/src/web/frontend/**
apps/difit-wrapper/target/**
```

3. In `.stylelintignore`, append:
```text

# The difit-wrapper web shell's embedded stylesheet is plain browser CSS loaded
# via `include_str!`, not CSS Modules, and target/ holds Rust build artifacts.
apps/difit-wrapper/src/web/frontend
apps/difit-wrapper/target
```

4. In `scripts/format-changed-files/ignore-patterns.txt`, append:
```text

# difit-wrapper embedded web-shell IIFE fragments/plain CSS and Cargo build output
^apps/difit-wrapper/src/web/frontend/
^apps/difit-wrapper/target/
```

- [ ] **Step 5: Verify workspace scripts, oxlint/stylelint, oxfmt, and `verify:packages`**

Run:

```bash
pnpm --filter @avandar/difit-wrapper format:check && \
pnpm --filter @avandar/difit-wrapper lint && \
pnpm test:difit-wrapper && \
pnpm lint && \
pnpm exec oxfmt --check --ignore-path .oxfmtignore apps/difit-wrapper/package.json package.json .oxlintrc.json
```

Expected: All five commands exit `0`. (If `oxfmt --check` reports formatting differences in any JSON file we edited, run `pnpm exec oxfmt --ignore-path .oxfmtignore apps/difit-wrapper/package.json package.json .oxlintrc.json` and re-check.)

- [ ] **Step 6: Commit Task 4**

```bash
git add apps/difit-wrapper/package.json \
  package.json \
  pnpm-lock.yaml \
  .oxlintrc.json \
  .oxfmtignore \
  .stylelintignore \
  scripts/format-changed-files/ignore-patterns.txt
git commit -m "chore(difit-wrapper): wire workspace package, root scripts, and lint ignores"
```

---

### Task 5: Add GitHub Actions CI job and update `ShouldSkipCi` test fixture

**Files:**
- Modify: `.github/workflows/pr-develop.yaml:218-239`
- Modify: `scripts/ci/should-skip-ci/__tests__/ShouldSkipCi.test.ts:84-120`

- [ ] **Step 1: Add the `difit-wrapper` job to `.github/workflows/pr-develop.yaml`**

Append after the `verify-packages` job at the end of `.github/workflows/pr-develop.yaml`:

```yaml

  # Rust formatting, Clippy strict lint, and unit/integration tests for
  # apps/difit-wrapper. Independent of Node/Supabase jobs so it stays fast.
  difit-wrapper:
    needs: check-skip
    if: needs.check-skip.outputs.should-skip != 'true'
    runs-on: ubuntu-latest
    timeout-minutes: 15
    defaults:
      run:
        working-directory: apps/difit-wrapper
    steps:
      - uses: actions/checkout@v5
      - uses: dtolnay/rust-toolchain@stable
        with:
          components: rustfmt, clippy
      - uses: Swatinem/rust-cache@v2
        with:
          workspaces: apps/difit-wrapper
      - run: cargo fmt --check
      - run: cargo clippy --all-targets -- -D warnings
      - run: cargo test
```

- [ ] **Step 2: Update `scripts/ci/should-skip-ci/__tests__/ShouldSkipCi.test.ts`**

1. In `rejects markdown files outside allowed doc and skill roots` (lines 85-92), add `"apps/difit-wrapper/docs/architecture.md"`:
```ts
    const rejectedPaths = [
      "plugins/mozambique/content/intro.md",
      "public/help.md",
      "DESIGN.md",
      "CHANGELOG.md",
      "apps/ava-video-producer/docs/guide.md",
      "apps/difit-wrapper/docs/architecture.md",
      "src/components/Help/notes.md",
    ];
```

2. In `rejects non-markdown files inside allowed doc and skill roots` (lines 104-111), replace `"agent-skills/public-skills/skills/diff-review/scripts/dif/src/cli.rs"` with `"agent-skills/public-skills/review-protocol/tools/review_store.py"`:
```ts
    const rejectedPaths = [
      "docs/ai-agent/eval-runs/r1/summary.json",
      "agent-skills/symlink-skills-dirs.sh",
      "agent-skills/public-skills/review-protocol/tools/review_store.py",
      ".agents/skills/impeccable/scripts/impeccable",
      ".claude/skills/foo/script.js",
      "docs/page.mdx",
    ];
```

- [ ] **Step 3: Validate YAML syntax and run `ShouldSkipCi` tests**

Run:

```bash
python3 -c 'import yaml; yaml.safe_load(open(".github/workflows/pr-develop.yaml"))' && \
pnpm vitest run scripts/ci/should-skip-ci/__tests__/ShouldSkipCi.test.ts
```

(If PyYAML is not installed in system Python, use `node -e 'import("node:fs").then(async fs => { const yaml = await import("yaml"); yaml.parse(fs.readFileSync(".github/workflows/pr-develop.yaml", "utf8")); console.log("YAML OK"); })'` via `apps/ava-cli` or `pnpm exec`.)

Expected: YAML parses cleanly and all tests in `ShouldSkipCi.test.ts` PASS.

- [ ] **Step 4: Commit Task 5**

```bash
git add .github/workflows/pr-develop.yaml \
  scripts/ci/should-skip-ci/__tests__/ShouldSkipCi.test.ts
git commit -m "ci(difit-wrapper): add Rust lint/test job and update skip-ci fixture"
```

---

### Task 6: Update legacy `/diff-review` skill references to `apps/difit-wrapper` (TDD)

**Files:**
- Create: `agent-skills/public-skills/skills/diff-review/scripts/test_ensure_command.py`
- Modify: `agent-skills/public-skills/skills/diff-review/scripts/ensure-command.py`
- Modify: `agent-skills/public-skills/skills/diff-review/contracts/reporting.md:19-26`
- Modify: `agent-skills/public-skills/skills/diff-review/SKILL.md:99-121`

- [ ] **Step 1: Write failing tests for `ensure-command.py`**

Create `agent-skills/public-skills/skills/diff-review/scripts/test_ensure_command.py`:

```python
#!/usr/bin/env python3
"""Tests for ensure-command.py. Run: python3 -m unittest test_ensure_command.py"""

from __future__ import annotations

import importlib.util
import io
import json
import sys
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path


def _load_ensure_command():
    script_path = Path(__file__).with_name("ensure-command.py")
    spec = importlib.util.spec_from_file_location("ensure_command", script_path)
    if spec is None or spec.loader is None:
        raise FileNotFoundError(f"Missing script: {script_path}")
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


ensure_command = _load_ensure_command()


class EnsureCommandTests(unittest.TestCase):
    """Verify runner discovery and package.json updates in ensure-command.py."""

    def test_prefers_apps_difit_wrapper_runner_when_present(self) -> None:
        with tempfile.TemporaryDirectory() as tmp_dir:
            repo_root = Path(tmp_dir)
            (repo_root / "package.json").write_text(
                '{\n  "name": "demo",\n  "scripts": {\n    "dev": "vite"\n  }\n}\n',
                encoding="utf-8",
            )
            runner = repo_root / "apps" / "difit-wrapper" / "run.sh"
            runner.parent.mkdir(parents=True)
            runner.write_text("#!/bin/sh\nexit 0\n", encoding="utf-8")

            stdout = io.StringIO()
            with redirect_stdout(stdout):
                exit_code = ensure_command.main(["ensure-command.py", str(repo_root)])

            self.assertEqual(exit_code, 0)
            self.assertEqual(
                stdout.getvalue().strip(),
                "ADDED sh apps/difit-wrapper/run.sh",
            )
            pkg = json.loads((repo_root / "package.json").read_text(encoding="utf-8"))
            self.assertEqual(
                pkg["scripts"]["diff-review"],
                "sh apps/difit-wrapper/run.sh",
            )

    def test_returns_exists_when_diff_review_script_already_present(self) -> None:
        with tempfile.TemporaryDirectory() as tmp_dir:
            repo_root = Path(tmp_dir)
            (repo_root / "package.json").write_text(
                '{\n  "scripts": {\n    "diff-review": "sh apps/difit-wrapper/run.sh"\n  }\n}\n',
                encoding="utf-8",
            )

            stdout = io.StringIO()
            with redirect_stdout(stdout):
                exit_code = ensure_command.main(["ensure-command.py", str(repo_root)])

            self.assertEqual(exit_code, 0)
            self.assertEqual(stdout.getvalue().strip(), "EXISTS")

    def test_fails_cleanly_when_no_runner_exists_anywhere(self) -> None:
        with tempfile.TemporaryDirectory() as tmp_dir:
            repo_root = Path(tmp_dir)
            (repo_root / "package.json").write_text(
                '{\n  "name": "demo",\n  "scripts": {}\n}\n',
                encoding="utf-8",
            )

            stdout = io.StringIO()
            stderr = io.StringIO()
            with redirect_stdout(stdout), redirect_stderr(stderr):
                exit_code = ensure_command.main(["ensure-command.py", str(repo_root)])

            self.assertEqual(exit_code, 2)
            self.assertIn("apps/difit-wrapper/run.sh", stderr.getvalue())


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 2: Run the test to verify it fails (RED)**

Run:

```bash
python3 -m unittest agent-skills/public-skills/skills/diff-review/scripts/test_ensure_command.py
```

Expected: `test_prefers_apps_difit_wrapper_runner_when_present` and `test_fails_cleanly_when_no_runner_exists_anywhere` FAIL because `ensure-command.py` still returns the removed absolute path `<skill-dir>/scripts/dif/run.sh`.

- [ ] **Step 3: Update `agent-skills/public-skills/skills/diff-review/scripts/ensure-command.py`**

Update the module docstring, runner constants, `find_vendored_runner`, `runner_value`, and missing-runner handling in `main`:

```python
APP_RUNNER_REL = os.path.join("apps", "difit-wrapper", "run.sh")

# Suffixes a committed `dif` runner ends with, preferring apps/difit-wrapper
# and falling back to any legacy vendored copy inside the repo.
RUNNER_SUFFIXES = (
    APP_RUNNER_REL,
    os.path.join("diff-review", "scripts", "dif", "run.sh"),
)
```

In `find_vendored_runner(pkg_dir: Path) -> Path | None`:
```python
    for root, dirs, files in os.walk(pkg_dir):
        dirs[:] = [d for d in dirs if d not in PRUNE_DIRS and not d.startswith(".")]
        if "run.sh" in files:
            candidate = Path(root) / "run.sh"
            if any(str(candidate).endswith(suffix) for suffix in RUNNER_SUFFIXES):
                matches.append(candidate)
```

In `runner_value(pkg_dir: Path) -> str | None`:
```python
def runner_value(pkg_dir: Path) -> str | None:
    """The script value: `sh <runner>`, repo-relative whenever possible.

    Order of preference:
    1. `apps/difit-wrapper/run.sh` inside `pkg_dir`.
    2. A sibling `dif/run.sh` next to this script (legacy bundled layout),
       when that file exists on disk.
    3. A runner vendored elsewhere in the repo (`apps/difit-wrapper/run.sh` or
       legacy `diff-review/scripts/dif/run.sh`).
    Returns None if no runner exists on disk.
    """
    app_runner = (pkg_dir / APP_RUNNER_REL).resolve()
    if app_runner.is_file():
        rel = rel_if_inside(app_runner, pkg_dir)
        if rel is not None:
            return f"sh {Path(rel).as_posix()}"

    own = (Path(__file__).resolve().parent / "dif" / "run.sh").resolve()
    if own.is_file():
        rel = rel_if_inside(own, pkg_dir)
        if rel is not None:
            return f"sh {Path(rel).as_posix()}"
        return f"sh {own}"

    vendored = find_vendored_runner(pkg_dir)
    if vendored is not None:
        rel = rel_if_inside(vendored.resolve(), pkg_dir)
        if rel is not None:
            return f"sh {Path(rel).as_posix()}"

    return None
```

In `main(argv: list[str]) -> int`, right after `value = runner_value(pkg_path.parent)`:
```python
    value = runner_value(pkg_path.parent)
    if value is None:
        print(
            "ERROR: no dif runner found (expected apps/difit-wrapper/run.sh in the repo).",
            file=sys.stderr,
        )
        return 2
```

Also update line 5 of the module docstring from `(via scripts/dif/run.sh)` to `(via apps/difit-wrapper/run.sh)`.

- [ ] **Step 4: Update `contracts/reporting.md` and `SKILL.md` in legacy `diff-review`**

1. In `agent-skills/public-skills/skills/diff-review/contracts/reporting.md` line 25, replace:
```markdown
- No package script, including `NO_PACKAGE_JSON`:
  `→ Run: sh <skill-dir>/scripts/dif/run.sh <args>`
```
with:
```markdown
- No package script, including `NO_PACKAGE_JSON`:
  `→ Run: sh apps/difit-wrapper/run.sh <args>`
```

2. In `agent-skills/public-skills/skills/diff-review/SKILL.md`:
- Lines 99-101, replace:
```text
scripts/        validators, helpers, the glossary marker, the changed-unit
                lister, the blast radius counter, the PDF renderer, and
                the dif runner
```
with:
```text
scripts/        validators, helpers, the glossary marker, the changed-unit
                lister, the blast radius counter, and the PDF renderer
```
- Lines 119-120, replace:
```markdown
Use the slug rules in `scripts/dif/src/comparison.rs` and
`scripts/dif/src/slug.rs`. Append these suffixes to the stem:
```
with:
```markdown
Use the slug rules in `apps/difit-wrapper/src/comparison.rs` and
`apps/difit-wrapper/src/slug.rs`. Append these suffixes to the stem:
```

- [ ] **Step 5: Run all legacy `diff-review` Python tests (GREEN)**

Run:

```bash
python3 -m unittest discover -s agent-skills/public-skills/skills/diff-review/scripts -p "test_*.py" -v
```

Expected: All tests in `test_ensure_command.py`, `test_blast_radius.py`, `test_list_changed_units.py`, `test_mark_glossary_terms.py`, and `test_render_pdf.py` PASS.

- [ ] **Step 6: Commit Task 6**

```bash
git add agent-skills/public-skills/skills/diff-review/scripts/ensure-command.py \
  agent-skills/public-skills/skills/diff-review/scripts/test_ensure_command.py \
  agent-skills/public-skills/skills/diff-review/contracts/reporting.md \
  agent-skills/public-skills/skills/diff-review/SKILL.md
git commit -m "fix(diff-review): point legacy skill references to apps/difit-wrapper"
```

---

### Task 7: Full end-to-end verification

**Files:**
- Verify only (no planned code edits; fix anything caught before finishing).

- [ ] **Step 1: Verify Rust build, format, Clippy, tests, and `run.sh` smoke test**

Run:

```bash
sh -n apps/difit-wrapper/run.sh && \
pnpm --filter @avandar/difit-wrapper format:check && \
pnpm --filter @avandar/difit-wrapper lint && \
pnpm test:difit-wrapper && \
pnpm --filter @avandar/difit-wrapper build && \
sh apps/difit-wrapper/run.sh --help
```

Expected: All commands exit `0`; `run.sh --help` prints `dif` CLI usage help cleanly.

- [ ] **Step 2: Verify repo lint, workspace lockfile, package verification, pre-push formatter, and unit tests**

Run:

```bash
pnpm lint && \
pnpm install --frozen-lockfile && \
pnpm verify:packages && \
pnpm vitest run scripts/ci/should-skip-ci/__tests__/ShouldSkipCi.test.ts && \
python3 -m unittest discover -s agent-skills/public-skills/skills/diff-review/scripts -p "test_*.py" && \
python3 -m unittest discover -s agent-skills/public-skills/review-protocol/tools/tests -p "test_*.py" && \
./scripts/format-changed-files/format-changed-files.sh
```

Expected: Every command exits `0` (`format-changed-files.sh` exits `0` with no rewritten files and no lint errors).

- [ ] **Step 3: Audit remaining `scripts/dif` references and working tree cleanliness**

Run:

```bash
rg -n "scripts/dif" --glob '!.git/**' --glob '!pnpm-lock.yaml' --glob '!docs/superpowers/**' || true
git status -s
```

Expected:
- `rg` matches only the intentional legacy-repo fallback suffix in `agent-skills/public-skills/skills/diff-review/scripts/ensure-command.py`.
- `git status -s` is completely clean (zero untracked or unstaged files).
