# Standardized Review Protocol M6b: Legacy `/diff-review` Retirement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Load `super-wrapper` first. It
> chooses inline, native subagent, or relay execution autonomously and then
> drives `superpowers:subagent-driven-development` or
> `superpowers:executing-plans` task by task. Steps use checkbox (`- [ ]`)
> syntax for tracking.

**Goal:** Retire the legacy `diff-review` skill and its two tracked symlinks,
move `dif` configuration out of the repository's `.difit/` into a
per-repository XDG config file, remove the last `.difit/` runtime access from
the `dif` binary, and bring ignore, formatter, CI test, and documentation
references in line, while every entry point people use keeps working.

**Architecture:** `apps/difit-wrapper/src/config.rs` becomes `src/config/`
with three files: `location.rs` resolves
`${XDG_CONFIG_HOME:-$HOME/.config}/difit-wrapper/<repo-key>/dif.config.json`
with the M1 repository key, `mod.rs` loads from a path and writes through the
existing `protocol::fs_secure` owner-only, atomic helpers, and `cli.rs` holds
`dif config` with a new path line above the table. The launch reads the config
keyed by the same `ReviewPaths.repo_key` as the review directory. The legacy
notice module is deleted. Repository-level changes are file deletions and
small text edits with command-based proof.

**Tech Stack:** Rust 2024 (`anyhow`, `serde_json`, `rustix`, `tempfile` for
tests), clippy pedantic and nursery as errors, POSIX `sh`, Vitest, Python
review-skills suite, `oxfmt`, Git.

**Spec:** `docs/superpowers/specs/2026-12-07-legacy-diff-review-retirement-m6-design.md`
(decisions D1A to D5A).

**Base revision:** `cf5447e1f820e4994422474a5c03fc10b0336a74` on `develop`.
Branch `jpsyx/legacy-diff-review-retirement-m6`, worktree
`legacy-diff-review-retirement-m6`. Every path below is relative to the
repository root unless a step says `cd apps/difit-wrapper`.

---

## Ground rules for every task

- Red/green TDD: write the failing test, run it and see it fail, then write
  the smallest code that passes. Deletions, ignore relabels, and doc edits
  have no red test. Their proof is the command each step names.
- Run Rust tests from `apps/difit-wrapper` as `RUST_TEST_THREADS=1 cargo test`
  (with or without a filter). Never run two builds or test runs at once in
  this worktree.
- No em dashes (U+2014) anywhere: code, comments, docs, commit messages. Use
  a period, a colon, or a spaced hyphen.
- Code comments describe the code as it is. Never mention milestones, plan
  task numbers, or this plan.
- Every function stays at or under 45 lines and every Rust file under 400
  lines. Every `pub` item gets a `///` doc comment. No new dependency, no
  `unsafe`.
- Files under `apps/difit-wrapper/` must never contain the text
  `agent-skills/` or a bare `bin/dif` path. `tests/decoupling_guard.rs`
  rejects both.
- Outside the 12 files listed in Task 6 step 8 and the `docs/superpowers/`
  and `docs/code-walkthroughs/` records, never write the hyphenated legacy
  skill name in a new or edited file. Write "diff review" or "the legacy
  review skill" instead.
- Do not touch: `agent-skills/public-skills/review-protocol/**`, the
  `review-prep`, `review-critique`, and `review-respond` skill folders,
  `agent-skills/tests/**`, `agent-skills/public-skills/README.md`,
  `apps/difit-wrapper/tests/decoupling_guard.rs`,
  `apps/difit-wrapper/tests/fixtures/**`, `apps/difit-wrapper/run.sh`,
  `apps/difit-wrapper/dif`, `package.json`, root `AGENTS.md` and `CLAUDE.md`,
  CI workflows, historical specs, plans, and walkthroughs, any `.difit/`
  directory, any other worktree, or `ava-review.nvim`.
- No `supabase` or `pnpm db:*` command. No push, merge, pull request,
  release, or other external Git action. Local commits on this branch are
  authorized. Commit as the configured identity (`git config user.email`
  prints `pablo@avandarlabs.com`). Commit messages follow Conventional
  Commits and end with the attribution trailer your session's instructions
  require.

## Spec reconciliation

The direct M6b task and decisions D1A to D5A take precedence over the spec
where they differ. These are the resolved differences, so no implementer has
to re-derive them.

| ID | Spec says | This plan does | Why |
| --- | --- | --- | --- |
| R1 | `pnpm format` | `./scripts/format-changed-files/format-changed-files.sh`, run only after the M6b commits exist | The task names the changed-files formatter. It formats files changed between the `origin/develop` merge-base and `HEAD`, so it ignores uncommitted work. |
| R2 | `cargo test` | `RUST_TEST_THREADS=1 cargo test`, plus `cargo test --test web_shell_live -- --ignored` | Task requirement |
| R3 | `pnpm exec vitest run ...` | `pnpm vitest run ...` | Task requirement. At the base it runs 30 tests in the `node-shared` project. |
| R4 | Walkthrough at `docs/code-walkthroughs/<date>_m6b-legacy-diff-review-retirement.md` | Exactly `docs/code-walkthroughs/2026-12-07_m6-legacy-cleanup.md` | Task requirement |
| R5 | "Make local commits only when authorized" | One commit for the spec and plan, one per task, one per review fix round, one for the walkthrough, ending with a clean working tree | The task requires a clean branch commit. This matches the M4 history. |
| R6 | Five tasks, config relocation as one | Config relocation splits into Task 1 (location) and Task 2 (storage, command, launch). The legacy notice is Task 3, the skill Task 4, references Task 5, the sweep Task 6. Reviews and the walkthrough live under "Final review and finishing". | Keeps each unit near one to two hours with one behavior focus. Order and responsibilities are unchanged. |
| R7 | The M6 roadmap row records M6b's integrated revision | Task 5 adds the M6b spec and plan links and the migration notes. Finishing adds the walkthrough link and evidence. Status and Integrated Revision stay for the coordinator. | No integrated revision exists before integration. The coordinator records it afterwards, as `cf5447e1f` did for M4. |
| R8 | Docs table omits `src/cli.rs` help strings and `docs/README.md` | Task 2 changes "Repo-local" to per-repository wording in both | `cli-command-conventions` requires help to change with behavior, and the app's docs contract requires docs to agree with code. |
| R9 | Config root normalized "the same way as the state root" | `normalize_path_spelling` in `src/protocol/addressing.rs` becomes `pub(crate)` and is reused | One normalization rule, no duplicate |
| R10 | "Independent `review-prep` run" | A fresh agent runs `review-prep` Prepare mode, which writes the walkthrough and its PDF because none exists | Super Wrapper's finishing rule asks for the full preparation, never walkthrough-only, and the task asks for the walkthrough and PDF under XDG state. |
| R11 | Manual launch with `claude --model opus` in the LLM pane | `config set` and `config` use `claude --model opus`. The launch check sets the stand-in `echo dif-acceptance-llm` and isolates `XDG_STATE_HOME`. | Proves the configured command reaches the LLM pane without starting a real agent session or touching real review state. |
| R12 | Test that inherited `GIT_*` overrides do not change the config file | The test runs the built `dif config list` in a subprocess with the overrides set | The crate forbids `unsafe`, so tests cannot set process environment variables. |
| R13 | List wording "follows `cli-command-conventions`" | First line `config file: <absolute path>`, muted label and value-colored path, plain under redirect or `NO_COLOR` | The spec freezes list behavior apart from the path line, so the full searchable listing view is out of scope. |

## File map

| Path | Change | Task |
| --- | --- | --- |
| `apps/difit-wrapper/src/config.rs` | Moved to `src/config/mod.rs` | 1 |
| `apps/difit-wrapper/src/config/location.rs` | New: `ConfigEnv`, `resolve_config_root`, `ConfigLocation` | 1 |
| `apps/difit-wrapper/src/protocol/addressing.rs` | `normalize_path_spelling` becomes `pub(crate)` with a doc comment | 1 |
| `apps/difit-wrapper/tests/config_location.rs` | New integration tests | 1, 2 |
| `apps/difit-wrapper/src/config/mod.rs` | Path-based load, location-based secure `set` | 2 |
| `apps/difit-wrapper/src/config/cli.rs` | New: `dif config` command, list with path line, `Theme`, `/dev/tty` prompt | 2 |
| `apps/difit-wrapper/src/tui/startup/mod.rs` | Launch reads config keyed by `paths.repo_key` | 2 |
| `apps/difit-wrapper/src/cli.rs` | Two help strings | 2 |
| `apps/difit-wrapper/tests/launch_files.rs` | Replace the `.difit` writer test | 2 |
| `apps/difit-wrapper/AGENTS.md` | Review boundary and docs contract row | 2, 3 |
| `apps/difit-wrapper/docs/config.md`, `integrations.md`, `testing.md`, `README.md` | Config location and migration | 2 |
| `apps/difit-wrapper/docs/architecture.md` | `config/` module map | 1, 2 |
| `apps/difit-wrapper/docs/data-model.md` | `.difit/` sentences | 2, 3 |
| `apps/difit-wrapper/src/viewer_state/legacy.rs` | Deleted | 3 |
| `apps/difit-wrapper/src/viewer_state/mod.rs` | Drop `pub mod legacy;` | 3 |
| `apps/difit-wrapper/src/tui/app/llm.rs` | Drop the legacy notice | 3 |
| `apps/difit-wrapper/src/viewer_state/runtime.rs` | Module comment | 3 |
| `agent-skills/public-skills/skills/diff-review/` (52 files), `.agents/skills/diff-review`, `.claude/skills/diff-review` | Deleted | 4 |
| `.gitignore`, `.dockerignore` | Relabel the `.difit` entries | 5 |
| `.oxfmtignore`, `scripts/format-changed-files/ignore-patterns.txt` | Exclude the app's fixture copies | 5 |
| `scripts/ci/should-skip-ci/__tests__/ShouldSkipCi.test.ts` | Five synthetic paths renamed | 5 |
| `docs/review-protocol-roadmap-status.md` | M6 row and migration notes | 5, finishing |
| `docs/code-walkthroughs/2026-12-07_m6-legacy-cleanup.md` | New, copied from XDG state | finishing |

## Execution setup (controller, before Task 1)

- [ ] **Setup 1: Confirm the starting point.**

```sh
git rev-parse HEAD
git status --short
git config user.email
```

Expected: `cf5447e1f820e4994422474a5c03fc10b0336a74`; status shows only
`?? docs/superpowers/specs/2026-12-07-legacy-diff-review-retirement-m6-design.md`
and `?? docs/superpowers/plans/2026-12-07-legacy-diff-review-retirement-m6.md`;
email `pablo@avandarlabs.com`. Stop and report to the coordinator on any
other result.

- [ ] **Setup 2: Commit the approved spec and plan.**

```sh
git add docs/superpowers/specs/2026-12-07-legacy-diff-review-retirement-m6-design.md docs/superpowers/plans/2026-12-07-legacy-diff-review-retirement-m6.md
git commit -m "docs(review-protocol): add the M6b design spec and implementation plan"
```

- [ ] **Setup 3: Relay checks, if Super Wrapper chooses relay or native
  subagent execution.** Write this JSON to the run's checks file:

```json
{
  "focused_tests": ["sh", "-c", "cd apps/difit-wrapper && RUST_TEST_THREADS=1 cargo test config"],
  "full_tests": ["sh", "-c", "cd apps/difit-wrapper && RUST_TEST_THREADS=1 cargo test && cd ../.. && pnpm test:review-skills && pnpm vitest run scripts/ci/should-skip-ci/__tests__/ShouldSkipCi.test.ts"],
  "strict_lint": ["sh", "-c", "cd apps/difit-wrapper && cargo fmt --check && cargo clippy --all-targets -- -D warnings"]
}
```

The focused command passes on the untouched base because existing tests
match `config`.

---

### Task 1: Config location

help-me-pick: implement L2 (hours=1 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Resolve the per-repository config file path. Nothing reads or writes it yet.

**Files:**
- Move: `apps/difit-wrapper/src/config.rs` to `apps/difit-wrapper/src/config/mod.rs`
- Create: `apps/difit-wrapper/src/config/location.rs`
- Modify: `apps/difit-wrapper/src/protocol/addressing.rs:90`
- Create: `apps/difit-wrapper/tests/config_location.rs`
- Modify: `apps/difit-wrapper/docs/architecture.md:29`

**Interfaces this task defines (used by Tasks 2 and 3):**

```rust
pub const CONFIG_NAMESPACE: &str = "difit-wrapper";
pub const CONFIG_FILE_NAME: &str = "dif.config.json";
pub struct ConfigEnv { pub xdg_config_home: Option<String>, pub home: PathBuf }
impl ConfigEnv { pub fn from_process() -> Self }
pub fn resolve_config_root(env: &ConfigEnv) -> PathBuf
pub struct ConfigLocation { pub root: PathBuf, pub file: PathBuf }
impl ConfigLocation {
    pub fn for_repo_key(env: &ConfigEnv, repo_key: &str) -> Self
    pub fn for_repo(repo_root: &Path, env: &ConfigEnv) -> anyhow::Result<Self>
    pub fn dir(&self) -> &Path
}
// Re-exported as dif::config::{ConfigEnv, ConfigLocation}.
```

- [ ] **Step 1: Move the module file.**

```sh
mkdir -p apps/difit-wrapper/src/config
git mv apps/difit-wrapper/src/config.rs apps/difit-wrapper/src/config/mod.rs
```

Then add these lines to `apps/difit-wrapper/src/config/mod.rs` directly
after the `use crate::git;` line:

```rust

pub mod location;

pub use location::{ConfigEnv, ConfigLocation};
```

- [ ] **Step 2: Write the failing unit tests.** Create
  `apps/difit-wrapper/src/config/location.rs` with only the module doc and
  the tests:

```rust
//! Where `dif` keeps its configuration: one `dif.config.json` per repository
//! under the XDG config directory, keyed by the same repository key as the
//! review state.

#[cfg(test)]
mod tests {
    use super::*;

    fn config_env(xdg_config_home: Option<&str>) -> ConfigEnv {
        ConfigEnv {
            xdg_config_home: xdg_config_home.map(str::to_owned),
            home: PathBuf::from("/h"),
        }
    }

    #[test]
    fn an_absolute_xdg_config_home_names_the_root() {
        assert_eq!(
            resolve_config_root(&config_env(Some("/x"))),
            PathBuf::from("/x/difit-wrapper")
        );
    }

    #[test]
    fn a_relative_empty_or_unset_xdg_config_home_falls_back_to_home() {
        for xdg_config_home in [Some("rel"), Some(""), None] {
            assert_eq!(
                resolve_config_root(&config_env(xdg_config_home)),
                PathBuf::from("/h/.config/difit-wrapper"),
                "{xdg_config_home:?}"
            );
        }
    }

    #[test]
    fn the_config_root_normalizes_spelling_without_resolving_parents() {
        let root = resolve_config_root(&config_env(Some("/tmp/cfg//./a/../b")));
        assert_eq!(root.as_os_str(), "/tmp/cfg/a/../b/difit-wrapper");
    }

    #[test]
    fn the_config_file_sits_under_the_repo_key() {
        let location = ConfigLocation::for_repo_key(&config_env(Some("/x")), "avandarlabs/avandar");
        assert_eq!(location.root, PathBuf::from("/x/difit-wrapper"));
        assert_eq!(
            location.file,
            PathBuf::from("/x/difit-wrapper/avandarlabs/avandar/dif.config.json")
        );
        assert_eq!(
            location.dir(),
            Path::new("/x/difit-wrapper/avandarlabs/avandar")
        );
    }
}
```

- [ ] **Step 3: Write the failing git-backed integration tests.** Create
  `apps/difit-wrapper/tests/config_location.rs`:

```rust
//! The per-repository config file: its key matches the review state's
//! repository key, and linked worktrees share it. Skips when git is absent.

mod support;

use std::path::Path;

use dif::config::{ConfigEnv, ConfigLocation};
use dif::protocol::git_inputs::{StateEnv, git_command, resolve_review_paths_from_git};

fn git(dir: &Path, args: &[&str]) {
    let output = git_command(dir).args(args).output().expect("run git");
    assert!(output.status.success(), "git {args:?}: {output:?}");
}

fn init_repo(dir: &Path) {
    std::fs::create_dir_all(dir).unwrap();
    git(dir, &["init", "-q", "-b", "work"]);
    git(
        dir,
        &[
            "-c",
            "user.email=t@t",
            "-c",
            "user.name=t",
            "commit",
            "-q",
            "--allow-empty",
            "-m",
            "init",
        ],
    );
}

fn config_env(tmp: &Path) -> ConfigEnv {
    ConfigEnv {
        xdg_config_home: Some(tmp.join("config").display().to_string()),
        home: tmp.join("home"),
    }
}

#[test]
fn an_origin_repository_uses_the_review_repo_key() {
    if !support::have("git", "--version") {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    let repo = tmp.path().join("repo");
    init_repo(&repo);
    git(
        &repo,
        &["remote", "add", "origin", "git@github.com:AvandarLabs/Avandar.git"],
    );
    let location = ConfigLocation::for_repo(&repo, &config_env(tmp.path())).unwrap();
    let state = StateEnv {
        xdg_state_home: Some(tmp.path().join("state").display().to_string()),
        home: tmp.path().join("home"),
    };
    let review = resolve_review_paths_from_git(&repo, "develop", &state).unwrap();
    assert_eq!(review.repo_key, "avandarlabs/avandar");
    assert_eq!(location.root, tmp.path().join("config/difit-wrapper"));
    assert_eq!(
        location.file,
        location.root.join(&review.repo_key).join("dif.config.json")
    );
}

#[test]
fn linked_worktrees_without_origin_share_one_config_file() {
    if !support::have("git", "--version") {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    let main = tmp.path().join("main");
    init_repo(&main);
    let linked = tmp.path().join("linked");
    git(
        &main,
        &["worktree", "add", "-q", linked.to_str().unwrap(), "-b", "other"],
    );
    let env = config_env(tmp.path());
    let from_main = ConfigLocation::for_repo(&main, &env).unwrap();
    let from_linked = ConfigLocation::for_repo(&linked, &env).unwrap();
    assert_eq!(from_main, from_linked);
    let key = from_main.dir().strip_prefix(&from_main.root).unwrap();
    assert!(
        key.to_string_lossy().starts_with("_local/main-"),
        "{}",
        key.display()
    );
}
```

- [ ] **Step 4: Run the tests and see them fail.**

```sh
cd apps/difit-wrapper && RUST_TEST_THREADS=1 cargo test config
```

Expected: compilation fails with unresolved names such as `ConfigEnv`,
`ConfigLocation`, and `resolve_config_root` (errors `E0412`, `E0425`, or
`E0433`).

- [ ] **Step 5: Expose the path normalizer.** In
  `apps/difit-wrapper/src/protocol/addressing.rs`, replace
  `fn normalize_path_spelling(path: &Path) -> PathBuf {` with:

```rust
/// Drop `.` components and repeated separators without resolving `..`,
/// keeping a leading `//`. Shared by every XDG root `dif` derives.
pub(crate) fn normalize_path_spelling(path: &Path) -> PathBuf {
```

- [ ] **Step 6: Implement the location.** Insert this between the module doc
  and the `#[cfg(test)]` line of `apps/difit-wrapper/src/config/location.rs`:

```rust

use std::path::{Path, PathBuf};

use anyhow::Result;

use crate::protocol::addressing::{build_repo_key, normalize_path_spelling};
use crate::protocol::git_inputs::{read_origin_url, resolve_common_git_dir};

/// The directory under the XDG config root that holds every repository's config.
pub const CONFIG_NAMESPACE: &str = "difit-wrapper";
/// The config file name inside a repository's config directory.
pub const CONFIG_FILE_NAME: &str = "dif.config.json";

/// The environment values the config location reads.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ConfigEnv {
    /// `XDG_CONFIG_HOME`, when set.
    pub xdg_config_home: Option<String>,
    /// `HOME`, falling back to the platform home directory.
    pub home: PathBuf,
}

impl ConfigEnv {
    /// Read [`ConfigEnv`] from this process.
    #[must_use]
    pub fn from_process() -> Self {
        Self {
            xdg_config_home: std::env::var("XDG_CONFIG_HOME").ok(),
            home: std::env::var_os("HOME")
                .map(PathBuf::from)
                .or_else(std::env::home_dir)
                .unwrap_or_default(),
        }
    }
}

/// `<XDG_CONFIG_HOME>/difit-wrapper` when the variable is set, non-empty, and
/// absolute, else `<home>/.config/difit-wrapper`.
#[must_use]
pub fn resolve_config_root(env: &ConfigEnv) -> PathBuf {
    let root = match env.xdg_config_home.as_deref() {
        Some(value) if !value.is_empty() && Path::new(value).is_absolute() => {
            Path::new(value).join(CONFIG_NAMESPACE)
        }
        _ => env.home.join(".config").join(CONFIG_NAMESPACE),
    };
    normalize_path_spelling(&root)
}

/// One repository's config file and the root its directories are created under.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ConfigLocation {
    /// `<XDG_CONFIG_HOME>/difit-wrapper` or its home fallback.
    pub root: PathBuf,
    /// `<root>/<repo-key>/dif.config.json`.
    pub file: PathBuf,
}

impl ConfigLocation {
    /// The location for an already-computed repository key.
    #[must_use]
    pub fn for_repo_key(env: &ConfigEnv, repo_key: &str) -> Self {
        let root = resolve_config_root(env);
        let file = root.join(repo_key).join(CONFIG_FILE_NAME);
        Self { root, file }
    }

    /// The location for the repository at `repo_root`, keyed from `origin` and
    /// the canonical common Git directory exactly like its review state. Fails
    /// when the common Git directory cannot be resolved.
    pub fn for_repo(repo_root: &Path, env: &ConfigEnv) -> Result<Self> {
        let common_git_dir = resolve_common_git_dir(repo_root)?;
        let origin_url = read_origin_url(repo_root);
        let repo_key = build_repo_key(origin_url.as_deref(), &common_git_dir);
        Ok(Self::for_repo_key(env, &repo_key))
    }

    /// The directory that holds the config file.
    #[must_use]
    pub fn dir(&self) -> &Path {
        self.file.parent().unwrap_or(&self.root)
    }
}
```

- [ ] **Step 7: Run the tests and see them pass.**

```sh
cd apps/difit-wrapper && RUST_TEST_THREADS=1 cargo test config && RUST_TEST_THREADS=1 cargo test --test config_location
```

Expected: the four `config::location::tests::*` tests and both
`config_location` tests pass. Every `test result:` line reports `0 failed`.

- [ ] **Step 8: Update the module map.** In
  `apps/difit-wrapper/docs/architecture.md`, replace line 29:

```text
├── config.rs          repo-local .difit/dif.config.json + `dif config`
```

with:

```text
├── config/
│   ├── mod.rs         repo-local .difit/dif.config.json + `dif config`
│   └── location.rs    ConfigEnv, the XDG config root, and a repository's config file
```

- [ ] **Step 9: Full Rust checks.**

```sh
cd apps/difit-wrapper && cargo fmt --check && cargo clippy --all-targets -- -D warnings && RUST_TEST_THREADS=1 cargo test
```

Expected: `cargo fmt --check` prints nothing, clippy reports no warnings, and
every `test result:` line reports `0 failed`. If `cargo fmt --check` fails,
run `cargo fmt` and re-run.

- [ ] **Step 10: Commit.**

```sh
git add apps/difit-wrapper/src/config apps/difit-wrapper/src/protocol/addressing.rs apps/difit-wrapper/tests/config_location.rs apps/difit-wrapper/docs/architecture.md
git commit -m "feat(difit-wrapper): resolve a per-repository XDG config location"
```

---

### Task 2: Config storage, command, and launch

help-me-pick: implement L2 (hours=2.5 cause=known material=familiar stakes=none verified=yes)

High-risk: yes

Move every read and write of `dif.config.json` to the XDG location, write it
owner-only and atomically, show its path in `dif config list`, and key the
launch's config by the review's repository key. High risk because it
persists user configuration and sets file modes.

**Files:**
- Modify: `apps/difit-wrapper/src/config/mod.rs` (whole file)
- Create: `apps/difit-wrapper/src/config/cli.rs`
- Modify: `apps/difit-wrapper/src/tui/startup/mod.rs:12`, `:96-119`, tests module
- Modify: `apps/difit-wrapper/src/cli.rs:26`, `:34`
- Replace: `apps/difit-wrapper/tests/config_location.rs` (whole file)
- Modify: `apps/difit-wrapper/tests/launch_files.rs:1-2`, `:16`, `:95-105`
- Docs: `apps/difit-wrapper/docs/config.md`, `docs/integrations.md`,
  `docs/architecture.md`, `docs/testing.md`, `docs/data-model.md`,
  `docs/README.md`, `apps/difit-wrapper/AGENTS.md`

**Interfaces after this task:**

```rust
// dif::config
pub struct DifConfig { pub claude_cmd: String, pub codex_cmd: String }
impl DifConfig { pub fn load(path: &Path) -> Self }        // path is the config file
pub fn set(location: &ConfigLocation, name: &str, value: &str) -> anyhow::Result<()>
pub fn resolve_one(path: &Path, name: &str) -> Option<String>
pub fn run_command(args: &ConfigArgs) -> anyhow::Result<()> // re-exported from config::cli
// crate-private in tui::startup
fn launch_config(paths: &ReviewPaths, env: &ConfigEnv) -> DifConfig
```

- [ ] **Step 1: Write the failing integration tests.** Replace
  `apps/difit-wrapper/tests/config_location.rs` with:

```rust
//! The per-repository config file: its key matches the review state's
//! repository key, linked worktrees share it, inherited Git overrides cannot
//! move it, a legacy repository file is never read or written, and `set`
//! writes owner-only directories and one atomic file. Git-backed tests skip
//! when git is absent.

mod support;

use std::os::unix::fs::PermissionsExt;
use std::path::Path;
use std::process::Command;

use dif::config::{self, ConfigEnv, ConfigLocation, DifConfig};
use dif::protocol::git_inputs::{StateEnv, git_command, resolve_review_paths_from_git};

fn git(dir: &Path, args: &[&str]) {
    let output = git_command(dir).args(args).output().expect("run git");
    assert!(output.status.success(), "git {args:?}: {output:?}");
}

fn init_repo(dir: &Path) {
    std::fs::create_dir_all(dir).unwrap();
    git(dir, &["init", "-q", "-b", "work"]);
    git(
        dir,
        &[
            "-c",
            "user.email=t@t",
            "-c",
            "user.name=t",
            "commit",
            "-q",
            "--allow-empty",
            "-m",
            "init",
        ],
    );
}

fn config_env(tmp: &Path) -> ConfigEnv {
    ConfigEnv {
        xdg_config_home: Some(tmp.join("config").display().to_string()),
        home: tmp.join("home"),
    }
}

fn mode(path: &Path) -> u32 {
    std::fs::metadata(path).unwrap().permissions().mode() & 0o777
}

fn names(dir: &Path) -> Vec<String> {
    let mut names: Vec<String> = std::fs::read_dir(dir)
        .unwrap()
        .flatten()
        .map(|entry| entry.file_name().to_string_lossy().into_owned())
        .collect();
    names.sort();
    names
}

#[test]
fn an_origin_repository_uses_the_review_repo_key() {
    if !support::have("git", "--version") {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    let repo = tmp.path().join("repo");
    init_repo(&repo);
    git(
        &repo,
        &["remote", "add", "origin", "git@github.com:AvandarLabs/Avandar.git"],
    );
    let location = ConfigLocation::for_repo(&repo, &config_env(tmp.path())).unwrap();
    let state = StateEnv {
        xdg_state_home: Some(tmp.path().join("state").display().to_string()),
        home: tmp.path().join("home"),
    };
    let review = resolve_review_paths_from_git(&repo, "develop", &state).unwrap();
    assert_eq!(review.repo_key, "avandarlabs/avandar");
    assert_eq!(location.root, tmp.path().join("config/difit-wrapper"));
    assert_eq!(
        location.file,
        location.root.join(&review.repo_key).join("dif.config.json")
    );
}

#[test]
fn linked_worktrees_without_origin_share_one_config_file() {
    if !support::have("git", "--version") {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    let main = tmp.path().join("main");
    init_repo(&main);
    let linked = tmp.path().join("linked");
    git(
        &main,
        &["worktree", "add", "-q", linked.to_str().unwrap(), "-b", "other"],
    );
    let env = config_env(tmp.path());
    let from_main = ConfigLocation::for_repo(&main, &env).unwrap();
    let from_linked = ConfigLocation::for_repo(&linked, &env).unwrap();
    assert_eq!(from_main, from_linked);
    let key = from_main.dir().strip_prefix(&from_main.root).unwrap();
    assert!(
        key.to_string_lossy().starts_with("_local/main-"),
        "{}",
        key.display()
    );
}

#[test]
fn inherited_git_overrides_do_not_move_the_config_file() {
    if !support::have("git", "--version") {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    let repo = tmp.path().join("repo");
    init_repo(&repo);
    git(&repo, &["remote", "add", "origin", "git@github.com:Owner/Repo.git"]);
    let other = tmp.path().join("other");
    init_repo(&other);
    git(
        &other,
        &["remote", "add", "origin", "git@github.com:other/elsewhere.git"],
    );
    let output = Command::new(env!("CARGO_BIN_EXE_dif"))
        .args(["config", "list"])
        .current_dir(&repo)
        .env("XDG_CONFIG_HOME", tmp.path().join("config"))
        .env("HOME", tmp.path().join("home"))
        .env("NO_COLOR", "1")
        .env("GIT_DIR", other.join(".git"))
        .env("GIT_WORK_TREE", &other)
        .env("GIT_COMMON_DIR", other.join(".git"))
        .output()
        .unwrap();
    assert!(output.status.success(), "{output:?}");
    let stdout = String::from_utf8(output.stdout).unwrap();
    let expected = tmp
        .path()
        .join("config/difit-wrapper/owner/repo/dif.config.json");
    let path_line = format!("config file: {}", expected.display());
    assert_eq!(stdout.lines().next(), Some(path_line.as_str()), "{stdout}");
    assert!(
        stdout.contains("claude_cmd") && stdout.contains("codex_cmd"),
        "{stdout}"
    );
    assert!(!expected.exists(), "list never creates the file");
}

#[test]
fn a_legacy_repository_config_is_never_read_or_written() {
    if !support::have("git", "--version") {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    let repo = tmp.path().join("repo");
    init_repo(&repo);
    let legacy = repo.join(".difit").join("dif.config.json");
    std::fs::create_dir_all(legacy.parent().unwrap()).unwrap();
    let legacy_bytes = b"{\n  \"claude_cmd\": \"legacy-sentinel\"\n}\n";
    std::fs::write(&legacy, legacy_bytes).unwrap();
    let location = ConfigLocation::for_repo(&repo, &config_env(tmp.path())).unwrap();
    assert_eq!(DifConfig::load(&location.file).claude_cmd, "claude");
    config::set(&location, "codex_cmd", "codex --search").unwrap();
    assert_eq!(std::fs::read(&legacy).unwrap(), legacy_bytes);
    assert_eq!(names(&repo.join(".difit")), ["dif.config.json"]);
    let loaded = DifConfig::load(&location.file);
    assert_eq!(loaded.claude_cmd, "claude");
    assert_eq!(loaded.codex_cmd, "codex --search");
}

#[test]
fn set_writes_owner_only_directories_and_one_atomic_file() {
    let tmp = tempfile::tempdir().unwrap();
    let location = ConfigLocation::for_repo_key(&config_env(tmp.path()), "owner/repo");
    config::set(&location, "claude_cmd", "  claude --model opus  ").unwrap();
    for dir in [
        location.root.clone(),
        location.root.join("owner"),
        location.root.join("owner/repo"),
    ] {
        assert_eq!(mode(&dir), 0o700, "{}", dir.display());
    }
    assert_eq!(mode(&location.file), 0o600);
    assert_eq!(names(location.dir()), ["dif.config.json"]);
    assert_eq!(
        std::fs::read_to_string(&location.file).unwrap(),
        "{\n  \"claude_cmd\": \"claude --model opus\"\n}\n"
    );
}

#[test]
fn set_keeps_unknown_keys_and_rejects_unknown_names() {
    let tmp = tempfile::tempdir().unwrap();
    let location = ConfigLocation::for_repo_key(&config_env(tmp.path()), "owner/repo");
    std::fs::create_dir_all(location.dir()).unwrap();
    std::fs::write(&location.file, "{\"theme\": \"dark\"}\n").unwrap();
    config::set(&location, "codex-cmd", "codex").unwrap();
    let json: serde_json::Value =
        serde_json::from_str(&std::fs::read_to_string(&location.file).unwrap()).unwrap();
    assert_eq!(json["theme"], "dark");
    assert_eq!(json["codex_cmd"], "codex");
    assert_eq!(mode(location.dir()), 0o700);
    let error = config::set(&location, "editor", "vim").unwrap_err();
    assert!(
        error.to_string().contains("unknown config variable `editor`"),
        "{error}"
    );
}

#[test]
fn set_names_the_directory_it_could_not_create() {
    let tmp = tempfile::tempdir().unwrap();
    std::fs::write(tmp.path().join("config"), "not a directory").unwrap();
    let location = ConfigLocation::for_repo_key(&config_env(tmp.path()), "owner/repo");
    let error = config::set(&location, "claude_cmd", "claude").unwrap_err();
    let message = format!("{error:#}");
    assert!(
        message.contains(&location.dir().display().to_string()),
        "{message}"
    );
    assert!(!location.file.exists());
}
```

- [ ] **Step 2: Replace the `.difit` writer test.** In
  `apps/difit-wrapper/tests/launch_files.rs`, replace lines 1-2 with:

```rust
//! What a launch writes: canonical files and owner-only private files under
//! the review state root, nothing under the repository's `.difit/`, and the
//! config file only under the XDG config directory.
```

Add `use dif::config::{ConfigEnv, ConfigLocation};` after the
`use dif::bridge::{difit_api::SaveAcknowledgment, difit_shape::DifitSnapshot};`
line, and replace the whole `the_config_command_is_the_only_dot_difit_writer`
test with:

```rust
#[test]
fn the_config_command_writes_only_its_xdg_file() {
    if !support::have("git", "--version") {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    let repo = tmp.path().join("repo");
    init_repo(&repo);
    let env = ConfigEnv {
        xdg_config_home: Some(tmp.path().join("config").display().to_string()),
        home: tmp.path().join("home"),
    };
    let location = ConfigLocation::for_repo(&repo, &env).unwrap();
    dif::config::set(&location, "claude_cmd", "claude --model opus").unwrap();
    assert!(
        !repo.join(".difit").exists(),
        "nothing is written under .difit/"
    );
    assert!(
        !tmp.path().join("home").exists(),
        "the home fallback is unused"
    );
    let entries: Vec<_> = std::fs::read_dir(location.dir())
        .unwrap()
        .flatten()
        .map(|entry| entry.file_name().to_string_lossy().into_owned())
        .collect();
    assert_eq!(entries, ["dif.config.json"]);
    assert_eq!(mode(&location.file), 0o600);
}
```

- [ ] **Step 3: Replace the config unit tests.** In
  `apps/difit-wrapper/src/config/mod.rs`, replace the whole
  `#[cfg(test)] mod tests { ... }` block (the three tests
  `config_path_lives_under_difit`, `missing_config_uses_default_commands`,
  and `set_persists_known_command`) with:

```rust
#[cfg(test)]
mod tests {
    use super::*;

    fn location_in(dir: &Path) -> ConfigLocation {
        let env = ConfigEnv {
            xdg_config_home: Some(dir.display().to_string()),
            home: dir.join("home"),
        };
        ConfigLocation::for_repo_key(&env, "owner/repo")
    }

    #[test]
    fn missing_unparsable_and_partial_files_load_defaults() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("dif.config.json");
        assert_eq!(DifConfig::load(&path), DifConfig::default());
        std::fs::write(&path, "not json").unwrap();
        assert_eq!(DifConfig::load(&path), DifConfig::default());
        std::fs::write(&path, "{\"codex_cmd\": \"codex --search\"}").unwrap();
        let partial = DifConfig::load(&path);
        assert_eq!(partial.claude_cmd, "claude");
        assert_eq!(partial.codex_cmd, "codex --search");
    }

    #[test]
    fn set_replaces_an_unparsable_file_and_round_trips() {
        let tmp = tempfile::tempdir().unwrap();
        let location = location_in(tmp.path());
        std::fs::create_dir_all(location.dir()).unwrap();
        std::fs::write(&location.file, "not json").unwrap();
        set(&location, "claude_cmd", "claude --model opus").unwrap();
        assert_eq!(
            resolve_one(&location.file, "claude-cmd").as_deref(),
            Some("claude --model opus")
        );
        assert_eq!(resolve_one(&location.file, "codex_cmd").as_deref(), Some("codex"));
        assert_eq!(resolve_one(&location.file, "editor"), None);
    }
}
```

- [ ] **Step 4: Write the failing launch test.** Append inside the existing
  `mod tests` of `apps/difit-wrapper/src/tui/startup/mod.rs` (after
  `a_review_is_ready_with_a_valid_v1_guide_and_its_markdown`):

```rust
    #[test]
    fn the_launch_config_is_keyed_by_the_review_repository() {
        let tmp = tempfile::tempdir().unwrap();
        let state = tmp.path().join("state").display().to_string();
        let paths = crate::protocol::addressing::create_review_paths_from_inputs(
            &crate::protocol::addressing::AddressInputs {
                xdg_state_home: Some(&state),
                home: tmp.path(),
                origin_url: Some("git@github.com:Owner/Repo.git"),
                common_git_dir: tmp.path(),
                branch: "b",
                comparison: "develop",
            },
        )
        .unwrap();
        let env = ConfigEnv {
            xdg_config_home: Some(tmp.path().join("config").display().to_string()),
            home: tmp.path().join("home"),
        };
        assert_eq!(launch_config(&paths, &env), DifConfig::default());
        let file = tmp.path().join("config/difit-wrapper/owner/repo/dif.config.json");
        fs::create_dir_all(file.parent().unwrap()).unwrap();
        fs::write(&file, "{\"claude_cmd\": \"claude --model opus\"}\n").unwrap();
        assert_eq!(launch_config(&paths, &env).claude_cmd, "claude --model opus");
    }
```

- [ ] **Step 5: Run the tests and see them fail.**

```sh
cd apps/difit-wrapper && RUST_TEST_THREADS=1 cargo test config
```

Expected: compilation fails. `config::set` still takes `&Path` (mismatched
types for `&location`), and `launch_config` is not found (`E0425`).

- [ ] **Step 6: Rewrite the storage module.** Replace everything in
  `apps/difit-wrapper/src/config/mod.rs` above the `#[cfg(test)]` line with:

```rust
//! Per-repository configuration for `dif`: the LLM pane's base commands, kept
//! outside the repository in `<config-root>/<repo-key>/dif.config.json`.

use std::path::Path;

use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use crate::protocol::fs_secure;

mod cli;
pub mod location;

pub use cli::run_command;
pub use location::{ConfigEnv, ConfigLocation};

const CLAUDE_CMD: &str = "claude_cmd";
const CODEX_CMD: &str = "codex_cmd";

/// Config values read from a repository's `dif.config.json`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct DifConfig {
    /// Shell command used to launch Claude. Session flags are appended.
    #[serde(default = "default_claude_cmd")]
    pub claude_cmd: String,
    /// Shell command used to launch Codex. Codex-specific args are appended.
    #[serde(default = "default_codex_cmd")]
    pub codex_cmd: String,
}

impl Default for DifConfig {
    fn default() -> Self {
        Self {
            claude_cmd: default_claude_cmd(),
            codex_cmd: default_codex_cmd(),
        }
    }
}

impl DifConfig {
    /// Load the config file at `path`. A missing, unreadable, or unparsable
    /// file, and any missing field, falls back to the defaults.
    #[must_use]
    pub fn load(path: &Path) -> Self {
        std::fs::read_to_string(path)
            .ok()
            .and_then(|s| serde_json::from_str::<Self>(&s).ok())
            .unwrap_or_default()
    }
}

/// Persist one known config variable in `location`'s file. Creates
/// owner-only directories under the config root and replaces the file
/// atomically, keeping any other keys already in it.
pub fn set(location: &ConfigLocation, name: &str, value: &str) -> Result<()> {
    let name = normalize_name(name);
    if !is_known(&name) {
        bail!("unknown config variable `{name}` (known: {CLAUDE_CMD}, {CODEX_CMD})");
    }
    let mut map = load_map(&location.file);
    map.insert(name, Value::from(value.trim()));
    save_map(location, &map)
}

/// Resolve one known variable from the config file at `path`, including
/// defaults.
#[must_use]
pub fn resolve_one(path: &Path, name: &str) -> Option<String> {
    let name = normalize_name(name);
    let cfg = DifConfig::load(path);
    match name.as_str() {
        CLAUDE_CMD => Some(cfg.claude_cmd),
        CODEX_CMD => Some(cfg.codex_cmd),
        _ => None,
    }
}

fn default_claude_cmd() -> String {
    "claude".to_owned()
}

fn default_codex_cmd() -> String {
    "codex".to_owned()
}

fn normalize_name(name: &str) -> String {
    name.trim().to_ascii_lowercase().replace('-', "_")
}

fn is_known(name: &str) -> bool {
    matches!(name, CLAUDE_CMD | CODEX_CMD)
}

fn load_map(path: &Path) -> Map<String, Value> {
    std::fs::read_to_string(path)
        .ok()
        .and_then(|s| serde_json::from_str::<Value>(&s).ok())
        .and_then(|v| match v {
            Value::Object(m) => Some(m),
            _ => None,
        })
        .unwrap_or_default()
}

fn save_map(location: &ConfigLocation, map: &Map<String, Value>) -> Result<()> {
    let dir = location.dir();
    fs_secure::ensure_secure_dir(&location.root, dir)
        .with_context(|| format!("could not create {}", dir.display()))?;
    let body = serde_json::to_string_pretty(&Value::Object(map.clone()))?;
    fs_secure::write_atomic(&location.file, format!("{body}\n").as_bytes())
        .with_context(|| format!("could not write {}", location.file.display()))
}

```

- [ ] **Step 7: Move the command into `cli.rs`.** Create
  `apps/difit-wrapper/src/config/cli.rs` with the command, the list table,
  the prompt, and `Theme` moved from the old `config.rs`, now addressed by
  `ConfigLocation`. The list has no path line yet:

```rust
//! `dif config`: list, get, and set the current repository's configuration.
//! `set` with a bare name prompts once on `/dev/tty`.

use std::io::IsTerminal;
use std::path::Path;

use anyhow::{Result, bail};

use super::location::{ConfigEnv, ConfigLocation};
use super::{CLAUDE_CMD, CODEX_CMD, normalize_name, resolve_one, set};
use crate::cli::{ConfigAction, ConfigArgs};
use crate::git;

/// Handle `dif config {list|get|set}` for the repository in the current
/// directory. `list` prints the config file path above the values.
pub fn run_command(args: &ConfigArgs) -> Result<()> {
    let repo_root = git::repo_root()?;
    let location = ConfigLocation::for_repo(&repo_root, &ConfigEnv::from_process())?;
    match args.action.as_ref().unwrap_or(&ConfigAction::List) {
        ConfigAction::List => print!("{}", render_list(&location, Theme::active())),
        ConfigAction::Get { name } => print_one(&location.file, &normalize_name(name)),
        ConfigAction::Set { assignment } => set_assignment(&location, assignment)?,
    }
    Ok(())
}

fn print_one(path: &Path, name: &str) {
    match resolve_one(path, name) {
        Some(value) => println!("{value}"),
        None => eprintln!("{name} is unset"),
    }
}

fn set_assignment(location: &ConfigLocation, assignment: &str) -> Result<()> {
    let Some((raw_name, value)) = assignment.split_once('=') else {
        return config_set_interactive(location, &normalize_name(assignment));
    };
    let name = normalize_name(raw_name);
    set(location, &name, value)?;
    println!("{}", set_confirmation(&name, value.trim(), Theme::active()));
    Ok(())
}

fn render_list(location: &ConfigLocation, theme: Theme) -> String {
    let rows = [
        (
            CLAUDE_CMD,
            resolve_one(&location.file, CLAUDE_CMD).unwrap_or_default(),
            "Command used for Claude; dif appends --resume/--session-id.",
        ),
        (
            CODEX_CMD,
            resolve_one(&location.file, CODEX_CMD).unwrap_or_default(),
            "Command used for Codex; dif appends Codex-compatible args.",
        ),
    ];
    render_table(&rows, theme)
}

fn render_table(rows: &[(&str, String, &str)], theme: Theme) -> String {
    let name_width = rows
        .iter()
        .map(|(name, _, _)| name.len())
        .chain(["var name".len()])
        .max()
        .unwrap_or(0);
    let value_width = rows
        .iter()
        .map(|(_, value, _)| value.len())
        .chain(["value".len()])
        .max()
        .unwrap_or(0);
    let mut lines = vec![format!(
        "{}  {}  {}",
        theme.heading(&format!("{:<name_width$}", "var name")),
        theme.heading(&format!("{:<value_width$}", "value")),
        theme.heading("description")
    )];
    for (name, value, description) in rows {
        lines.push(format!(
            "{}  {}  {}",
            theme.accent(&format!("{name:<name_width$}")),
            theme.value(&format!("{value:<value_width$}")),
            theme.muted(description)
        ));
    }
    let mut out = lines.join("\n");
    out.push('\n');
    out
}

fn set_confirmation(name: &str, value: &str, theme: Theme) -> String {
    format!("{} {name} = {value}", theme.success("set"))
}

fn config_set_interactive(location: &ConfigLocation, name: &str) -> Result<()> {
    let Some(value) = prompt_tty_line(&format!("Set {name} = "))? else {
        bail!("no terminal for interactive set; use `dif config set {name}=<value>`");
    };
    set(location, name, value.trim())?;
    println!("{}", set_confirmation(name, value.trim(), Theme::active()));
    Ok(())
}

fn prompt_tty_line(prompt: &str) -> Result<Option<String>> {
    use std::io::{BufRead, BufReader, Write};
    let Ok(tty) = std::fs::OpenOptions::new()
        .read(true)
        .write(true)
        .open("/dev/tty")
    else {
        return Ok(None);
    };
    let mut out = tty.try_clone()?;
    let mut reader = BufReader::new(tty);
    write!(out, "{prompt}")?;
    out.flush()?;
    let mut line = String::new();
    if reader.read_line(&mut line)? == 0 {
        return Ok(None);
    }
    Ok(Some(line))
}

#[derive(Debug, Clone, Copy)]
struct Theme {
    color: bool,
}

impl Theme {
    const fn dark(color: bool) -> Self {
        Self { color }
    }

    fn active() -> Self {
        Self::dark(color_enabled())
    }

    fn paint(self, code: &str, s: &str) -> String {
        if self.color {
            format!("\x1b[{code}m{s}\x1b[0m")
        } else {
            s.to_owned()
        }
    }

    fn heading(self, s: &str) -> String {
        self.paint("1;95", s)
    }

    fn accent(self, s: &str) -> String {
        self.paint("96", s)
    }

    fn value(self, s: &str) -> String {
        self.paint("97", s)
    }

    fn muted(self, s: &str) -> String {
        self.paint("90", s)
    }

    fn success(self, s: &str) -> String {
        self.paint("92", s)
    }
}

fn color_enabled() -> bool {
    std::io::stderr().is_terminal() && std::env::var_os("NO_COLOR").is_none()
}
```

- [ ] **Step 8: Key the launch config by the review's repository.** In
  `apps/difit-wrapper/src/tui/startup/mod.rs`, replace
  `use crate::config::DifConfig;` with
  `use crate::config::{ConfigEnv, ConfigLocation, DifConfig};`, then replace
  the whole `resolve_launch_target` function with these two functions:

```rust
/// Resolve the repository, comparison, review storage, LLM, and ports.
fn resolve_launch_target(cli: &Cli) -> Result<LaunchTarget> {
    let repo_root = git::repo_root()?;
    let comparison = git::resolve_comparison_key(cli.comparison_key.as_deref(), &Git(&repo_root));
    let paths = git_inputs::resolve_review_paths_from_git(
        &repo_root,
        &comparison.key(),
        &StateEnv::from_process(),
    )?;
    let config = launch_config(&paths, &ConfigEnv::from_process());
    let (agent_kind, llm_cmd) = selected_agent(cli, config);
    let storage = ReviewStorage::prepare(paths);
    Ok(LaunchTarget {
        worktree: web::meta::worktree_name(&repo_root, &storage.paths.branch),
        port: server::pick_port(ports::port_for(&storage.paths, "")),
        shell_port: server::pick_port(ports::port_for(&storage.paths, "-shell")),
        reviewer: reviewer_name(),
        repo_root,
        agent_kind,
        llm_cmd,
        host: cli.host.clone(),
        comparison,
        storage,
    })
}

/// The launch's config: the file keyed by the review's repository key, so the
/// review state and the config always name the same repository. Any read
/// problem yields the defaults.
fn launch_config(paths: &ReviewPaths, env: &ConfigEnv) -> DifConfig {
    DifConfig::load(&ConfigLocation::for_repo_key(env, &paths.repo_key).file)
}
```

- [ ] **Step 9: Run the tests.**

```sh
cd apps/difit-wrapper
RUST_TEST_THREADS=1 cargo test --test config_location
RUST_TEST_THREADS=1 cargo test --lib config::
RUST_TEST_THREADS=1 cargo test --test launch_files
RUST_TEST_THREADS=1 cargo test --lib tui::startup
```

Run each command on its own. Expected: the `config_location` run reports
exactly one failure, `inherited_git_overrides_do_not_move_the_config_file`,
on the `assert_eq!` of the first stdout line, because the list has no path
line yet. The other three runs report `0 failed`.

- [ ] **Step 10: Write the failing list unit test.** Append to
  `apps/difit-wrapper/src/config/cli.rs`:

```rust

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_list_shows_the_config_path_before_the_file_exists() {
        let tmp = tempfile::tempdir().unwrap();
        let env = ConfigEnv {
            xdg_config_home: Some(tmp.path().display().to_string()),
            home: tmp.path().join("home"),
        };
        let location = ConfigLocation::for_repo_key(&env, "owner/repo");
        let out = render_list(&location, Theme::dark(false));
        let path_line = format!("config file: {}", location.file.display());
        let mut lines = out.lines();
        assert_eq!(lines.next(), Some(path_line.as_str()));
        assert!(lines.next().is_some_and(|header| header.starts_with("var name")));
        assert!(out.contains("claude_cmd  claude  Command used for Claude"), "{out}");
        assert!(out.contains("codex_cmd   codex   Command used for Codex"), "{out}");
        assert!(!location.file.exists());
    }
}
```

Run:

```sh
cd apps/difit-wrapper && RUST_TEST_THREADS=1 cargo test config::cli
```

Expected: FAIL on the first `assert_eq!` (the first line is the `var name`
header).

- [ ] **Step 11: Add the path line.** In `cli.rs`, replace the last line of
  `render_list` (`    render_table(&rows, theme)`) with:

```rust
    let path = location.file.display().to_string();
    format!(
        "{} {}\n{}",
        theme.muted("config file:"),
        theme.value(&path),
        render_table(&rows, theme)
    )
```

- [ ] **Step 12: Run the tests and see them pass.**

```sh
cd apps/difit-wrapper && RUST_TEST_THREADS=1 cargo test config && RUST_TEST_THREADS=1 cargo test --test launch_files && RUST_TEST_THREADS=1 cargo test tui::startup && RUST_TEST_THREADS=1 cargo test --test config_location
```

Expected: all pass, including
`config::cli::tests::the_list_shows_the_config_path_before_the_file_exists`,
`inherited_git_overrides_do_not_move_the_config_file`,
`a_legacy_repository_config_is_never_read_or_written`,
`set_writes_owner_only_directories_and_one_atomic_file`,
`set_keeps_unknown_keys_and_rejects_unknown_names`,
`set_names_the_directory_it_could_not_create`,
`the_config_command_writes_only_its_xdg_file`,
`a_launch_writes_owner_only_review_state_and_nothing_under_dot_difit`, and
`the_launch_config_is_keyed_by_the_review_repository`.

- [ ] **Step 13: Update the help text.** In `apps/difit-wrapper/src/cli.rs`,
  replace `    /// Repo-local configuration commands.` with
  `    /// Per-repository configuration commands.` and replace
  `    /// Read or change repo-local dif config.` with
  `    /// Read or change this repository's dif config.`

- [ ] **Step 14: Update the docs.** Make these exact edits.

`apps/difit-wrapper/docs/config.md`: replace lines 1-17 (through
"matching the terminal experience used by `brain config set`.") with:

````markdown
# Configuration

`dif` keeps one configuration file per repository, outside the repository:

```text
${XDG_CONFIG_HOME:-$HOME/.config}/difit-wrapper/<repo-key>/dif.config.json
```

Shared review files and session IDs are stored in the XDG review directory
(see [data-model.md](data-model.md)).

## Location

- `XDG_CONFIG_HOME` counts only when it is set, non-empty, and an absolute
  path. A relative or empty value is ignored and `$HOME/.config` is used.
- `<repo-key>` is the review state's repository key: `<owner>/<repo>` in
  lowercase when `origin` names one, as in
  `difit-wrapper/avandarlabs/avandar/dif.config.json`, and otherwise
  `_local/<dir-slug>-<hash8>` from the repository's common Git directory.
- One file serves every worktree and clone of a repository, so one
  `dif config set` applies to all of them. Clones of the same
  `<owner>/<repo>` on different hosts also share it, because the key omits
  the host.
- `dif config set` creates `difit-wrapper/` and each key directory with mode
  `0700` and writes the file with mode `0600` through a temporary file and
  an atomic rename. A missing `$XDG_CONFIG_HOME` or `~/.config` is created
  with its default mode plus owner access.
- A missing, unreadable, or unparsable file loads as the defaults. `set` on
  an unparsable file replaces it with a document holding only the value
  being set.

Manage it through the CLI:

```sh
pnpm diff-review config
pnpm diff-review config get claude_cmd
pnpm diff-review config set claude_cmd="claude"
pnpm diff-review config set codex_cmd="codex"
```

`dif config` (the same as `dif config list`) prints the resolved file path
above the values, whether or not the file exists yet. `dif config` must run
inside a Git repository.

If `config set` receives a name without `=value`, it prompts once on
`/dev/tty`, matching the terminal experience used by `brain config set`.
````

Then append to the end of `config.md`:

````markdown

## Moving from the repository config

`dif` no longer reads `.difit/dif.config.json`. Until you copy your values,
it uses the defaults `claude` and `codex`. From the worktree that held your
settings:

```sh
cat .difit/dif.config.json
pnpm diff-review config set claude_cmd="<your claude_cmd value>"
pnpm diff-review config set codex_cmd="<your codex_cmd value>"
pnpm diff-review config
```

The last command shows the values and the new file path. One `set` now covers
every worktree of the repository. Nothing reads `.difit/` anymore. Once you
have copied anything you want to keep, such as walkthrough PDFs under
`.difit/pdfs/`, you may delete it from the worktree root with `rm -rf .difit`.
````

`apps/difit-wrapper/docs/integrations.md`: replace lines 148-151 (from "The
right pane runs a terminal LLM frontend" through "defaulting to `claude` and
`codex`.") with:

```markdown
The right pane runs a terminal LLM frontend in the repo root. Claude is the
default; `--codex` / `-cx` select Codex. The base commands come from the
`claude_cmd` and `codex_cmd` values in the repository's config file under the
XDG config directory (see [config.md](config.md#location)), both managed by
`dif config` and defaulting to `claude` and `codex`.
```

`apps/difit-wrapper/docs/architecture.md`: replace the three `config/` lines
written in Task 1 with:

```text
├── config/
│   ├── mod.rs         DifConfig, defaults, load, and the owner-only atomic set
│   ├── location.rs    ConfigEnv, the XDG config root, and a repository's config file
│   └── cli.rs         `dif config` list (with the file path), get, set, and the /dev/tty prompt
```

`apps/difit-wrapper/docs/testing.md`: replace lines 27-28 with:

```markdown
- `session`: native command construction and private session persistence.
- `config` and `tests/config_location.rs`: the XDG config root and its
  environment rules, the repository key shared with review state across
  linked worktrees and inherited Git overrides, owner-only directories and
  atomic `0600` writes, default loading, the list's path line, and that a
  legacy `.difit/dif.config.json` is never read or written.
```

and replace these two lines (157-158):

```markdown
`launch_files` checks owner-only modes and that session activity writes no
repository-local review files. `web_viewed` tests the browser routes over HTTP
```

with these three, keeping the rest of the paragraph:

```markdown
`launch_files` checks owner-only modes, that session activity writes no
repository-local review files, and that `dif config set` writes only its XDG
file. `web_viewed` tests the browser routes over HTTP
```

`apps/difit-wrapper/docs/data-model.md`: replace line 51
("Only `dif.config.json` is read from the repository's `.difit/` directory.")
with:

```markdown
Configuration is read from the XDG config directory, never from the
repository (see [config.md](config.md#location)).
```

`apps/difit-wrapper/docs/README.md`: replace
`6. [config.md](config.md): repo-local LLM command configuration.` with
`6. [config.md](config.md): per-repository LLM command configuration and its location.`

`apps/difit-wrapper/AGENTS.md`: replace the bullet that starts
"- Viewer runtime metadata, session IDs, held message IDs, and GitHub state"
(lines 47-50) with:

```markdown
- Viewer runtime metadata, session IDs, held message IDs, and GitHub state
  belong in `.difit-wrapper/` inside the review directory. The wrapper's own
  configuration is `dif.config.json` under
  `${XDG_CONFIG_HOME:-$HOME/.config}/difit-wrapper/<repo-key>/`, shared by
  every worktree of the repository. The only remaining access to the
  repository's `.difit/` is the launch notice for a leftover legacy
  transcript.
```

and replace the docs contract row
``| `config.json` schema or loader | `docs/config.md` |`` with
``| `dif.config.json` schema, location, or loader | `docs/config.md` |``.

- [ ] **Step 15: Check the `.difit` gate for the config.**

```sh
git grep -n -E '\.difit[/"`]' -- apps/difit-wrapper/src
```

Expected: only `src/tui/app/llm.rs:79`, four lines in
`src/viewer_state/legacy.rs`, and `src/viewer_state/runtime.rs:2`. No line
under `src/config/`.

- [ ] **Step 16: Full Rust checks.**

```sh
cd apps/difit-wrapper && cargo fmt --check && cargo clippy --all-targets -- -D warnings && RUST_TEST_THREADS=1 cargo test && cargo build --release
```

Expected: no format diff, no clippy warnings, every `test result:` line
reports `0 failed`, and the release build succeeds. Confirm sizes:
`wc -l src/config/*.rs src/tui/startup/mod.rs` reports every file under 400
lines.

- [ ] **Step 17: Commit.**

```sh
git add apps/difit-wrapper
git commit -m "feat(difit-wrapper)!: move dif config to a per-repository XDG file" -m "dif config now reads and writes \${XDG_CONFIG_HOME:-\$HOME/.config}/difit-wrapper/<repo-key>/dif.config.json with owner-only modes and atomic writes, shared by every worktree of a repository. The repository's .difit/dif.config.json is no longer read. Copy old values with dif config set, as docs/config.md describes."
```

---

### Task 3: Remove the legacy launch notice

help-me-pick: implement L1 (hours=0.5 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:**
- Delete: `apps/difit-wrapper/src/viewer_state/legacy.rs`
- Modify: `apps/difit-wrapper/src/viewer_state/mod.rs:6`
- Modify: `apps/difit-wrapper/src/tui/app/llm.rs:16`, `:79-97`
- Modify: `apps/difit-wrapper/src/viewer_state/runtime.rs:1-3`
- Docs: `apps/difit-wrapper/docs/data-model.md`, `apps/difit-wrapper/AGENTS.md`

- [ ] **Step 1: Record the red gate.**

```sh
git grep -n -E '\.difit[/"`]' -- apps/difit-wrapper/src
```

Expected: six matching lines (`llm.rs:79`, four in `legacy.rs`,
`runtime.rs:2`). This command must print nothing at the end of the task.

- [ ] **Step 2: Delete the module.**

```sh
git rm -q apps/difit-wrapper/src/viewer_state/legacy.rs
```

Remove the line `pub mod legacy;` from
`apps/difit-wrapper/src/viewer_state/mod.rs`.

- [ ] **Step 3: Trim the launch notices.** In
  `apps/difit-wrapper/src/tui/app/llm.rs`, delete the line
  `use crate::viewer_state::legacy::legacy_notice;` and replace the whole
  `log_launch_notices` method (its doc comment included) with:

```rust
    /// Launch-time notices: disabled storage and an unreadable private GitHub
    /// record.
    pub(crate) fn log_launch_notices(&self) {
        if let StorageStatus::Disabled(reason) = &self.storage.status {
            self.difit.write_to_screen(&format!(
                "\r\n\x1b[31m[dif] Review state is disabled for this session ({reason}). Comments, viewed files, and private files are not saved, and comments are not sent to the LLM.\x1b[0m\r\n"
            ));
        }
        if let Some(line) = self.comment_channels.github.take_load_notice() {
            self.difit
                .write_to_screen(&format!("\r\n\x1b[33m{line}\x1b[0m\r\n"));
        }
    }
```

- [ ] **Step 4: Reword the runtime comment.** In
  `apps/difit-wrapper/src/viewer_state/runtime.rs`, replace lines 1-3 with:

```rust
//! `session.json`: runtime metadata for the running launch. It carries no
//! transcript path, control port, or comparison update URL.
```

- [ ] **Step 5: Update the docs.** In
  `apps/difit-wrapper/docs/data-model.md`, replace the sentence written in
  Task 2 and the sentence after it (from "Configuration is read from the XDG
  config directory" through "Legacy review files are detected by metadata to
  display a notice.") with:

```markdown
The app neither reads nor writes the repository's `.difit/` directory. Its
configuration lives under the XDG config directory (see
[config.md](config.md#location)).
```

In `apps/difit-wrapper/AGENTS.md`, replace the whole bullet written in Task 2
(it starts "- Viewer runtime metadata, session IDs, held message IDs, and
GitHub state") with:

```markdown
- Viewer runtime metadata, session IDs, held message IDs, and GitHub state
  belong in `.difit-wrapper/` inside the review directory. The wrapper's own
  configuration is `dif.config.json` under
  `${XDG_CONFIG_HOME:-$HOME/.config}/difit-wrapper/<repo-key>/`, shared by
  every worktree of the repository. The wrapper never reads or writes the
  repository's `.difit/` directory.
```

- [ ] **Step 6: Run the green gate and the checks.**

```sh
git grep -n -E '\.difit[/"`]' -- apps/difit-wrapper/src
git grep -n -i "legacy" -- apps/difit-wrapper/docs
cd apps/difit-wrapper && cargo fmt --check && cargo clippy --all-targets -- -D warnings && RUST_TEST_THREADS=1 cargo test
```

Expected: the first grep prints nothing (exit 1). The docs grep prints only
the `testing.md` line about the legacy `.difit/dif.config.json` test, and no
line about a launch notice. Format and clippy are clean, every
`test result:` line reports `0 failed`, and
`inject::prompt::tests::no_prompt_names_legacy_coordination`,
`tui::startup::tests::the_preparing_notice_points_at_review_prep`, and
`a_launch_writes_owner_only_review_state_and_nothing_under_dot_difit` still
pass unchanged.

- [ ] **Step 7: Commit.**

```sh
git add -A apps/difit-wrapper
git commit -m "refactor(difit-wrapper): drop the legacy .difit transcript notice"
```

---

### Task 4: Retire the legacy skill

help-me-pick: implement L1 (hours=0.25 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:**
- Delete: `agent-skills/public-skills/skills/diff-review/` (52 tracked files)
- Delete: `.agents/skills/diff-review`, `.claude/skills/diff-review` (tracked symlinks)

- [ ] **Step 1: Confirm the inventory.**

```sh
git ls-files agent-skills/public-skills/skills/diff-review | wc -l
git ls-files -s .agents/skills/diff-review .claude/skills/diff-review
```

Expected: `52`, then two lines with mode `120000`. Stop and report any other
result.

- [ ] **Step 2: Remove the tree and the links.**

```sh
git rm -r -q agent-skills/public-skills/skills/diff-review
git rm -q .agents/skills/diff-review .claude/skills/diff-review
```

- [ ] **Step 3: Clear ignored leftovers in this worktree only.**

```sh
test -e agent-skills/public-skills/skills/diff-review && git status --ignored --short agent-skills/public-skills/skills/diff-review
```

If the directory still exists and every line starts with `!!` (ignored files
such as `__pycache__/`), remove it with
`rm -rf agent-skills/public-skills/skills/diff-review`. If any line is not
ignored, stop and report. If the directory is gone, continue.

- [ ] **Step 4: Prove the symlink script cannot recreate the links.**

```sh
./agent-skills/symlink-skills-dirs.sh
git status --short .agents .claude
```

Expected: `Linked 18 symlink(s); skipped 0.` (two frontend directories times
nine remaining skills), and the status shows only the two staged `D` lines.

- [ ] **Step 5: Verify.**

```sh
git ls-files | grep 'skills/diff-review'
pnpm test:review-skills
```

Expected: the grep prints nothing (exit 1). The suite passes, including the
wiring test for the three review skill links and the zero-coupling deny
lists.

- [ ] **Step 6: Commit.**

```sh
git commit -m "chore(agent-skills)!: retire the legacy diff-review skill" -m "review-prep, review-critique, and review-respond replace it. pnpm diff-review still opens the dif viewer, which prompts those skills itself."
```

---

### Task 5: Repository references and migration notes

help-me-pick: implement L1 (hours=0.75 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:**
- Modify: `.gitignore:87-88`
- Modify: `.dockerignore:21` and end of file
- Modify: `.oxfmtignore` after line 48
- Modify: `scripts/format-changed-files/ignore-patterns.txt` end of file
- Modify: `scripts/ci/should-skip-ci/__tests__/ShouldSkipCi.test.ts:17`, `:56`, `:61`, `:66`, `:81`
- Modify: `docs/review-protocol-roadmap-status.md:15`, `:17-21`

- [ ] **Step 1: Record the red formatter checks.**

```sh
node_modules/.bin/oxfmt --check --ignore-path .oxfmtignore apps/difit-wrapper/tests/fixtures/review-protocol; echo "oxfmt exit=$?"
printf '%s\n' apps/difit-wrapper/tests/fixtures/review-protocol/paths.json | grep -E -v -f <(grep -E -v '^(#|$)' scripts/format-changed-files/ignore-patterns.txt)
```

Expected: oxfmt lists `apps/difit-wrapper/tests/fixtures/review-protocol/paths.json`
and prints `oxfmt exit=1`. The filter prints the `paths.json` path.

- [ ] **Step 2: Relabel the `.gitignore` entry.** Replace:

```gitignore
# Difit session comments
.difit/
```

with:

```gitignore
# Legacy diff review files. Nothing writes here anymore. The entry stays so
# leftover local review files are never committed.
.difit/
```

- [ ] **Step 3: Relabel the `.dockerignore` entry.** Delete the `.difit` line
  from the "Local-only working files." list, then append to the end of the
  file:

```text

# Legacy diff review files. Nothing writes them anymore, but leftovers in a
# local checkout must never reach a build context.
.difit
```

- [ ] **Step 4: Add the formatter exclusions.** In `.oxfmtignore`, insert
  after the line `supabase/.temp/**` (before the blank line and the "Vendored
  map geometry" block):

```text

# Byte copies of the review protocol conformance fixtures. Formatting them
# would break byte parity with the canonical fixtures.
apps/difit-wrapper/tests/fixtures/review-protocol/**
```

Append to the end of `scripts/format-changed-files/ignore-patterns.txt`:

```text

# difit-wrapper byte copies of the review protocol conformance fixtures
^apps/difit-wrapper/tests/fixtures/review-protocol/
```

- [ ] **Step 5: Run the green formatter and ignore checks.**

```sh
node_modules/.bin/oxfmt --check --ignore-path .oxfmtignore apps/difit-wrapper/tests/fixtures/review-protocol; echo "oxfmt exit=$?"
printf '%s\n' apps/difit-wrapper/tests/fixtures/review-protocol/paths.json | grep -E -v -f <(grep -E -v '^(#|$)' scripts/format-changed-files/ignore-patterns.txt)
git check-ignore -v .difit/leftover.json
diff -r -x README.md agent-skills/public-skills/review-protocol/fixtures apps/difit-wrapper/tests/fixtures/review-protocol
```

Expected: oxfmt prints "Expected at least one target file. All matched files
may have been excluded by ignore rules." and a nonzero exit (the spec
records `2`). The filter prints nothing. `git check-ignore` prints
`.gitignore:89:.difit/	.difit/leftover.json`. The fixture `diff -r` prints
nothing.

- [ ] **Step 6: Rename the CI skip test paths.**

```sh
sed -i '' 's#skills/diff-review#skills/review-prep#g' scripts/ci/should-skip-ci/__tests__/ShouldSkipCi.test.ts
grep -c 'diff-review' scripts/ci/should-skip-ci/__tests__/ShouldSkipCi.test.ts
grep -n 'review-prep' scripts/ci/should-skip-ci/__tests__/ShouldSkipCi.test.ts
pnpm vitest run scripts/ci/should-skip-ci/__tests__/ShouldSkipCi.test.ts
```

Expected: the count prints `0`. The second grep prints exactly lines 17, 56,
61, 66, and 81. Vitest reports `Tests  30 passed (30)` in the `node-shared`
project. Every expectation stays the same because the path-shape rules do
not depend on the skill name.

- [ ] **Step 7: Update the roadmap status.** In
  `docs/review-protocol-roadmap-status.md`, replace the M6 row's Artifacts
  cell (the second `-` from the end on line 15) so the row reads:

```markdown
| M6 | Optional companion artifact UI in `ava-review.nvim` (M6a), legacy `/diff-review` retirement and `.difit/` cleanup in `avandar` (M6b) | `ava-review.nvim` + `avandar` | In progress | - | M6b: [Spec](superpowers/specs/2026-12-07-legacy-diff-review-retirement-m6-design.md), [Plan](superpowers/plans/2026-12-07-legacy-diff-review-retirement-m6.md) | - |
```

If the coordinator has changed the row's Status, Integrated Revision, or M6a
content since the base, keep those values and change only the Artifacts cell.

Then replace everything from `## Notes and Deferred Items` to the end of the
file with:

````markdown
## Notes and Deferred Items

- M6b retired the legacy `/diff-review` skill and every `.difit/` access in
  `dif`. Migration guidance follows below.
- Branch protection adding the new `review-skills` CI job as a required check lives outside this repository and is deferred to post-run repository settings.
- Users with legacy personal voice override files under `~/.diff-review/` copy them once to `${XDG_CONFIG_HOME:-$HOME/.config}/ava-review/`.
- Deferred follow-up outside this repository: the global Super Wrapper
  finishing step still runs `/diff-review` in Initial mode to produce code
  walkthroughs. Once M6b lands, that step finds no skill and skips itself, so
  finishing runs produce no walkthrough until the step points at
  `review-prep`.

## Migrating from `/diff-review`

1. **Skill commands.** `/diff-review` no longer exists. Use the skill that
   matches what you asked for:

   | You used to ask `/diff-review` to | Use |
   | --- | --- |
   | Prepare a review (Initial) | `review-prep` |
   | Review a pull request or local diff as the reviewer | `review-critique` |
   | Answer open comments (Continue) | `review-respond` |
   | Regenerate the guide or manage viewed files | `review-prep` (guide mode) |
   | Reprint the summary | `review-prep` (summary) |
   | Write a walkthrough | `review-prep` (walkthrough) |
   | Clean up stale review state | `review-prep` (cleanup, XDG only) |

   `pnpm diff-review` still opens the `dif` viewer, which prompts these skills
   itself.

2. **Configuration.** `dif` no longer reads `.difit/dif.config.json`. Until
   you copy your values, it uses the defaults `claude` and `codex`. From the
   worktree that held your settings:

   ```sh
   cat .difit/dif.config.json
   pnpm diff-review config set claude_cmd="<your claude_cmd value>"
   pnpm diff-review config set codex_cmd="<your codex_cmd value>"
   pnpm diff-review config
   ```

   The last command shows the values and the new file path,
   `${XDG_CONFIG_HOME:-$HOME/.config}/difit-wrapper/<repo-key>/dif.config.json`.
   One `set` now covers every worktree of the repository. See
   [`apps/difit-wrapper/docs/config.md`](../apps/difit-wrapper/docs/config.md).

3. **Old review files.** `dif` has not shown or imported `.difit/`
   transcripts, guides, summaries, or viewed state since M4. After copying
   anything you want to keep, such as walkthrough PDFs under `.difit/pdfs/`,
   you may delete the directory from the worktree root with `rm -rf .difit`.
   Nothing reads it, and the `.gitignore` and `.dockerignore` entries keep
   leftovers out of commits and build contexts until you do.

4. **Voice overrides.** Unchanged from M3: copy any `~/.diff-review/` voice
   files once to `${XDG_CONFIG_HOME:-$HOME/.config}/ava-review/`.

5. **Personal agent configuration.** Anything outside the repository that
   invokes `/diff-review`, such as the global Super Wrapper finishing step,
   must switch to `review-prep`. That update is the deferred follow-up above.
````

- [ ] **Step 8: Check the repository and JS checks.**

```sh
pnpm lint
pnpm type-check
git diff --check
```

Expected: all three exit 0.

- [ ] **Step 9: Commit.**

```sh
git add .gitignore .dockerignore .oxfmtignore scripts/format-changed-files/ignore-patterns.txt scripts/ci/should-skip-ci/__tests__/ShouldSkipCi.test.ts docs/review-protocol-roadmap-status.md
git commit -m "chore(repo): relabel .difit guards and exclude protocol fixture copies from formatting" -m "Record the legacy diff review retirement and its migration guidance in the roadmap status."
```

---

### Task 6: Final verification sweep

help-me-pick: implement L1 (hours=0.5 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Run every check on the committed branch, in this order, one at a time. Record
each command's result for the report (Task 6 evidence). On any failure, fix
it in the task that owns the file, re-run that task's checks, commit, and
restart this sweep.

- [ ] **Step 1: Rust, from `apps/difit-wrapper`.**

```sh
cd apps/difit-wrapper
cargo fmt --check
cargo clippy --all-targets -- -D warnings
RUST_TEST_THREADS=1 cargo test
cargo test --test web_shell_live -- --ignored
cargo build --release
sh -n run.sh
sh run.sh --help
```

Expected: format and clippy clean. Every `test result:` line in both test
runs reports `0 failed` (record the passed counts). The release build
succeeds. `sh -n` prints nothing. `sh run.sh --help` exits 0 and prints the
clap help, whose command list shows `config  Read or change this
repository's dif config`.

- [ ] **Step 2: Repository checks, from the repository root.**

```sh
pnpm test:review-skills
pnpm lint
pnpm type-check
pnpm vitest run scripts/ci/should-skip-ci/__tests__/ShouldSkipCi.test.ts
pnpm agent-rules:sync --check
pnpm agent-hooks:sync --check
./agent-skills/symlink-skills-dirs.sh
git status --short
```

Expected: every command exits 0. Vitest reports `Tests  30 passed (30)`.
The symlink script prints `Linked 18 symlink(s); skipped 0.` and the final
status is empty.

- [ ] **Step 3: The changed-files formatter.**

```sh
./scripts/format-changed-files/format-changed-files.sh; echo "format exit=$?"
git status --short
```

Expected: `format exit=0` and an empty status. The script formats every file
changed since the `origin/develop` merge-base, which sits 35 commits behind
the base, so it also re-checks M1 to M4 files. A read-only probe at planning
time found only the fixture `paths.json` out of format, which Task 5
excludes. If it exits `2`, run `git diff --stat`: commit formatter changes
to files this branch already changed as
`style: apply the changed-files formatter`, restore any other file with
`git restore -- <path>`, and report the restored paths to the coordinator as
pre-existing drift. Exit `1` is a lint failure: fix it and restart the sweep.

- [ ] **Step 4: Fixture byte parity.**

```sh
diff -r -x README.md agent-skills/public-skills/review-protocol/fixtures apps/difit-wrapper/tests/fixtures/review-protocol; echo "parity exit=$?"
node_modules/.bin/oxfmt --check --ignore-path .oxfmtignore apps/difit-wrapper/tests/fixtures/review-protocol; echo "oxfmt exit=$?"
printf '%s\n' apps/difit-wrapper/tests/fixtures/review-protocol/paths.json | grep -E -v -f <(grep -E -v '^(#|$)' scripts/format-changed-files/ignore-patterns.txt)
```

Expected: `parity exit=0` with no diff output. oxfmt reports "Expected at
least one target file" with a nonzero exit. The filter prints nothing.

- [ ] **Step 5: The `.difit` source gate.**

```sh
git grep -n -E '\.difit[/"`]' -- apps/difit-wrapper/src
```

Expected: no output.

- [ ] **Step 6: The legacy skill is gone.**

```sh
git ls-files | grep 'skills/diff-review'
```

Expected: no output.

- [ ] **Step 7: Protected paths are unchanged.**

```sh
git diff --stat cf5447e1f820e4994422474a5c03fc10b0336a74 -- agent-skills/public-skills/review-protocol agent-skills/public-skills/skills/review-prep agent-skills/public-skills/skills/review-critique agent-skills/public-skills/skills/review-respond agent-skills/tests agent-skills/public-skills/README.md apps/difit-wrapper/tests/decoupling_guard.rs apps/difit-wrapper/tests/fixtures apps/difit-wrapper/run.sh apps/difit-wrapper/dif package.json AGENTS.md CLAUDE.md .github
git diff --name-status cf5447e1f820e4994422474a5c03fc10b0336a74 -- docs/superpowers docs/code-walkthroughs
```

Expected: the first command prints nothing. The second prints exactly
`A	docs/superpowers/plans/2026-12-07-legacy-diff-review-retirement-m6.md` and
`A	docs/superpowers/specs/2026-12-07-legacy-diff-review-retirement-m6-design.md`.

- [ ] **Step 8: Remaining legacy name references.**

```sh
git grep -l "diff-review" -- . ':!docs/superpowers' ':!docs/code-walkthroughs'
```

Expected: exactly these 12 files, each the launcher, a guard, the voice note,
or migration guidance: `agent-skills/public-skills/README.md`,
`agent-skills/tests/review-skills/coupling_rules.py`,
`agent-skills/tests/review-skills/test_zero_coupling.py`,
`apps/difit-wrapper/AGENTS.md`, `apps/difit-wrapper/README.md`,
`apps/difit-wrapper/dif`, `apps/difit-wrapper/docs/config.md`,
`apps/difit-wrapper/run.sh`, `apps/difit-wrapper/src/inject/prompt.rs`,
`apps/difit-wrapper/src/tui/startup/mod.rs`,
`docs/review-protocol-roadmap-status.md`, and `package.json`.

- [ ] **Step 9: Style gates on the branch diff.**

```sh
git diff cf5447e1f820e4994422474a5c03fc10b0336a74 | grep -n "^+.*$(printf '\342\200\224')"
git diff cf5447e1f820e4994422474a5c03fc10b0336a74 -- . ':!docs/superpowers' ':!docs/code-walkthroughs' ':!docs/review-protocol-roadmap-status.md' | grep -n -E '^\+.*(/Users/|M[1-6]b?[^0-9a-z]|Task [0-9])'
```

Expected: both print nothing. Code, comments, and app docs must not name
milestones, plan tasks, or personal absolute paths. Milestone names are
allowed only in the spec, the plan, the roadmap status, and the walkthrough.
Investigate any match before continuing.

- [ ] **Step 10: Manual acceptance with an isolated XDG home.** From the
  repository root:

```sh
ACCEPT_DIR="$(mktemp -d)"
export XDG_CONFIG_HOME="$ACCEPT_DIR/config" XDG_STATE_HOME="$ACCEPT_DIR/state"
pnpm diff-review config set claude_cmd="claude --model opus"
pnpm diff-review config
stat -f '%Lp %N' "$XDG_CONFIG_HOME/difit-wrapper" "$XDG_CONFIG_HOME/difit-wrapper/avandarlabs" "$XDG_CONFIG_HOME/difit-wrapper/avandarlabs/avandar" "$XDG_CONFIG_HOME/difit-wrapper/avandarlabs/avandar/dif.config.json"
test ! -e .difit && echo "no .difit"
```

Expected: `set claude_cmd = claude --model opus`; the list's first line is
`config file: <ACCEPT_DIR>/config/difit-wrapper/avandarlabs/avandar/dif.config.json`
and its `claude_cmd` row shows `claude --model opus`; `stat` prints `700`
three times and `600` for the file; `no .difit`.

Then launch the TUI headless with a stand-in LLM command (R11):

```sh
pnpm diff-review config set claude_cmd="echo dif-acceptance-llm"
tmux new-session -d -s m6b-acceptance -c "$PWD" -x 220 -y 60 "XDG_CONFIG_HOME='$XDG_CONFIG_HOME' XDG_STATE_HOME='$XDG_STATE_HOME' pnpm diff-review"
timeout 90 sh -c 'until tmux capture-pane -p -t m6b-acceptance | grep -q dif-acceptance-llm; do sleep 1; done'; echo "wait exit=$?"
tmux capture-pane -p -t m6b-acceptance -S -300 > "$ACCEPT_DIR/screen.txt"
grep -c 'dif-acceptance-llm' "$ACCEPT_DIR/screen.txt"
grep -c 'Legacy .difit' "$ACCEPT_DIR/screen.txt"
tmux send-keys -t m6b-acceptance n
tmux send-keys -t m6b-acceptance C-q
tmux kill-session -t m6b-acceptance 2>/dev/null || true
test ! -e .difit && echo "no .difit"
rm -rf "$ACCEPT_DIR"
unset XDG_CONFIG_HOME XDG_STATE_HOME
```

Expected: `wait exit=0`; the LLM pane shows `dif-acceptance-llm` followed by
the appended `--session-id` flag; the `Legacy .difit` count is `0`; `no .difit`.
If the harness blocks the waiting loop, wait with its own monitor tool on the
same `tmux capture-pane` condition. Save `screen.txt` under
`.temp/jpsyx-legacy-diff-review-retirement-m6/` before deleting
`$ACCEPT_DIR` if the coordinator wants the evidence kept.

- [ ] **Step 11: Clean tree.**

```sh
git status --short
git log --oneline cf5447e1f820e4994422474a5c03fc10b0336a74..HEAD
```

Expected: empty status, and the log lists the setup commit and the Task 1
to Task 5 commits (plus any formatter commit).

---

## Final review and finishing

help-me-pick: bug-hunting-and-code-review L2 (hours=1.5 cause=known material=familiar stakes=none verified=yes)

The original milestone controller owns this section and runs it in order
after Task 6 passes. Each review gets the base SHA, the spec and plan paths,
and the diff range only, never this plan's conclusions. Report the Super
Wrapper status checklist at the end of each phase.

- [ ] **Finish 1: Resolve loose ends.** Every task checkbox is done, Task 6
  evidence is recorded, and `git status --short` is empty.

- [ ] **Finish 2: Fresh Avandar code review.** Dispatch a fresh agent with no
  prior context to run `/avandar-code-review` across
  `git diff cf5447e1f820e4994422474a5c03fc10b0336a74...HEAD`. Its rules take
  precedence while it runs. It fixes every violation in files this branch
  changed and records, with a reason, any finding it declines on a protected
  path from Task 6 step 7. Then re-run Task 6 steps 1 to 9 and commit the
  fixes as `fix(difit-wrapper): address avandar code review findings` (use
  the scope of the files touched). Record each finding and its outcome.

- [ ] **Finish 3: Independent Superpowers final review.** After Finish 2's
  checks pass, dispatch an independent reviewer on Super Wrapper's fixed
  `final` route (Claude Code: `opus` at `xhigh`) to review the whole branch
  from base `cf5447e1f820e4994422474a5c03fc10b0336a74` against the spec.
  Route findings back through an implementer and both unit reviews
  (spec compliance, then code quality). Re-run Task 6 steps 1 to 9, commit as
  `fix(difit-wrapper): address final branch review findings`, and repeat the
  final review only after a Critical finding. Record findings and outcomes.

- [ ] **Finish 4: Independent walkthrough and PDF.** After Finish 3 settles
  and every fix is committed:

```sh
git rev-parse develop
python3 agent-skills/public-skills/review-protocol/tools/review_store.py --comparison develop resolve-dir --raw
command -v markdown-to-pdf
```

  `git rev-parse develop` must print the base SHA. If it does not, use the
  full base SHA as the comparison in place of `develop` everywhere in this
  step. Dispatch a fresh agent with no prior context to run `review-prep` in
  Prepare mode for that comparison (the full preparation: guide, summary,
  test plan, explainer threads, and, because none exists yet, the walkthrough
  and its PDF). Everything it writes stays in the XDG review directory that
  `resolve-dir` printed, including `walkthrough.md` and
  `pdfs/<pdfName>`. Then copy only the Markdown:

```sh
REVIEW_DIR="$(python3 agent-skills/public-skills/review-protocol/tools/review_store.py --comparison develop resolve-dir --raw)"
cp "$REVIEW_DIR/walkthrough.md" docs/code-walkthroughs/2026-12-07_m6-legacy-cleanup.md
grep -n "$(printf '\342\200\224')" docs/code-walkthroughs/2026-12-07_m6-legacy-cleanup.md
grep -n '/Users/' docs/code-walkthroughs/2026-12-07_m6-legacy-cleanup.md
grep -n 'walkthrough-assets/' docs/code-walkthroughs/2026-12-07_m6-legacy-cleanup.md
```

  `resolve-dir --raw` prints only the absolute review directory. The three
  greps must print nothing. An em
  dash or an absolute personal path goes back to the walkthrough agent for a
  regeneration in walkthrough mode, then a fresh copy. An image reference
  stays a known gap: leave the assets in XDG state, never commit them, and
  report the reference to the coordinator. Never copy the PDF.

- [ ] **Finish 5: Record the walkthrough and evidence.** In
  `docs/review-protocol-roadmap-status.md`, extend the M6 row's Artifacts
  cell with `, [Walkthrough](code-walkthroughs/2026-12-07_m6-legacy-cleanup.md)`
  and replace its Verification Evidence cell (the last `-`) with the
  observed results, in this shape (fill the counts from Task 6 and the
  reviews):

```markdown
M6b: `cargo fmt --check`, strict `clippy`, <N> Rust tests (`RUST_TEST_THREADS=1`) + live `web_shell_live`, `cargo build --release`, `run.sh` syntax and help, `review-skills` suite, `pnpm lint`, `pnpm type-check`, 30 `ShouldSkipCi` tests, agent sync checks, changed-files formatter, byte-identical fixture copies, `avandar-code-review`, independent final review, and independent `review-prep` walkthrough
```

  Leave Status and Integrated Revision for the coordinator (R7). Commit:

```sh
git add docs/code-walkthroughs/2026-12-07_m6-legacy-cleanup.md docs/review-protocol-roadmap-status.md
git commit -m "docs(review-protocol): add the M6b legacy cleanup code walkthrough"
```

- [ ] **Finish 6: Final state.**

```sh
git status --short
git diff --name-status cf5447e1f820e4994422474a5c03fc10b0336a74 -- docs/superpowers docs/code-walkthroughs
diff -r -x README.md agent-skills/public-skills/review-protocol/fixtures apps/difit-wrapper/tests/fixtures/review-protocol
git rev-parse HEAD
```

  Expected: empty status; the name-status lists only the spec, the plan, and
  `A	docs/code-walkthroughs/2026-12-07_m6-legacy-cleanup.md`; no fixture
  diff. Report to the coordinator: the spec, plan, and walkthrough paths, the
  XDG PDF path, the reviewed revision from `git rev-parse HEAD`, the Task 6
  and review evidence, decisions R1 to R13, and remaining issues, including
  the D5 Super Wrapper follow-up. Do not push, merge, or open a pull request.

## Acceptance criteria map

| Spec acceptance criterion | Proved by |
| --- | --- |
| No tracked file under the legacy skill folder, neither symlink tracked | Task 4 step 5, Task 6 step 6 |
| Config at `<config-root>/<repo-key>/dif.config.json`, M1 env rule and key, `0700` dirs, atomic `0600` file, list shows the path | Task 1 tests, Task 2 tests, Task 6 step 10 |
| Linked worktrees share one file | `linked_worktrees_without_origin_share_one_config_file` |
| No `.difit/` code path, no legacy notice | Task 3 gate, `a_legacy_repository_config_is_never_read_or_written`, Task 6 steps 5 and 10 |
| Both ignore entries kept with guard comments, both formatter lists exclude the fixture copies, CI tests use `review-prep` | Task 5 steps 5 and 6, Task 6 step 4 |
| Active docs and roadmap describe the new behavior and migration; history unchanged | Tasks 2, 3, 5 doc steps, Task 6 step 7 |
| Launcher, `DIFF_REVIEW_REVIEWER`, M1 package, M3 skills, guards, fixtures unchanged and passing | Task 6 steps 1, 2, 4, 7 |
| Nothing outside this worktree changed | Ground rules, Task 6 steps 7 and 10 (isolated XDG homes) |

## Known risks for the implementer

- A symlinked `difit-wrapper` directory under the config root is refused,
  because `ensure_secure_dir` opens each created level without following
  symlinks. The review state root behaves the same way. Do not work around
  it.
- `std::env::set_var` is unavailable (`unsafe_code = "forbid"`), so any test
  needing a different process environment spawns `CARGO_BIN_EXE_dif`.
- `dif config list` colors only when stderr is a terminal and `NO_COLOR` is
  unset. Tests that parse its stdout set `NO_COLOR=1` and capture stderr.
- After Task 4, `/diff-review` is gone from this worktree's skills. The
  walkthrough in Finish 4 uses `review-prep`.
