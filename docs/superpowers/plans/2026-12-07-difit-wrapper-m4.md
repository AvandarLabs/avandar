# difit Wrapper on the M1 Review Protocol (Milestone 4) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move `apps/difit-wrapper` off repo-local `.difit/` review state onto the M1 review protocol under `$XDG_STATE_HOME/ava-review/`, with a lock-safe two-way bridge between `threads.json` and difit, canonical `viewed.json`, strict v1 guide rendering, and M3 skill prompts.

**Architecture:** A new viewer-agnostic `protocol` module reimplements M1 addressing, the lock and atomic-write contract, closed v1 models, and validation in safe Rust. A `viewer_state` module owns `<reviewDir>/.difit-wrapper/`. A `bridge` module runs a canonical three-way reconciler (base, difit, `threads.json`) each poller tick over `POST /api/comments`. GitHub content, queues, held ids, LLM session ids, and runtime metadata stay private. The web shell serves viewed state, strict guide badges, thread metadata, and the walkthrough from canonical files.

**Tech Stack:** Rust 2024 (`cargo`, `rustfmt`, `clippy` pedantic and nursery as errors), `serde`/`serde_json`, `ureq`, `tiny_http`, `uuid`, new `sha2` 0.10, difit 5.0.8 (Node, live tests only), vanilla JS fragments embedded with `include_str!`, POSIX `sh`.

**Design Spec:** `docs/superpowers/specs/2026-12-07-difit-wrapper-m4-design.md` (approved; do not edit it).

**Base commit:** `ae44e2cb5c9d0da340800f7d84cd78fba37789e9` on `feat/difit-wrapper-m4`.

---

## Global constraints

- **Scope:** Change only `apps/difit-wrapper/**`, this plan, the approved spec (commit it unchanged), and the walkthrough at `docs/code-walkthroughs/2026-12-07_m4-difit-wrapper.md`. Never change `agent-skills/**` (protocol package, legacy `diff-review`, M3 skills, tests), `ava-review.nvim`, `.github/workflows/**`, root config, or another worktree.
- **Bidirectional decoupling:** No file under `apps/difit-wrapper/` may name `agent-skills/` or the protocol package path, and nothing under `agent-skills/` may change. `tests/decoupling_guard.rs` stays byte-identical and green. The fixture copy is made by a command in this plan, and its README describes the copies without a path.
- **House rules:** `#![forbid(unsafe_code)]` stays (`[lints.rust] unsafe_code = "forbid"`), so never call `std::env::set_var` or `remove_var` (they are `unsafe` in Rust 2024). Every Rust file stays under 400 lines, every function at or under 45 lines. Split a growing test module into a sibling `*_tests.rs` file loaded with `#[cfg(test)] #[path = "..._tests.rs"] mod tests;`, the pattern `src/github/` already uses. Every exported item gets a `///` doc comment.
- **Clippy:** `cargo clippy --all-targets -- -D warnings` runs pedantic and nursery lints as errors. Follow the crate's existing patterns: `#[must_use]` on value-returning public functions, `const fn` where the compiler allows it, generic `S: BuildHasher` on public functions that take a `HashSet`, and a narrowly scoped `#[allow(...)]` with a one-line reason only where a serde `with` signature forces a lint (for example `clippy::ref_option` on `tri::serialize`). Code blocks in this plan are the intended behavior; adjust only what clippy or the compiler requires without changing behavior or names.
- **Red/green TDD:** Every task writes its test first, runs the focused command, and confirms the stated failure (a compile error naming the missing item, or an assertion) before writing production code.
- **Writing:** No em dashes anywhere (code, comments, docs, commit messages). Use periods, colons, or hyphens. Comments describe the code as it is, never this plan or its task numbers.
- **Remote and data safety:** Never push, merge, open a PR, run any Supabase command, or call GitHub from tests. Tests that need `git` or `difit` skip, never fail, when the tool is absent, matching `tests/difit_roundtrip.rs` today.
- **Commits:** The user's standing rules allow local commits in this worktree. Each task ends with one Conventional Commit on `feat/difit-wrapper-m4` with co-author attribution only when it accurately reflects who contributed to that commit. If the executing session is not authorized to commit, skip every commit step, leave the changes in the working tree, and review the uncommitted diff instead.
- **No helper scope creep:** Only implement what each task names. Follow-up ideas go in the final report, not in code.

## Commands

Run every Rust command from `apps/difit-wrapper/`.

| Purpose | Command |
| --- | --- |
| Focused test (exits 0 on the untouched baseline even when the filter matches nothing) | `cargo test <filter>` |
| Full test | `cargo test` |
| Strict lint | `cargo fmt --check && cargo clippy --all-targets -- -D warnings` |
| Release build | `cargo build --release` |

Never run two `cargo` builds or test runs at once in this worktree. `difit` 5.0.8 is on `PATH` locally (`difit --version`), so live tests run here and skip in CI.

## Test rationale

The risky behaviors and the tests that pin them:

| Risk | Why it matters | Tests |
| --- | --- | --- |
| Stale difit POST versions | `POST /api/comments` with a stale `baseVersion` merges by id and never deletes, so a removal pushed while the browser saves is silently dropped. | `bridge::sync` `stale_base_version_drops_a_removal_until_the_next_tick` (fake difit that merges exactly like difit 5.0.8) and the live `a_stale_push_keeps_the_browser_save_and_retries_the_removal` in `tests/difit_bridge_live.rs`. Base only advances on agreement (`bridge::base` tests). |
| Concurrent external mutations | Skills, `ava-review.nvim`, and other viewers write `threads.json` and `viewed.json` under the same lock. A lost write loses a human comment. | Multi-process `tests/protocol_lock.rs` (N writers, K appends each, N times K threads), `bridge::write` `an_external_write_between_read_and_lock_is_kept`, live `an_external_write_reaches_difit_while_a_browser_save_is_kept` (store write and raw atomic replace), and viewed dismissal re-check under the lock. |
| Session reset | A new difit comment session (HEAD or base moved, Refresh diff, restart) starts empty at version 0. Read as data, it looks like mass deletion. | `bridge::seed` detection tests, `bridge::sync` `a_new_session_is_reseeded_not_read_as_deletion`, the poller skipping the GitHub pass on a seed tick, and the live `a_restarted_difit_is_reseeded_from_threads_json`. |
| PR-private isolation | PR comments must never reach `threads.json`, the dispatcher, or skills, yet must survive a relaunch. | `bridge::view` hides registry ids, `bridge::sync` `pr_comments_never_reach_threads_json`, `github::content` snapshot-to-content tests, projection of local replies, dispatcher tests from canonical state, `tests/launch_files.rs` (private files only under `.difit-wrapper/`, mode `0600`, nothing under `.difit/`). |
| Offline viewed reconciliation | Viewed toggles made offline must reach GitHub once online without GitHub overwriting newer local intent. | `github::sync_viewed` pure tests (queued skip, pull writes per state, promote, external enqueue, `DISMISSED` never pushed), rewritten `sync_offline_tests` viewed cases, and `web::viewed_routes` enqueue rules (no-PR versus unknown PR). |

Conformance coverage: every `paths.json` vector, every valid and invalid schema fixture (with its expected diagnostic substring), byte-for-byte round trips of every valid fixture, and the final byte-for-byte `diff -r` of the fixture copies.

## File structure

```text
apps/difit-wrapper/
├── Cargo.toml                         Modify: add sha2 = "0.10" (Task 18)
├── Cargo.lock                         Modify: lock refresh for sha2
├── AGENTS.md, README.md, docs/*.md    Modify: docs contract (Task 22, plus per-task docs)
├── src/
│   ├── lib.rs                         Modify: add protocol, viewer_state, bridge, ports; drop paths, slug
│   ├── ports.rs                       Create: FNV-1a port derivation from repo/branch/scope keys
│   ├── paths.rs, slug.rs              Delete (cutover)
│   ├── config.rs                      Modify: inline the unchanged .difit/dif.config.json location
│   ├── comparison.rs                  Modify: drop the legacy scope_slug rule
│   ├── git.rs                         Modify: M1 default comparison, trimmed argument, RefProbe
│   ├── git_watcher.rs                 Modify: expose a cloneable SignatureSource
│   ├── session.rs                     Modify: orientation prompt without invocation syntax
│   ├── protocol/
│   │   ├── mod.rs                     Create
│   │   ├── addressing.rs              Create: slugify, FNV, safe paths, keys, XDG root, ReviewPaths
│   │   ├── origin.rs                  Create: origin URL parsing
│   │   ├── git_inputs.rs              Create: git probes with GIT_* cleared
│   │   ├── timestamp.rs               Create: UTC Z formatting, RFC 3339 check
│   │   ├── tri.rs                     Create: absent / null / value fields
│   │   ├── json_format.rs             Create: 2-space JSON plus trailing newline
│   │   ├── fs_secure.rs               Create: 0700 dirs, 0600 create_new, atomic replace
│   │   ├── lock.rs                    Create: <stem>.lock acquire/retry/stale/release
│   │   ├── validate/{mod,threads,viewed,guide}.rs  Create: v1 invariants, fixture diagnostics
│   │   ├── threads.rs                 Create: closed v1 thread model
│   │   ├── viewed.rs                  Create: closed v1 viewed model (ordered map)
│   │   ├── viewed_ops.rs              Create: SHA-256 hashing and dismissal (Task 18)
│   │   ├── guide.rs                   Create: closed v1 guide model
│   │   └── store.rs (+ store_tests.rs)  Create: version-gated reads, locked RMW writes
│   ├── viewer_state/
│   │   ├── mod.rs, paths.rs           Create: <reviewDir>/.difit-wrapper/ layout
│   │   ├── storage.rs                 Create: directory preparation and disabled mode
│   │   ├── runtime.rs                 Create: session.json runtime metadata
│   │   ├── llm_session.rs             Create: claude-session / codex-session ids
│   │   ├── held.rs                    Move from src/inject/held.rs
│   │   └── legacy.rs                  Create: one-line legacy transcript notice
│   ├── bridge/
│   │   ├── mod.rs                     Create
│   │   ├── difit_shape.rs             Create: raw difit snapshot helpers
│   │   ├── difit_api.rs               Create: DifitComments trait + HTTP implementation
│   │   ├── anchors.rs                 Create: file/diff placement from /api/diff
│   │   ├── projection.rs              Create: canonical -> difit thread JSON
│   │   ├── adopt.rs                   Create: difit -> canonical entities
│   │   ├── view.rs                    Create: the three reconcile views
│   │   ├── reconcile.rs (+ reconcile_messages.rs, reconcile_tests.rs)  Create: the plan
│   │   ├── apply.rs                   Create: apply canonical changes, find invalid ones
│   │   ├── base.rs                    Create: per-entity base advancement
│   │   ├── seed.rs                    Create: new-session detection and seed list
│   │   ├── canonical.rs               Create: stat-gated threads.json cache, read-only mode
│   │   ├── placement.rs               Create: cached placement per diff signature
│   │   ├── write.rs                   Create: locked RMW of planned changes
│   │   ├── live.rs                    Create: state shared with the shell and TUI
│   │   └── sync.rs (+ sync_tests.rs)  Create: per-tick driver
│   ├── difit/
│   │   ├── mod.rs                     Modify: drop importer, transcript
│   │   ├── imports.rs                 Modify: keep Snapshot types and reviewer_name only
│   │   ├── importer.rs, transcript.rs Delete (cutover)
│   │   ├── server.rs                  Modify: no --comment seeding
│   │   └── poller.rs                  Modify: bridge seed/tick, GitHub pass, content refresh
│   ├── github/
│   │   ├── content.rs                 Create: private PR comment content
│   │   ├── registry.rs                Modify: version, content, 0600 writes, corrupt move-aside
│   │   ├── session.rs, pull.rs        Modify: retire viewed events
│   │   ├── sync.rs, sync_pull.rs      Modify: viewed target, canonical viewed pull
│   │   └── sync_viewed.rs (+ sync_viewed_tests.rs)  Create: pending-local, pull, promote
│   ├── inject/
│   │   ├── dispatch.rs, dispatcher.rs Modify: candidates from threads.json
│   │   ├── prompt.rs                  Modify: per-agent M3 prompts
│   │   └── held.rs                    Delete (moved)
│   ├── tui/
│   │   ├── control.rs, session_meta.rs  Delete (cutover)
│   │   ├── mod.rs, app/*.rs, startup/*.rs  Modify: ReviewStorage, readiness, logs, prompts
│   │   ├── palette.rs                 Modify: "Critique the diff"
│   │   └── start_review/*.rs          Modify: Prepare / Critique / Not now
│   └── web/
│       ├── mod.rs, server.rs, router.rs (+ router_tests.rs), shell_routes.rs, meta.rs  Modify
│       ├── groups.rs                  Modify: strict v1 guide roster and filters
│       ├── groups_json.rs             Create: /__wrap/groups.json with live badges
│       ├── threads_meta.rs            Create: /__wrap/threads-meta.json
│       ├── walkthrough.rs             Create: /__wrap/walkthrough
│       ├── viewed_routes.rs           Create: GET /__wrap/viewed.json, POST /__wrap/viewed
│       ├── github_routes.rs           Modify: retire /__wrap/github/viewed
│       └── frontend/
│           ├── inject/viewed.js       Modify: apply canonical viewed state
│           ├── inject/destinations.js Modify: PR-only reply boxes in PR threads
│           ├── inject/badges.js       Create: category / severity / outdated thread badges
│           ├── shell.html, shell.css  Modify: walkthrough link, notices, badges
│           └── shell/{shell,data,render,helpers,github,boot,tips,chrome}.js, shell/viewed.js (Create)  Modify
└── tests/
    ├── fixtures/review-protocol/      Create: byte copies + README.md
    ├── support/mod.rs                 Create: shared test helpers
    ├── protocol_conformance.rs        Create: addressing and schema fixtures
    ├── protocol_git_addressing.rs     Create: git-backed addressing
    ├── protocol_lock.rs               Create: lock and multi-process writers
    ├── difit_bridge_live.rs           Create: real difit bridge tests (skip without difit)
    ├── launch_files.rs                Create: no .difit writes, private modes
    ├── difit_roundtrip.rs             Delete (transcript retired)
    ├── web_shell.rs, web_shell_live.rs  Modify: ShellConfig
    └── decoupling_guard.rs            Unchanged
```

The spec's module map names `validate_*.rs`; this plan places them under `protocol/validate/` and adds the helper files above (`origin.rs`, `canonical.rs`, `placement.rs`, `write.rs`, `live.rs`, `difit_api.rs`, `viewed_ops.rs`, `groups_json.rs`, `threads_meta.rs`, `inject/badges.js`, `shell/viewed.js`) only to keep each file under 400 lines with one responsibility. Responsibilities match the spec.

---
### Task 1: Fixture copies and protocol addressing primitives

help-me-pick: implement L2 (hours=1.5 cause=known material=familiar stakes=published verified=yes)

**Files:**
- Create: `apps/difit-wrapper/tests/fixtures/review-protocol/**` (byte copies) and `apps/difit-wrapper/tests/fixtures/review-protocol/README.md`
- Create: `apps/difit-wrapper/src/protocol/mod.rs`, `apps/difit-wrapper/src/protocol/addressing.rs`, `apps/difit-wrapper/src/protocol/origin.rs`
- Modify: `apps/difit-wrapper/src/lib.rs`
- Test: `apps/difit-wrapper/tests/protocol_conformance.rs`

Nothing in the app uses the new module yet.

- [ ] **Step 1: Commit the approved spec and this plan**

From the repository root:

```bash
git add docs/superpowers/specs/2026-12-07-difit-wrapper-m4-design.md docs/superpowers/plans/2026-12-07-difit-wrapper-m4.md
git commit -m "docs(difit-wrapper): add the M4 design spec and implementation plan"
```

Expected: one commit with exactly those two files. Never edit the spec afterwards.

- [ ] **Step 2: Copy the conformance fixtures byte for byte**

From the repository root:

```bash
mkdir -p apps/difit-wrapper/tests/fixtures/review-protocol
cp -R agent-skills/public-skills/review-protocol/fixtures/. apps/difit-wrapper/tests/fixtures/review-protocol/
```

Create `apps/difit-wrapper/tests/fixtures/review-protocol/README.md`:

```markdown
# Review protocol v1 conformance fixtures

Byte-for-byte copies of the review protocol v1 conformance fixtures:
`paths.json`, `invalid_expectations.json`, and every valid and invalid
`threads`, `viewed`, and `guide` document. `dif` tests its addressing,
validation, and serialization against them.

Never edit these files by hand. When the protocol fixtures change, copy them
again and run the byte-for-byte comparison in the M4 plan's final
verification.
```

- [ ] **Step 3: Confirm the copy is exact and the guard still passes**

Run from the repository root:

```bash
diff -r -x README.md agent-skills/public-skills/review-protocol/fixtures apps/difit-wrapper/tests/fixtures/review-protocol
```

Expected: no output, exit 0.

Run: `cd apps/difit-wrapper && cargo test --test decoupling_guard`

Expected: `test result: ok. 2 passed`. If it fails, a fixture or the README names a forbidden pattern; fix the README wording, never the fixtures.

- [ ] **Step 4: Write the failing conformance test**

Create `apps/difit-wrapper/tests/protocol_conformance.rs`:

```rust
//! Review protocol v1 conformance against the app-local fixture copies:
//! addressing vectors here, schema documents in later sections.

use std::path::{Path, PathBuf};

use dif::protocol::addressing::{
    AddressInputs, create_review_paths_from_inputs, parse_origin_owner_repo, slugify,
};
use serde_json::Value;

fn fixtures() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/review-protocol")
}

fn read_json(relative: &str) -> Value {
    let text = std::fs::read_to_string(fixtures().join(relative)).expect("fixture readable");
    serde_json::from_str(&text).expect("fixture is JSON")
}

fn text<'a>(case: &'a Value, key: &str) -> &'a str {
    case[key].as_str().unwrap_or_else(|| panic!("{key} missing in {case}"))
}

#[test]
fn slugify_matches_every_vector() {
    for case in read_json("paths.json")["slugifyCases"].as_array().unwrap() {
        let max_len = usize::try_from(case["maxLen"].as_u64().unwrap()).unwrap();
        let actual = slugify(text(case, "input"), max_len, text(case, "fallback"));
        assert_eq!(actual, text(case, "expected"), "{case}");
    }
}

#[test]
fn origin_parsing_matches_every_vector() {
    for case in read_json("paths.json")["originUrlCases"].as_array().unwrap() {
        let expected = case["expected"].as_array().map(|pair| {
            (
                pair[0].as_str().unwrap().to_owned(),
                pair[1].as_str().unwrap().to_owned(),
            )
        });
        assert_eq!(parse_origin_owner_repo(text(case, "url")), expected, "{case}");
    }
}

#[test]
fn review_paths_match_every_vector() {
    for case in read_json("paths.json")["reviewPathCases"].as_array().unwrap() {
        let home = PathBuf::from(text(case, "home"));
        let common_git_dir = PathBuf::from(text(case, "commonGitDir"));
        let paths = create_review_paths_from_inputs(&AddressInputs {
            xdg_state_home: case["xdgStateHome"].as_str(),
            home: &home,
            origin_url: case["originUrl"].as_str(),
            common_git_dir: &common_git_dir,
            branch: text(case, "branch"),
            comparison: text(case, "comparison"),
        })
        .expect("valid inputs");
        let name = text(case, "name");
        assert_eq!(paths.repo_key, text(case, "expectedRepoKey"), "{name}");
        assert_eq!(paths.branch_key, text(case, "expectedBranchKey"), "{name}");
        assert_eq!(paths.scope_key, text(case, "expectedScopeKey"), "{name}");
        assert_eq!(paths.scope_slug, text(case, "expectedScopeSlug"), "{name}");
        assert_eq!(paths.pdf_name, text(case, "expectedPdfName"), "{name}");
        assert_eq!(
            paths.review_dir,
            PathBuf::from(text(case, "expectedReviewDir")),
            "{name}"
        );
    }
}
```

- [ ] **Step 5: Run it and watch it fail**

Run: `cd apps/difit-wrapper && cargo test --test protocol_conformance`

Expected: FAIL to compile with `error[E0432]: unresolved import `dif::protocol``.

- [ ] **Step 6: Add the module skeleton**

Create `apps/difit-wrapper/src/protocol/mod.rs`:

```rust
//! The review protocol v1, implemented for `dif` and free of any difit or
//! GitHub knowledge: addressing, the lock and atomic-write contract, the
//! closed v1 models, and their validation.

pub mod addressing;
pub mod origin;
```

In `apps/difit-wrapper/src/lib.rs`, add `pub mod protocol;` between `pub mod pty_pane;` and `pub mod session;` (keep the list alphabetical), and add this line to the crate doc list:

```rust
//!   - [`protocol`]: review protocol v1 addressing, storage, and validation.
```

- [ ] **Step 7: Implement origin URL parsing**

Create `apps/difit-wrapper/src/protocol/origin.rs`:

```rust
//! Parsing `(owner, repo)` out of a git `origin` URL: the SCP-like SSH form
//! (`[user@]host:owner/repo[.git][/]`) and the URL form
//! (`(ssh|https|http|git)://[user@]host[:port]/owner/repo[.git][/]`).

const URL_SCHEMES: [&str; 4] = ["ssh://", "https://", "http://", "git://"];

/// The lowercased `(owner, repo)` pair an `origin` URL names, or `None` when
/// it does not name exactly two safe path segments.
#[must_use]
pub fn parse_origin_owner_repo(origin_url: &str) -> Option<(String, String)> {
    let trimmed = origin_url.trim();
    if trimmed.is_empty() {
        return None;
    }
    let raw_path = url_form_path(trimmed).or_else(|| scp_form_path(trimmed))?;
    owner_repo_from_path(raw_path)
}

fn url_form_path(url: &str) -> Option<&str> {
    let rest = URL_SCHEMES
        .iter()
        .find_map(|scheme| url.strip_prefix(scheme))?;
    let (authority, path) = rest.split_once('/')?;
    let authority_ok = after_user(authority).is_some_and(is_host_port) || is_host_port(authority);
    (authority_ok && !path.is_empty() && !path.contains('\n')).then_some(path)
}

fn scp_form_path(url: &str) -> Option<&str> {
    let (user_host, path) = url.split_once(':')?;
    let host_ok = after_user(user_host).is_some_and(is_host) || is_host(user_host);
    let first = path.chars().next()?;
    let path_ok = first != '/' && !first.is_whitespace() && !path.contains('\n');
    (host_ok && path_ok).then_some(path)
}

/// The text after a non-empty, whitespace-free `user@` prefix.
fn after_user(text: &str) -> Option<&str> {
    let (user, host) = text.split_once('@')?;
    (!user.is_empty() && !user.chars().any(char::is_whitespace)).then_some(host)
}

fn is_host(host: &str) -> bool {
    !host.is_empty() && !host.contains('/') && !host.chars().any(char::is_whitespace)
}

fn is_host_port(text: &str) -> bool {
    match text.split_once(':') {
        None => is_host(text),
        Some((host, port)) => {
            is_host(host) && !port.is_empty() && port.bytes().all(|byte| byte.is_ascii_digit())
        }
    }
}

fn owner_repo_from_path(raw_path: &str) -> Option<(String, String)> {
    let without_slash = raw_path.strip_suffix('/').unwrap_or(raw_path);
    let without_git = strip_git_suffix(without_slash);
    let (owner, repo) = without_git.split_once('/')?;
    if !is_valid_segment(owner) || !is_valid_segment(repo) {
        return None;
    }
    Some((owner.to_ascii_lowercase(), repo.to_ascii_lowercase()))
}

fn strip_git_suffix(path: &str) -> &str {
    let cut = path.len().saturating_sub(4);
    match path.get(cut..) {
        Some(suffix) if path.len() >= 4 && suffix.eq_ignore_ascii_case(".git") => &path[..cut],
        _ => path,
    }
}

fn is_valid_segment(segment: &str) -> bool {
    !matches!(segment, "" | "." | "..")
        && !segment.contains(['/', '\\'])
        && segment.bytes().all(|byte| (33..=126).contains(&byte))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_a_third_segment_and_backslashes() {
        assert_eq!(parse_origin_owner_repo("git@host:a/b/c.git"), None);
        assert_eq!(parse_origin_owner_repo("https://host/a\\b/c"), None);
    }

    #[test]
    fn rejects_a_non_numeric_port() {
        assert_eq!(parse_origin_owner_repo("ssh://git@host:22x/a/b"), None);
    }

    #[test]
    fn strips_only_one_trailing_slash_then_one_git_suffix() {
        assert_eq!(
            parse_origin_owner_repo("https://host/Owner/Repo.git/"),
            Some(("owner".to_owned(), "repo".to_owned()))
        );
        assert_eq!(parse_origin_owner_repo("https://host/owner/repo//"), None);
    }
}
```

- [ ] **Step 8: Implement addressing**

Create `apps/difit-wrapper/src/protocol/addressing.rs`:

```rust
//! Review protocol v1 addressing: the slugs, hashes, and keys every review
//! tool derives for one repository, branch, and comparison, and the review
//! directory they name. Pure; the git probes live in `git_inputs`.

use std::path::{Path, PathBuf};

use anyhow::{Result, bail};

pub use super::origin::parse_origin_owner_repo;

/// The directory under the XDG state root that holds every review.
pub const APP_NAMESPACE: &str = "ava-review";

const FNV_OFFSET_BASIS: u32 = 0x811c_9dc5;
const FNV_PRIME: u32 = 0x0100_0193;

/// 32-bit FNV-1a over `bytes` with wrapping arithmetic.
#[must_use]
pub fn fnv1a_32(bytes: &[u8]) -> u32 {
    bytes.iter().fold(FNV_OFFSET_BASIS, |hash, byte| {
        (hash ^ u32::from(*byte)).wrapping_mul(FNV_PRIME)
    })
}

/// [`fnv1a_32`] as eight lowercase, zero-padded hex digits.
#[must_use]
pub fn fnv1a_32_hex(bytes: &[u8]) -> String {
    format!("{:08x}", fnv1a_32(bytes))
}

/// Fold ASCII `A`-`Z` to lowercase, keep ASCII alphanumerics, collapse every
/// other run into one dash (never leading), trim trailing dashes, truncate to
/// `max_len` bytes, trim dashes the cut exposed, and fall back when empty.
#[must_use]
pub fn slugify(value: &str, max_len: usize, fallback: &str) -> String {
    let mut slug = String::with_capacity(value.len());
    let mut previous_was_dash = false;
    for character in value.chars() {
        let folded = character.to_ascii_lowercase();
        if folded.is_ascii_lowercase() || folded.is_ascii_digit() {
            slug.push(folded);
            previous_was_dash = false;
        } else if !previous_was_dash && !slug.is_empty() {
            slug.push('-');
            previous_was_dash = true;
        }
    }
    let trimmed = slug.trim_end_matches('-');
    let truncated = if trimmed.len() > max_len {
        trimmed[..max_len].trim_end_matches('-')
    } else {
        trimmed
    };
    if truncated.is_empty() {
        fallback.to_owned()
    } else {
        truncated.to_owned()
    }
}

/// Whether `path` is a safe, non-empty POSIX repo-relative path: no `\`, NUL,
/// CR, LF, leading or trailing `/`, empty segment, `.`, `..`, or `.git`.
#[must_use]
pub fn is_safe_repo_path(path: &str) -> bool {
    if path.is_empty() || path.starts_with('/') || path.ends_with('/') {
        return false;
    }
    if path.contains(['\\', '\0', '\r', '\n']) {
        return false;
    }
    path.split('/').all(|segment| {
        !matches!(segment, "" | "." | "..") && !segment.eq_ignore_ascii_case(".git")
    })
}

/// `<XDG_STATE_HOME>/ava-review` when the variable is set and absolute, else
/// `<home>/.local/state/ava-review`.
#[must_use]
pub fn resolve_xdg_state_root(xdg_state_home: Option<&str>, home: &Path) -> PathBuf {
    match xdg_state_home {
        Some(value) if !value.is_empty() && Path::new(value).is_absolute() => {
            Path::new(value).join(APP_NAMESPACE)
        }
        _ => home.join(".local").join("state").join(APP_NAMESPACE),
    }
}

/// `<owner>/<repo>` from `origin`, else `_local/<slug>-<hash>` of the
/// canonical common git directory.
#[must_use]
pub fn build_repo_key(origin_url: Option<&str>, common_git_dir: &Path) -> String {
    if let Some((owner, repo)) = origin_url.and_then(parse_origin_owner_repo) {
        return format!("{owner}/{repo}");
    }
    let own_name = file_name_text(common_git_dir);
    let parent_name = common_git_dir
        .parent()
        .map(file_name_text)
        .unwrap_or_default();
    let dir_name = if own_name == ".git" && !parent_name.is_empty() {
        parent_name
    } else {
        own_name
    };
    let dir_slug = slugify(&dir_name, 32, "repo");
    let root_hash = fnv1a_32_hex(common_git_dir.to_string_lossy().as_bytes());
    format!("_local/{dir_slug}-{root_hash}")
}

fn file_name_text(path: &Path) -> String {
    path.file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_default()
}

/// `(branch_slug, branch_key)` for `branch`.
#[must_use]
pub fn build_branch_key(branch: &str) -> (String, String) {
    let branch_slug = slugify(branch, 40, "branch");
    let branch_key = format!("{branch_slug}-{}", fnv1a_32_hex(branch.as_bytes()));
    (branch_slug, branch_key)
}

/// The canonical comparison and its scope slug and key.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ScopeParts {
    /// The trimmed comparison (`.`, `working`, `staged`, or a base ref).
    pub comparison: String,
    /// `dot`, `working`, `staged`, or `at-<slug>`.
    pub scope_slug: String,
    /// The review directory's scope component.
    pub scope_key: String,
}

/// The scope parts for `comparison`, or `None` when it trims to empty.
#[must_use]
pub fn build_scope_parts(comparison: &str) -> Option<ScopeParts> {
    let canonical = comparison.trim();
    let (scope_slug, scope_key) = match canonical {
        "" => return None,
        "." => ("dot".to_owned(), "dot".to_owned()),
        "working" | "staged" => (canonical.to_owned(), canonical.to_owned()),
        base_ref => {
            let slug = format!("at-{}", slugify(base_ref, 37, "diff"));
            let key = format!("{slug}-{}", fnv1a_32_hex(base_ref.as_bytes()));
            (slug, key)
        }
    };
    Some(ScopeParts {
        comparison: canonical.to_owned(),
        scope_slug,
        scope_key,
    })
}

/// Everything addressing needs, already resolved from git and the environment.
#[derive(Debug, Clone, Copy)]
pub struct AddressInputs<'a> {
    /// The raw `XDG_STATE_HOME` value, if set.
    pub xdg_state_home: Option<&'a str>,
    /// The user's home directory.
    pub home: &'a Path,
    /// `git remote get-url origin`, if any.
    pub origin_url: Option<&'a str>,
    /// The canonical common git directory.
    pub common_git_dir: &'a Path,
    /// The branch name (or `detached-…`).
    pub branch: &'a str,
    /// The comparison argument (trimmed here).
    pub comparison: &'a str,
}

/// One review's directory and keys, field for field what the protocol's
/// `resolve-dir` reports, plus the state root and branch slug.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReviewPaths {
    /// `<XDG_STATE_HOME>/ava-review` or its home fallback.
    pub xdg_state_root: PathBuf,
    /// `<root>/<repo-key>/<branch-key>/<scope-key>`.
    pub review_dir: PathBuf,
    /// `<owner>/<repo>` or `_local/<slug>-<hash>`.
    pub repo_key: String,
    /// `<branch-slug>-<hash>`.
    pub branch_key: String,
    /// `dot`, `working`, `staged`, or `at-<slug>-<hash>`.
    pub scope_key: String,
    /// The branch name.
    pub branch: String,
    /// The branch slug (40 bytes at most).
    pub branch_slug: String,
    /// The canonical comparison.
    pub comparison: String,
    /// The scope slug.
    pub scope_slug: String,
    /// `<branch-slug>--<scope-slug>-walkthrough.pdf`.
    pub pdf_name: String,
}

impl ReviewPaths {
    /// `threads.json`.
    #[must_use]
    pub fn threads_json(&self) -> PathBuf {
        self.review_dir.join("threads.json")
    }
    /// `viewed.json`.
    #[must_use]
    pub fn viewed_json(&self) -> PathBuf {
        self.review_dir.join("viewed.json")
    }
    /// `guide.json`.
    #[must_use]
    pub fn guide_json(&self) -> PathBuf {
        self.review_dir.join("guide.json")
    }
    /// `guide.md`.
    #[must_use]
    pub fn guide_md(&self) -> PathBuf {
        self.review_dir.join("guide.md")
    }
    /// `summary.md`.
    #[must_use]
    pub fn summary_md(&self) -> PathBuf {
        self.review_dir.join("summary.md")
    }
    /// `test-plan.md`.
    #[must_use]
    pub fn test_plan_md(&self) -> PathBuf {
        self.review_dir.join("test-plan.md")
    }
    /// `walkthrough.md`.
    #[must_use]
    pub fn walkthrough_md(&self) -> PathBuf {
        self.review_dir.join("walkthrough.md")
    }
    /// `pdfs/<pdfName>`.
    #[must_use]
    pub fn walkthrough_pdf(&self) -> PathBuf {
        self.review_dir.join("pdfs").join(&self.pdf_name)
    }
}

/// Build [`ReviewPaths`] from resolved inputs. Fails only when the
/// comparison trims to empty.
pub fn create_review_paths_from_inputs(inputs: &AddressInputs<'_>) -> Result<ReviewPaths> {
    let Some(scope) = build_scope_parts(inputs.comparison) else {
        bail!("Comparison scope must not be empty.");
    };
    let xdg_state_root = resolve_xdg_state_root(inputs.xdg_state_home, inputs.home);
    let repo_key = build_repo_key(inputs.origin_url, inputs.common_git_dir);
    let (branch_slug, branch_key) = build_branch_key(inputs.branch);
    let review_dir = xdg_state_root
        .join(&repo_key)
        .join(&branch_key)
        .join(&scope.scope_key);
    Ok(ReviewPaths {
        pdf_name: format!("{branch_slug}--{}-walkthrough.pdf", scope.scope_slug),
        xdg_state_root,
        review_dir,
        repo_key,
        branch_key,
        scope_key: scope.scope_key,
        branch: inputs.branch.to_owned(),
        branch_slug,
        comparison: scope.comparison,
        scope_slug: scope.scope_slug,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fnv_of_nothing_is_the_offset_basis() {
        assert_eq!(fnv1a_32_hex(b""), "811c9dc5");
    }

    #[test]
    fn slugify_folds_only_ascii_letters() {
        // A non-ASCII capital is a separator, never a folded letter.
        assert_eq!(slugify("\u{130}stanbul", 40, "x"), "stanbul");
        assert_eq!(slugify("a\u{130}b", 40, "x"), "a-b");
    }

    #[test]
    fn slugify_trims_a_dash_the_truncation_exposed() {
        assert_eq!(slugify("ab-cd", 3, "x"), "ab");
    }

    #[test]
    fn scope_parts_trim_and_reject_empty() {
        let parts = build_scope_parts("  develop ").unwrap();
        assert_eq!(parts.comparison, "develop");
        assert_eq!(parts.scope_key, "at-develop-a942e91a");
        assert_eq!(build_scope_parts("   "), None);
        assert_eq!(build_scope_parts(".").unwrap().scope_key, "dot");
    }

    #[test]
    fn safe_paths_reject_every_unsafe_form() {
        assert!(is_safe_repo_path("src/a.rs"));
        for unsafe_path in ["", "/a", "a/", "a//b", "./a", "a/../b", ".git/x", "a/.GIT", "a\\b", "a\nb"] {
            assert!(!is_safe_repo_path(unsafe_path), "{unsafe_path:?}");
        }
    }

    #[test]
    fn relative_xdg_falls_back_to_home() {
        assert_eq!(
            resolve_xdg_state_root(Some("rel"), Path::new("/h")),
            PathBuf::from("/h/.local/state/ava-review")
        );
        assert_eq!(
            resolve_xdg_state_root(Some("/x"), Path::new("/h")),
            PathBuf::from("/x/ava-review")
        );
    }
}
```

Add `pub mod origin;` stays in `mod.rs` (Step 6).

- [ ] **Step 9: Run the tests and watch them pass**

Run: `cd apps/difit-wrapper && cargo test --test protocol_conformance && cargo test protocol::`

Expected: `test result: ok. 3 passed` for the conformance binary, and the new `protocol::addressing` and `protocol::origin` unit tests pass.

- [ ] **Step 10: Lint and the full suite**

Run: `cd apps/difit-wrapper && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test`

Expected: all exit 0. `dead_code` does not fire because the items are `pub` in a `pub mod`.

- [ ] **Step 11: Commit**

```bash
git add apps/difit-wrapper/tests/fixtures/review-protocol apps/difit-wrapper/tests/protocol_conformance.rs apps/difit-wrapper/src/protocol apps/difit-wrapper/src/lib.rs
git commit -m "feat(difit-wrapper): add review protocol v1 addressing and fixture copies"
```

---

### Task 2: Git-backed addressing inputs and M1 comparison defaults

help-me-pick: implement L2 (hours=1.5 cause=known material=familiar stakes=published verified=yes)

**Files:**
- Create: `apps/difit-wrapper/src/protocol/git_inputs.rs`
- Modify: `apps/difit-wrapper/src/protocol/mod.rs`, `apps/difit-wrapper/src/git.rs`, `apps/difit-wrapper/src/tui/startup/mod.rs` (one call site)
- Test: `apps/difit-wrapper/tests/protocol_git_addressing.rs`, unit tests in `src/git.rs`

- [ ] **Step 1: Write the failing git-backed tests**

Create `apps/difit-wrapper/tests/protocol_git_addressing.rs`:

```rust
//! Git-backed addressing: branch naming, the default comparison order, local
//! repository keys across linked worktrees and symlinks, trimmed comparisons,
//! and cleared repository overrides. Skips when git is absent.

use std::path::{Path, PathBuf};
use std::process::Command;

use dif::comparison::ComparisonKey;
use dif::git::{Git, resolve_comparison_key};
use dif::protocol::git_inputs::{
    CLEARED_GIT_ENV, StateEnv, git_command, resolve_common_git_dir, resolve_current_branch,
    resolve_default_comparison, resolve_review_paths_from_git,
};

fn have_git() -> bool {
    Command::new("git")
        .arg("--version")
        .output()
        .is_ok_and(|output| output.status.success())
}

fn git(dir: &Path, args: &[&str]) -> String {
    let output = git_command(dir).args(args).output().expect("run git");
    assert!(output.status.success(), "git {args:?}: {output:?}");
    String::from_utf8(output.stdout).unwrap().trim().to_owned()
}

fn repo(dir: &Path) {
    git(dir, &["init", "-q", "-b", "work"]);
    git(dir, &["config", "user.email", "t@t.test"]);
    git(dir, &["config", "user.name", "Test"]);
    std::fs::write(dir.join("f.txt"), "one\n").unwrap();
    git(dir, &["add", "."]);
    git(dir, &["commit", "-q", "-m", "init"]);
}

fn state_env(dir: &Path) -> StateEnv {
    StateEnv {
        xdg_state_home: Some(dir.join("state").display().to_string()),
        home: dir.join("home"),
    }
}

#[test]
fn default_comparison_follows_the_m1_order() {
    if !have_git() {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    repo(tmp.path());
    assert_eq!(resolve_default_comparison(tmp.path()), "main");
    git(tmp.path(), &["update-ref", "refs/remotes/origin/main", "HEAD"]);
    assert_eq!(resolve_default_comparison(tmp.path()), "origin/main");
    git(tmp.path(), &["branch", "main"]);
    assert_eq!(resolve_default_comparison(tmp.path()), "main");
    git(tmp.path(), &["update-ref", "refs/remotes/origin/develop", "HEAD"]);
    assert_eq!(resolve_default_comparison(tmp.path()), "origin/develop");
    git(tmp.path(), &["branch", "develop"]);
    assert_eq!(resolve_default_comparison(tmp.path()), "develop");
}

#[test]
fn branch_names_follow_symbolic_ref_then_a_twelve_character_sha() {
    if !have_git() {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    repo(tmp.path());
    git(tmp.path(), &["checkout", "-q", "-b", "feat/share"]);
    assert_eq!(resolve_current_branch(tmp.path()), "feat/share");
    git(tmp.path(), &["checkout", "-q", "--detach"]);
    let short = git(tmp.path(), &["rev-parse", "--short=12", "HEAD"]);
    assert_eq!(short.len(), 12);
    assert_eq!(resolve_current_branch(tmp.path()), format!("detached-{short}"));
}

#[test]
fn an_unreadable_head_is_detached_unborn() {
    if !have_git() {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    repo(tmp.path());
    // git no longer recognizes the directory, so both probes fail.
    std::fs::write(tmp.path().join(".git/HEAD"), "garbage\n").unwrap();
    assert_eq!(resolve_current_branch(tmp.path()), "detached-unborn");
}

#[test]
fn linked_worktrees_share_one_local_repo_key() {
    if !have_git() {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    let main = tmp.path().join("main");
    std::fs::create_dir(&main).unwrap();
    repo(&main);
    let linked = tmp.path().join("linked");
    git(&main, &["worktree", "add", "-q", linked.to_str().unwrap(), "-b", "other"]);
    let env = state_env(tmp.path());
    let from_main = resolve_review_paths_from_git(&main, "develop", &env).unwrap();
    let from_linked = resolve_review_paths_from_git(&linked, "develop", &env).unwrap();
    assert!(from_main.repo_key.starts_with("_local/main-"), "{}", from_main.repo_key);
    assert_eq!(from_main.repo_key, from_linked.repo_key);
    assert_ne!(from_main.branch_key, from_linked.branch_key);
}

#[test]
fn a_symlinked_checkout_resolves_the_same_common_dir() {
    if !have_git() {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    let real = tmp.path().join("real");
    std::fs::create_dir(&real).unwrap();
    repo(&real);
    let link = tmp.path().join("link");
    std::os::unix::fs::symlink(&real, &link).unwrap();
    assert_eq!(
        resolve_common_git_dir(&link).unwrap(),
        resolve_common_git_dir(&real).unwrap()
    );
}

#[test]
fn an_origin_remote_names_the_owner_and_repo() {
    if !have_git() {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    repo(tmp.path());
    git(tmp.path(), &["remote", "add", "origin", "git@github.com:Octo/Widgets.git"]);
    let paths = resolve_review_paths_from_git(tmp.path(), "develop", &state_env(tmp.path())).unwrap();
    assert_eq!(paths.repo_key, "octo/widgets");
    let expected: PathBuf = tmp
        .path()
        .join("state/ava-review/octo/widgets")
        .join(&paths.branch_key)
        .join("at-develop-a942e91a");
    assert_eq!(paths.review_dir, expected);
}

#[test]
fn a_comparison_argument_is_trimmed_and_blank_means_default() {
    if !have_git() {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    repo(tmp.path());
    git(tmp.path(), &["branch", "develop"]);
    let probe = Git(tmp.path());
    assert_eq!(
        resolve_comparison_key(Some("  main "), &probe),
        ComparisonKey::Branch("main".to_owned())
    );
    assert_eq!(
        resolve_comparison_key(Some("   "), &probe),
        ComparisonKey::Branch("develop".to_owned())
    );
    assert_eq!(resolve_comparison_key(Some(" . "), &probe), ComparisonKey::Uncommitted);
}

#[test]
fn git_probes_clear_every_repository_override() {
    let command = git_command(Path::new("/"));
    let cleared: Vec<_> = command
        .get_envs()
        .filter(|(_, value)| value.is_none())
        .map(|(name, _)| name.to_string_lossy().into_owned())
        .collect();
    for name in CLEARED_GIT_ENV {
        assert!(cleared.iter().any(|entry| entry == name), "{name} not cleared");
    }
}
```

- [ ] **Step 2: Run it and watch it fail**

Run: `cd apps/difit-wrapper && cargo test --test protocol_git_addressing`

Expected: FAIL to compile with `unresolved import `dif::protocol::git_inputs`` and `no `Git` in `git`` errors about the tuple struct (`Git` is a unit struct today).

- [ ] **Step 3: Implement the git probes**

Create `apps/difit-wrapper/src/protocol/git_inputs.rs`:

```rust
//! The git probes review protocol addressing needs. Each runs with every
//! repository override variable cleared, so a hook or wrapper environment
//! cannot point them at another repository.

use std::path::{Path, PathBuf};
use std::process::Command;

use anyhow::{Context, Result};

use super::addressing::{AddressInputs, ReviewPaths, create_review_paths_from_inputs};

/// Repository override variables removed from every probe's environment.
pub const CLEARED_GIT_ENV: [&str; 8] = [
    "GIT_DIR",
    "GIT_WORK_TREE",
    "GIT_INDEX_FILE",
    "GIT_OBJECT_DIRECTORY",
    "GIT_ALTERNATE_OBJECT_DIRECTORIES",
    "GIT_COMMON_DIR",
    "GIT_SHALLOW_FILE",
    "GIT_PREFIX",
];

/// The default comparison candidates, in order: the ref to check, then the
/// comparison it yields.
pub const DEFAULT_COMPARISON_CANDIDATES: [(&str, &str); 4] = [
    ("refs/heads/develop", "develop"),
    ("refs/remotes/origin/develop", "origin/develop"),
    ("refs/heads/main", "main"),
    ("refs/remotes/origin/main", "origin/main"),
];

/// A `git` command in `dir` with [`CLEARED_GIT_ENV`] removed.
#[must_use]
pub fn git_command(dir: &Path) -> Command {
    let mut command = Command::new("git");
    command.current_dir(dir);
    for name in CLEARED_GIT_ENV {
        command.env_remove(name);
    }
    command
}

/// Trimmed stdout of a successful, non-empty `git <args>` in `dir`.
fn git_stdout(dir: &Path, args: &[&str]) -> Option<String> {
    let output = git_command(dir).args(args).output().ok()?;
    if !output.status.success() {
        return None;
    }
    let text = String::from_utf8(output.stdout).ok()?;
    let trimmed = text.trim();
    (!trimmed.is_empty()).then(|| trimmed.to_owned())
}

/// Whether `full_ref` resolves in `repo_root`.
#[must_use]
pub fn ref_exists(repo_root: &Path, full_ref: &str) -> bool {
    git_command(repo_root)
        .args(["rev-parse", "--verify", "--quiet", full_ref])
        .output()
        .is_ok_and(|output| output.status.success())
}

/// The first default candidate `exists` accepts, else `main`.
#[must_use]
pub fn default_comparison_with(exists: impl Fn(&str) -> bool) -> String {
    DEFAULT_COMPARISON_CANDIDATES
        .iter()
        .find(|(full_ref, _)| exists(full_ref))
        .map_or("main", |(_, label)| label)
        .to_owned()
}

/// The default comparison for `repo_root`.
#[must_use]
pub fn resolve_default_comparison(repo_root: &Path) -> String {
    default_comparison_with(|full_ref| ref_exists(repo_root, full_ref))
}

/// The branch name: `symbolic-ref --short HEAD`, else `detached-<12 sha>`,
/// else `detached-unborn`.
#[must_use]
pub fn resolve_current_branch(repo_root: &Path) -> String {
    if let Some(branch) = git_stdout(repo_root, &["symbolic-ref", "--quiet", "--short", "HEAD"]) {
        return branch;
    }
    git_stdout(repo_root, &["rev-parse", "--short=12", "HEAD"])
        .map_or_else(|| "detached-unborn".to_owned(), |sha| format!("detached-{sha}"))
}

/// The canonical (symlink-resolved) absolute common git directory.
pub fn resolve_common_git_dir(repo_root: &Path) -> Result<PathBuf> {
    let raw = git_stdout(
        repo_root,
        &["rev-parse", "--path-format=absolute", "--git-common-dir"],
    )
    .context("git rev-parse --git-common-dir failed")?;
    std::fs::canonicalize(&raw).with_context(|| format!("canonicalizing {raw}"))
}

/// `git remote get-url origin`, when configured.
#[must_use]
pub fn read_origin_url(repo_root: &Path) -> Option<String> {
    git_stdout(repo_root, &["remote", "get-url", "origin"])
}

/// The full `HEAD` commit id, when it is 40 or 64 lowercase hex digits.
#[must_use]
pub fn head_commit(repo_root: &Path) -> Option<String> {
    git_stdout(repo_root, &["rev-parse", "HEAD"]).filter(|sha| {
        matches!(sha.len(), 40 | 64)
            && sha
                .bytes()
                .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
    })
}

/// The environment values addressing reads.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StateEnv {
    /// `XDG_STATE_HOME`, when set.
    pub xdg_state_home: Option<String>,
    /// `HOME`, falling back to the platform home directory.
    pub home: PathBuf,
}

impl StateEnv {
    /// Read [`StateEnv`] from this process.
    #[must_use]
    pub fn from_process() -> Self {
        Self {
            xdg_state_home: std::env::var("XDG_STATE_HOME").ok(),
            home: std::env::var_os("HOME")
                .map(PathBuf::from)
                .or_else(std::env::home_dir)
                .unwrap_or_default(),
        }
    }
}

/// Resolve [`ReviewPaths`] for `repo_root` and an already-chosen `comparison`.
pub fn resolve_review_paths_from_git(
    repo_root: &Path,
    comparison: &str,
    env: &StateEnv,
) -> Result<ReviewPaths> {
    let common_git_dir = resolve_common_git_dir(repo_root)?;
    let origin_url = read_origin_url(repo_root);
    let branch = resolve_current_branch(repo_root);
    create_review_paths_from_inputs(&AddressInputs {
        xdg_state_home: env.xdg_state_home.as_deref(),
        home: &env.home,
        origin_url: origin_url.as_deref(),
        common_git_dir: &common_git_dir,
        branch: &branch,
        comparison,
    })
}
```

Add `pub mod git_inputs;` to `src/protocol/mod.rs` (alphabetical: after `addressing`).

- [ ] **Step 4: Move comparison resolution onto the M1 rule**

In `apps/difit-wrapper/src/git.rs`, replace `BranchProbe`, `Git`, and `resolve_comparison_key` with:

```rust
/// Something that can answer "does this ref exist?". Implemented for real by
/// [`Git`]; faked in tests.
pub trait RefProbe {
    /// Whether `full_ref` (for example `refs/heads/develop`) resolves.
    fn ref_exists(&self, full_ref: &str) -> bool;
}

/// The real probe, run in a repository with repository overrides cleared.
pub struct Git<'a>(pub &'a Path);

impl RefProbe for Git<'_> {
    fn ref_exists(&self, full_ref: &str) -> bool {
        git_inputs::ref_exists(self.0, full_ref)
    }
}

/// Resolve the comparison key. An argument is trimmed; a blank or missing one
/// takes the review protocol default: the first of `develop`,
/// `origin/develop`, `main`, `origin/main` that exists, else `main`.
#[must_use]
pub fn resolve_comparison_key(arg: Option<&str>, probe: &impl RefProbe) -> ComparisonKey {
    match arg.map(str::trim).filter(|value| !value.is_empty()) {
        Some(value) => ComparisonKey::parse(value),
        None => ComparisonKey::Branch(git_inputs::default_comparison_with(|full_ref| {
            probe.ref_exists(full_ref)
        })),
    }
}
```

Add `use crate::protocol::git_inputs;` and update the module doc's second paragraph to say the default follows the review protocol order. Update the unit tests in `src/git.rs`: `FakeProbe` implements `RefProbe` over full refs, and replace `default_prefers_develop_when_present` / `default_falls_back_to_main` with:

```rust
    #[test]
    fn default_follows_the_protocol_order() {
        let only_origin_main = FakeProbe(vec!["refs/remotes/origin/main"]);
        assert_eq!(
            resolve_comparison_key(None, &only_origin_main),
            ComparisonKey::Branch("origin/main".to_owned())
        );
        let develop_and_main = FakeProbe(vec!["refs/heads/main", "refs/heads/develop"]);
        assert_eq!(
            resolve_comparison_key(None, &develop_and_main),
            ComparisonKey::Branch("develop".to_owned())
        );
        assert_eq!(
            resolve_comparison_key(Some(" "), &FakeProbe(vec![])),
            ComparisonKey::Branch("main".to_owned())
        );
    }
```

In `apps/difit-wrapper/src/tui/startup/mod.rs`, change the comparison line in `resolve_launch_target` to:

```rust
    let comparison = git::resolve_comparison_key(cli.comparison_key.as_deref(), &Git(&repo_root));
```

- [ ] **Step 5: Run the tests and watch them pass**

Run: `cd apps/difit-wrapper && cargo test --test protocol_git_addressing && cargo test git::`

Expected: `test result: ok. 8 passed` and the `git::` unit tests pass. If `an_unreadable_head_is_detached_unborn` fails because the temp directory sits inside another git checkout, the test environment is wrong: `tempfile` must resolve under the system temp directory.

- [ ] **Step 6: Lint, full suite, commit**

Run: `cd apps/difit-wrapper && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test`

Expected: all exit 0.

```bash
git add apps/difit-wrapper/src/protocol apps/difit-wrapper/src/git.rs apps/difit-wrapper/src/tui/startup/mod.rs apps/difit-wrapper/tests/protocol_git_addressing.rs
git commit -m "feat(difit-wrapper): resolve review addressing inputs from git"
```

---

### Task 3: Timestamps, tri-state fields, JSON format, and secure writes

help-me-pick: implement L2 (hours=1 cause=known material=familiar stakes=published verified=yes)

**Files:**
- Create: `apps/difit-wrapper/src/protocol/timestamp.rs`, `tri.rs`, `json_format.rs`, `fs_secure.rs`
- Modify: `apps/difit-wrapper/src/protocol/mod.rs`
- Test: unit tests in each new file

- [ ] **Step 1: Write the failing tests**

Create `apps/difit-wrapper/src/protocol/timestamp.rs` with only its tests:

```rust
//! RFC 3339 timestamps without a date-time dependency.

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_utc_with_a_trailing_z() {
        assert_eq!(format_utc(0), "1970-01-01T00:00:00Z");
        assert_eq!(format_utc(1_709_164_800), "2024-02-29T00:00:00Z");
        assert_eq!(format_utc(1_796_558_400), "2026-12-06T12:00:00Z");
        assert!(is_rfc3339_with_tz(&utc_now()));
    }

    #[test]
    fn accepts_zones_and_fractions_the_protocol_allows() {
        for valid in [
            "2026-12-06T12:00:00Z",
            "2026-12-06T12:00:00.123Z",
            "2026-12-06T12:02:00+00:00",
            "2024-02-29T23:59:59-07:30",
        ] {
            assert!(is_rfc3339_with_tz(valid), "{valid}");
        }
    }

    #[test]
    fn rejects_missing_zones_bad_ranges_and_other_shapes() {
        for invalid in [
            "2026-12-06 12:00:00",
            "2026-12-06T12:00:00",
            "2026-12-06t12:00:00Z",
            "2026-13-06T12:00:00Z",
            "2025-02-29T12:00:00Z",
            "2026-12-06T24:00:00Z",
            "2026-12-06T12:60:00Z",
            "2026-12-06T12:00:60Z",
            "2026-12-06T12:00:00.Z",
            "2026-12-06T12:00:00+24:00",
            "0000-01-01T00:00:00Z",
            "2026-12-06T12:00:00Z\n",
        ] {
            assert!(!is_rfc3339_with_tz(invalid), "{invalid:?}");
        }
    }
}
```

Create `apps/difit-wrapper/src/protocol/json_format.rs` with only its test:

```rust
//! The protocol's JSON text form.

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn two_space_indent_raw_utf8_and_one_trailing_newline() {
        let bytes = to_pretty_bytes(&serde_json::json!({"a": [1], "b": "\u{e9}"})).unwrap();
        assert_eq!(
            String::from_utf8(bytes).unwrap(),
            "{\n  \"a\": [\n    1\n  ],\n  \"b\": \"\u{e9}\"\n}\n"
        );
    }
}
```

Create `apps/difit-wrapper/src/protocol/fs_secure.rs` with only its tests:

```rust
//! Owner-only directories and files, and atomic replacement.

#[cfg(test)]
mod tests {
    use std::os::unix::fs::PermissionsExt;

    use super::*;

    fn mode(path: &Path) -> u32 {
        std::fs::metadata(path).unwrap().permissions().mode() & 0o777
    }

    #[test]
    fn creates_every_new_directory_owner_only() {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path().join("state/ava-review");
        let dir = root.join("o/r/branch/scope");
        ensure_secure_dir(&root, &dir).unwrap();
        for created in [&root, &root.join("o"), &root.join("o/r"), &dir] {
            assert_eq!(mode(created), 0o700, "{}", created.display());
        }
    }

    #[test]
    fn tightens_an_existing_final_directory() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path().join("review");
        std::fs::create_dir(&dir).unwrap();
        std::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o755)).unwrap();
        ensure_secure_dir(tmp.path(), &dir).unwrap();
        assert_eq!(mode(&dir), 0o700);
    }

    #[test]
    fn atomic_write_is_owner_only_and_leaves_no_temp_file() {
        let tmp = tempfile::tempdir().unwrap();
        let target = tmp.path().join("threads.json");
        write_atomic(&target, b"one\n").unwrap();
        write_atomic(&target, b"two\n").unwrap();
        assert_eq!(std::fs::read(&target).unwrap(), b"two\n");
        assert_eq!(mode(&target), 0o600);
        let leftovers: Vec<_> = std::fs::read_dir(tmp.path())
            .unwrap()
            .flatten()
            .filter(|entry| entry.file_name().to_string_lossy().ends_with(".tmp"))
            .collect();
        assert!(leftovers.is_empty(), "{leftovers:?}");
    }

    #[test]
    fn create_new_refuses_an_existing_file() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("x.lock");
        write_new_file(&path, b"a").unwrap();
        let error = write_new_file(&path, b"b").unwrap_err();
        assert_eq!(error.kind(), std::io::ErrorKind::AlreadyExists);
    }
}
```

Create `apps/difit-wrapper/src/protocol/tri.rs` with only its test:

```rust
//! Absent, `null`, or a value.

#[cfg(test)]
mod tests {
    use serde::{Deserialize, Serialize};

    use super::Tri;

    #[derive(Debug, PartialEq, Serialize, Deserialize)]
    struct Holder {
        #[serde(default, skip_serializing_if = "Option::is_none", with = "super")]
        field: Tri<u64>,
    }

    #[test]
    fn absent_null_and_value_each_round_trip() {
        for text in [r"{}", r#"{"field":null}"#, r#"{"field":3}"#] {
            let holder: Holder = serde_json::from_str(text).unwrap();
            assert_eq!(serde_json::to_string(&holder).unwrap(), text);
        }
    }
}
```

Add to `src/protocol/mod.rs`: `pub mod fs_secure; pub mod json_format; pub mod timestamp; pub mod tri;` (alphabetical).

- [ ] **Step 2: Run them and watch them fail**

Run: `cd apps/difit-wrapper && cargo test protocol::`

Expected: FAIL to compile with `cannot find function `format_utc``, `to_pretty_bytes`, `ensure_secure_dir`, and `cannot find type `Tri``.

- [ ] **Step 3: Implement the timestamps**

Add above the tests in `timestamp.rs`:

```rust
//! RFC 3339 timestamps without a date-time dependency: the UTC `Z` form the
//! app writes, and the validity check the review protocol applies on read.

use std::time::{SystemTime, UNIX_EPOCH};

/// Now, as `YYYY-MM-DDTHH:MM:SSZ`.
#[must_use]
pub fn utc_now() -> String {
    let seconds = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| elapsed.as_secs());
    format_utc(seconds)
}

/// `seconds_since_epoch` as `YYYY-MM-DDTHH:MM:SSZ`.
#[must_use]
pub fn format_utc(seconds_since_epoch: u64) -> String {
    let (year, month, day) = civil_from_days(seconds_since_epoch / 86_400);
    let second_of_day = seconds_since_epoch % 86_400;
    format!(
        "{year:04}-{month:02}-{day:02}T{:02}:{:02}:{:02}Z",
        second_of_day / 3600,
        second_of_day % 3600 / 60,
        second_of_day % 60
    )
}

/// Days since 1970-01-01 to `(year, month, day)` (Howard Hinnant's algorithm).
fn civil_from_days(days: u64) -> (u64, u64, u64) {
    let shifted = days + 719_468;
    let era = shifted / 146_097;
    let day_of_era = shifted - era * 146_097;
    let year_of_era =
        (day_of_era - day_of_era / 1460 + day_of_era / 36_524 - day_of_era / 146_096) / 365;
    let day_of_year = day_of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
    let month_index = (5 * day_of_year + 2) / 153;
    let day = day_of_year - (153 * month_index + 2) / 5 + 1;
    let month = if month_index < 10 { month_index + 3 } else { month_index - 9 };
    (year_of_era + era * 400 + u64::from(month <= 2), month, day)
}

/// Whether `value` is `YYYY-MM-DDTHH:MM:SS[.fraction](Z|±HH:MM)` naming a
/// real calendar date and time.
#[must_use]
pub fn is_rfc3339_with_tz(value: &str) -> bool {
    let bytes = value.as_bytes();
    if bytes.len() < 20 || !value.is_ascii() {
        return false;
    }
    let shape_ok = [(4, b'-'), (7, b'-'), (10, b'T'), (13, b':'), (16, b':')]
        .iter()
        .all(|(at, separator)| bytes[*at] == *separator)
        && [(0, 4), (5, 2), (8, 2), (11, 2), (14, 2), (17, 2)]
            .iter()
            .all(|(at, len)| bytes[*at..*at + *len].iter().all(u8::is_ascii_digit));
    shape_ok && date_time_in_range(bytes) && zone_ok(&bytes[19..])
}

fn number(bytes: &[u8], at: usize, len: usize) -> u32 {
    bytes[at..at + len]
        .iter()
        .fold(0, |total, digit| total * 10 + u32::from(digit - b'0'))
}

fn date_time_in_range(bytes: &[u8]) -> bool {
    let (year, month, day) = (number(bytes, 0, 4), number(bytes, 5, 2), number(bytes, 8, 2));
    let leap = (year % 4 == 0 && year % 100 != 0) || year % 400 == 0;
    let days_in_month = match month {
        2 if leap => 29,
        2 => 28,
        4 | 6 | 9 | 11 => 30,
        _ => 31,
    };
    year >= 1
        && (1..=12).contains(&month)
        && (1..=days_in_month).contains(&day)
        && number(bytes, 11, 2) <= 23
        && number(bytes, 14, 2) <= 59
        && number(bytes, 17, 2) <= 59
}

fn zone_ok(rest: &[u8]) -> bool {
    let after_fraction = match rest.split_first() {
        Some((b'.', fraction)) => {
            let digits = fraction.iter().take_while(|byte| byte.is_ascii_digit()).count();
            if digits == 0 {
                return false;
            }
            &fraction[digits..]
        }
        _ => rest,
    };
    match after_fraction {
        [b'Z'] => true,
        [b'+' | b'-', h1, h2, b':', m1, m2] => {
            [h1, h2, m1, m2].iter().all(|byte| byte.is_ascii_digit())
                && number(after_fraction, 1, 2) <= 23
                && number(after_fraction, 4, 2) <= 59
        }
        _ => false,
    }
}
```

- [ ] **Step 4: Implement the JSON format, tri-state fields, and secure writes**

Add above the test in `json_format.rs`:

```rust
//! The protocol's JSON text form: UTF-8, two-space indentation, keys in
//! struct order, raw non-ASCII, and exactly one trailing newline.

use serde::Serialize;

/// `value` as protocol JSON bytes.
pub fn to_pretty_bytes<T: Serialize>(value: &T) -> serde_json::Result<Vec<u8>> {
    let mut bytes = serde_json::to_vec_pretty(value)?;
    bytes.push(b'\n');
    Ok(bytes)
}
```

Add above the test in `tri.rs`:

```rust
//! Tri-state optional fields: absent, `null`, or a value, each kept exactly as
//! read so a rewrite never adds or drops a key another tool wrote. Use with
//! `#[serde(default, skip_serializing_if = "Option::is_none", with = "crate::protocol::tri")]`.

use serde::{Deserialize, Deserializer, Serialize, Serializer};

/// `None` is an absent key, `Some(None)` an explicit `null`, and
/// `Some(Some(value))` a value.
pub type Tri<T> = Option<Option<T>>;

/// Read a present key: `null` becomes `Some(None)`.
pub fn deserialize<'de, D, T>(deserializer: D) -> Result<Tri<T>, D::Error>
where
    D: Deserializer<'de>,
    T: Deserialize<'de>,
{
    Option::<T>::deserialize(deserializer).map(Some)
}

/// Write a present key. Absent keys never reach here (`skip_serializing_if`).
#[allow(clippy::ref_option, reason = "serde `with` fixes this signature")]
pub fn serialize<S, T>(value: &Tri<T>, serializer: S) -> Result<S::Ok, S::Error>
where
    S: Serializer,
    T: Serialize,
{
    match value {
        Some(Some(inner)) => inner.serialize(serializer),
        _ => serializer.serialize_none(),
    }
}
```

Add above the tests in `fs_secure.rs`:

```rust
//! Owner-only directories (`0700`) and files (`0600`), exclusive creation, and
//! atomic replacement through a unique sibling temporary file.

use std::fs::{self, DirBuilder, File, OpenOptions, Permissions};
use std::io::{self, Write};
use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt, PermissionsExt};
use std::path::{Path, PathBuf};

/// Mode for every directory created under the review state root.
pub const DIR_MODE: u32 = 0o700;
/// Mode for every file written under the review state root.
pub const FILE_MODE: u32 = 0o600;

/// Create `dir` and any missing ancestors up to and including `root` with
/// [`DIR_MODE`], then set `dir` itself to [`DIR_MODE`]. Ancestors above
/// `root` are created with the default mode.
pub fn ensure_secure_dir(root: &Path, dir: &Path) -> io::Result<()> {
    if let Some(parent) = root.parent() {
        fs::create_dir_all(parent)?;
    }
    DirBuilder::new().recursive(true).mode(DIR_MODE).create(dir)?;
    fs::set_permissions(dir, Permissions::from_mode(DIR_MODE))
}

/// Create `path` exclusively with [`FILE_MODE`], write `bytes`, and sync it.
pub fn write_new_file(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let mut file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(FILE_MODE)
        .open(path)?;
    file.write_all(bytes)?;
    file.sync_all()
}

/// Replace `target` with `bytes` atomically: a unique `0600` sibling
/// `.<name>.<pid>.<uuid>.tmp`, synced, renamed over `target`, then a
/// best-effort sync of the parent directory.
pub fn write_atomic(target: &Path, bytes: &[u8]) -> io::Result<()> {
    let tmp = temp_sibling(target);
    let written = write_new_file(&tmp, bytes).and_then(|()| fs::rename(&tmp, target));
    if written.is_err() {
        let _ = fs::remove_file(&tmp);
    }
    written?;
    if let Some(parent) = target.parent() {
        sync_dir_best_effort(parent);
    }
    Ok(())
}

/// Remove `path`, treating "already gone" as success.
pub fn remove_if_exists(path: &Path) -> io::Result<()> {
    match fs::remove_file(path) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        other => other,
    }
}

fn temp_sibling(target: &Path) -> PathBuf {
    let name = target
        .file_name()
        .map_or_else(|| "file".to_owned(), |name| name.to_string_lossy().into_owned());
    target.with_file_name(format!(
        ".{name}.{}.{}.tmp",
        std::process::id(),
        uuid::Uuid::new_v4().simple()
    ))
}

/// Sync a directory's entries, ignoring any failure.
pub fn sync_dir_best_effort(dir: &Path) {
    if let Ok(handle) = File::open(dir) {
        let _ = handle.sync_all();
    }
}
```

- [ ] **Step 5: Run the tests and watch them pass**

Run: `cd apps/difit-wrapper && cargo test protocol::`

Expected: every `protocol::` test passes, including `timestamp`, `json_format`, `fs_secure`, and `tri`.

- [ ] **Step 6: Lint, full suite, commit**

Run: `cd apps/difit-wrapper && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test`

Expected: all exit 0.

```bash
git add apps/difit-wrapper/src/protocol
git commit -m "feat(difit-wrapper): add protocol timestamps, tri-state fields, and secure writes"
```

---
### Task 4: The review protocol lock

help-me-pick: implement L4 (hours=1.5 cause=known material=familiar stakes=high verified=yes)

**Files:**
- Create: `apps/difit-wrapper/src/protocol/lock.rs`
- Modify: `apps/difit-wrapper/src/protocol/mod.rs`
- Test: unit tests in `lock.rs`

High risk (locking, concurrency): run the whole-task review after the unit reviews.

- [ ] **Step 1: Write the failing tests**

Create `apps/difit-wrapper/src/protocol/lock.rs` with only its tests, and add `pub mod lock;` to `src/protocol/mod.rs`:

```rust
//! The review protocol `<stem>.lock`.

#[cfg(test)]
mod tests {
    use std::fs::File;
    use std::os::unix::fs::PermissionsExt;
    use std::time::{Duration, SystemTime};

    use super::*;

    fn quick() -> LockOptions {
        LockOptions {
            timeout: Duration::from_millis(150),
            stale_after: Duration::from_secs(30),
        }
    }

    #[test]
    fn the_lock_path_swaps_the_extension() {
        assert_eq!(
            lock_path_for(Path::new("/r/threads.json")),
            PathBuf::from("/r/threads.lock")
        );
    }

    #[test]
    fn acquiring_writes_an_owner_only_holder_record_and_dropping_removes_it() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("threads.lock");
        let guard = acquire(&path, &quick()).unwrap();
        let record: serde_json::Value =
            serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        assert_eq!(record["pid"], std::process::id());
        assert!(crate::protocol::timestamp::is_rfc3339_with_tz(
            record["createdAt"].as_str().unwrap()
        ));
        let mode = std::fs::metadata(&path).unwrap().permissions().mode() & 0o777;
        assert_eq!(mode, 0o600);
        drop(guard);
        assert!(!path.exists());
    }

    #[test]
    fn a_live_lock_times_out_naming_the_path_and_holder_and_is_never_removed() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("viewed.lock");
        std::fs::write(&path, "{\"pid\": 4242, \"createdAt\": \"2026-12-07T00:00:00Z\"}\n").unwrap();
        let error = acquire(&path, &quick()).unwrap_err();
        let message = error.to_string();
        assert!(message.contains(&path.display().to_string()), "{message}");
        assert!(message.contains("pid=4242"), "{message}");
        assert!(matches!(error, LockError::Timeout { .. }));
        assert!(std::fs::read_to_string(&path).unwrap().contains("4242"));
    }

    #[test]
    fn a_stale_lock_is_evicted_once() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("threads.lock");
        std::fs::write(&path, "{\"pid\": 4242}\n").unwrap();
        File::options()
            .write(true)
            .open(&path)
            .unwrap()
            .set_modified(SystemTime::now() - Duration::from_secs(60))
            .unwrap();
        let guard = acquire(&path, &quick()).unwrap();
        assert!(std::fs::read_to_string(&path).unwrap().contains(&std::process::id().to_string()));
        drop(guard);
    }

    #[test]
    fn a_held_lock_blocks_a_second_acquire_until_released() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("threads.lock");
        let first = acquire(&path, &quick()).unwrap();
        assert!(acquire(&path, &quick()).is_err());
        drop(first);
        drop(acquire(&path, &quick()).unwrap());
    }

    #[test]
    fn releasing_a_lock_someone_removed_is_harmless() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("threads.lock");
        let guard = acquire(&path, &quick()).unwrap();
        std::fs::remove_file(&path).unwrap();
        drop(guard);
    }
}
```

- [ ] **Step 2: Run them and watch them fail**

Run: `cd apps/difit-wrapper && cargo test protocol::lock`

Expected: FAIL to compile with `cannot find type `LockOptions``, `cannot find function `acquire``, and `cannot find function `lock_path_for``.

- [ ] **Step 3: Implement the lock**

Add above the tests in `lock.rs`:

```rust
//! The review protocol `<stem>.lock`: exclusive creation with a holder record,
//! bounded retry with growing backoff, one stale eviction after 30 seconds,
//! and release in a drop guard. The lock is held only for one read-modify-
//! write; no HTTP, GitHub, or git call ever runs while it is held.

use std::fmt;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::thread;
use std::time::{Duration, Instant, SystemTime};

use super::{fs_secure, timestamp};

const RETRY_MIN: Duration = Duration::from_millis(25);
const RETRY_MAX: Duration = Duration::from_millis(50);

/// How long to wait for a lock and when a lock counts as stale.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct LockOptions {
    /// Give up after this long (5 s in production).
    pub timeout: Duration,
    /// Evict a lock whose mtime is older than this, once (30 s in production).
    pub stale_after: Duration,
}

impl Default for LockOptions {
    fn default() -> Self {
        Self {
            timeout: Duration::from_secs(5),
            stale_after: Duration::from_secs(30),
        }
    }
}

/// Why a lock could not be taken.
#[derive(Debug)]
pub enum LockError {
    /// Another live holder kept it for the whole timeout.
    Timeout {
        /// The lockfile.
        path: PathBuf,
        /// `pid=…, createdAt=…` from the lockfile, or `unknown holder`.
        holder: String,
        /// How long this attempt waited.
        waited: Duration,
    },
    /// Creating the lockfile failed for another reason.
    Io {
        /// The lockfile.
        path: PathBuf,
        /// The underlying error.
        source: io::Error,
    },
}

impl fmt::Display for LockError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Timeout {
                path,
                holder,
                waited,
            } => write!(
                formatter,
                "timed out after {:.1}s waiting for {} ({holder})",
                waited.as_secs_f64(),
                path.display()
            ),
            Self::Io { path, source } => {
                write!(formatter, "could not create lock {}: {source}", path.display())
            }
        }
    }
}

impl std::error::Error for LockError {}

/// A held lock. Dropping it removes the lockfile, ignoring "already gone".
#[derive(Debug)]
#[must_use = "dropping the guard releases the lock"]
pub struct LockGuard {
    path: PathBuf,
}

impl Drop for LockGuard {
    fn drop(&mut self) {
        let _ = fs_secure::remove_if_exists(&self.path);
    }
}

/// `<stem>.lock` beside `target` (`threads.json` -> `threads.lock`).
#[must_use]
pub fn lock_path_for(target: &Path) -> PathBuf {
    target.with_extension("lock")
}

/// Take `lock_path`, retrying every 25 ms (growing by 1.25x to 50 ms) until
/// `options.timeout`, and evicting a stale lockfile at most once.
pub fn acquire(lock_path: &Path, options: &LockOptions) -> Result<LockGuard, LockError> {
    let deadline = Instant::now() + options.timeout;
    let mut delay = RETRY_MIN;
    let mut evicted_once = false;
    loop {
        if try_create(lock_path)? {
            return Ok(LockGuard {
                path: lock_path.to_path_buf(),
            });
        }
        if !evicted_once && evict_if_stale(lock_path, options.stale_after) {
            evicted_once = true;
            continue;
        }
        if Instant::now() >= deadline {
            return Err(LockError::Timeout {
                path: lock_path.to_path_buf(),
                holder: read_holder(lock_path),
                waited: options.timeout,
            });
        }
        thread::sleep(delay);
        delay = delay.mul_f64(1.25).min(RETRY_MAX);
    }
}

fn try_create(lock_path: &Path) -> Result<bool, LockError> {
    let record = format!(
        "{{\"pid\": {}, \"createdAt\": \"{}\"}}\n",
        std::process::id(),
        timestamp::utc_now()
    );
    match fs_secure::write_new_file(lock_path, record.as_bytes()) {
        Ok(()) => Ok(true),
        Err(error) if error.kind() == io::ErrorKind::AlreadyExists => Ok(false),
        Err(source) => Err(LockError::Io {
            path: lock_path.to_path_buf(),
            source,
        }),
    }
}

/// Remove the lockfile when its mtime is older than `stale_after`. Returns
/// whether the lock is gone (removed, or already missing).
fn evict_if_stale(lock_path: &Path, stale_after: Duration) -> bool {
    let modified = match fs::metadata(lock_path).and_then(|meta| meta.modified()) {
        Ok(modified) => modified,
        Err(error) => return error.kind() == io::ErrorKind::NotFound,
    };
    let age = SystemTime::now()
        .duration_since(modified)
        .unwrap_or_default();
    if age <= stale_after {
        return false;
    }
    match fs::remove_file(lock_path) {
        Ok(()) => true,
        Err(error) => error.kind() == io::ErrorKind::NotFound,
    }
}

fn read_holder(lock_path: &Path) -> String {
    let record = fs::read_to_string(lock_path)
        .ok()
        .and_then(|text| serde_json::from_str::<serde_json::Value>(&text).ok());
    record.map_or_else(
        || "unknown holder".to_owned(),
        |value| format!("pid={}, createdAt={}", value["pid"], value["createdAt"]),
    )
}
```

The timeout test expects `pid=4242`: `value["pid"]` displays as `4242`. `createdAt` displays with JSON quotes, which is fine.

- [ ] **Step 4: Run the tests and watch them pass**

Run: `cd apps/difit-wrapper && cargo test protocol::lock`

Expected: `test result: ok. 6 passed`.

- [ ] **Step 5: Lint, full suite, commit**

Run: `cd apps/difit-wrapper && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test`

```bash
git add apps/difit-wrapper/src/protocol
git commit -m "feat(difit-wrapper): add the review protocol lock"
```

---

### Task 5: Review protocol v1 validators

help-me-pick: implement L2 (hours=1.5 cause=known material=familiar stakes=published verified=yes)

**Files:**
- Create: `apps/difit-wrapper/src/protocol/validate/mod.rs`, `validate/threads.rs`, `validate/viewed.rs`, `validate/guide.rs`
- Modify: `apps/difit-wrapper/src/protocol/mod.rs`
- Test: `apps/difit-wrapper/tests/protocol_conformance.rs` (schema section), unit tests in `validate/threads.rs`

Validation runs over decoded `serde_json::Value`, so diagnostics carry the same field names and wording as the reference helper and every shared invalid fixture fails with its expected substring.

- [ ] **Step 1: Write the failing fixture tests**

Append to `apps/difit-wrapper/tests/protocol_conformance.rs` (and add `use dif::protocol::validate::{Verdict, validate_guide, validate_threads, validate_viewed};` to the imports):

```rust
const KINDS: [&str; 3] = ["threads", "viewed", "guide"];

fn validator(kind: &str) -> fn(&Value) -> Verdict {
    match kind {
        "threads" => validate_threads,
        "viewed" => validate_viewed,
        "guide" => validate_guide,
        other => panic!("unknown kind {other}"),
    }
}

fn fixture_names(kind: &str, validity: &str) -> Vec<String> {
    let mut names: Vec<String> = std::fs::read_dir(fixtures().join(kind).join(validity))
        .unwrap()
        .flatten()
        .map(|entry| entry.file_name().to_string_lossy().into_owned())
        .filter(|name| name.ends_with(".json"))
        .collect();
    names.sort();
    names
}

#[test]
fn every_valid_fixture_validates() {
    for kind in KINDS {
        for name in fixture_names(kind, "valid") {
            let value = read_json(&format!("{kind}/valid/{name}"));
            assert_eq!(validator(kind)(&value), Verdict::Valid, "{kind}/valid/{name}");
        }
    }
}

#[test]
fn every_invalid_fixture_fails_with_its_expected_substring() {
    let expectations = read_json("invalid_expectations.json");
    for kind in KINDS {
        let expected = expectations[kind].as_object().unwrap();
        let names = fixture_names(kind, "invalid");
        assert_eq!(names.len(), expected.len(), "{kind}: one expectation per fixture");
        for name in names {
            let verdict = validator(kind)(&read_json(&format!("{kind}/invalid/{name}")));
            let substring = expected[&name].as_str().unwrap();
            let described = verdict
                .describe()
                .unwrap_or_else(|| panic!("{kind}/invalid/{name} validated"));
            assert!(
                described.contains(substring),
                "{kind}/invalid/{name}: {described:?} lacks {substring:?}"
            );
        }
    }
}
```

- [ ] **Step 2: Run it and watch it fail**

Run: `cd apps/difit-wrapper && cargo test --test protocol_conformance`

Expected: FAIL to compile with `unresolved import `dif::protocol::validate``.

- [ ] **Step 3: Implement the shared validation helpers**

Create `apps/difit-wrapper/src/protocol/validate/mod.rs`:

```rust
//! Review protocol v1 validation over decoded JSON. Diagnostics use the
//! reference helper's wording, so the shared invalid fixtures fail with the
//! same expected substrings in every implementation.

pub mod guide;
pub mod threads;
pub mod viewed;

use serde_json::{Map, Value};

use super::addressing::is_safe_repo_path;
use super::timestamp::is_rfc3339_with_tz;

pub use guide::validate_guide;
pub use threads::validate_threads;
pub use viewed::validate_viewed;

/// The outcome of validating one document.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Verdict {
    /// Version 1 and every invariant holds.
    Valid,
    /// A version above 1: readable by a newer tool, never written by this one.
    Newer(String),
    /// Corrupt: a missing or lower version, a bad shape, or a broken invariant.
    Invalid(Vec<String>),
}

impl Verdict {
    /// Every diagnostic joined with `; `, or `None` when valid.
    #[must_use]
    pub fn describe(&self) -> Option<String> {
        match self {
            Self::Valid => None,
            Self::Newer(message) => Some(message.clone()),
            Self::Invalid(errors) => Some(errors.join("; ")),
        }
    }
}

/// Check the envelope (`version == 1`), then run `rules` over the object.
pub fn run(value: &Value, rules: impl FnOnce(&Map<String, Value>, &mut Vec<String>)) -> Verdict {
    let Some(object) = value.as_object() else {
        return Verdict::Invalid(vec!["top-level value must be a JSON object".to_owned()]);
    };
    let version = object.get("version").and_then(|version| {
        version
            .as_i64()
            .map(i128::from)
            .or_else(|| version.as_u64().map(i128::from))
    });
    match version {
        None => Verdict::Invalid(vec![
            "missing or non-integer 'version' field (expected 1)".to_owned(),
        ]),
        Some(newer) if newer > 1 => Verdict::Newer(format!(
            "file uses format version {newer}, but this tool supports up to version 1 (upgrade before writing)"
        )),
        Some(older) if older < 1 => Verdict::Invalid(vec![format!(
            "unsupported format version {older} (expected 1)"
        )]),
        Some(_) => {
            let mut errors = Vec::new();
            rules(object, &mut errors);
            if errors.is_empty() {
                Verdict::Valid
            } else {
                Verdict::Invalid(errors)
            }
        }
    }
}

/// Report every key of `object` outside `allowed`, in sorted order.
pub fn check_allowed_keys(
    object: &Map<String, Value>,
    allowed: &[&str],
    location: &str,
    errors: &mut Vec<String>,
) {
    for key in object.keys().filter(|key| !allowed.contains(&key.as_str())) {
        errors.push(format!("{location}: unknown field '{key}'"));
    }
}

/// An integer of at least 1 (never a boolean or float).
#[must_use]
pub fn is_positive_int(value: Option<&Value>) -> bool {
    value.and_then(Value::as_u64).is_some_and(|number| number >= 1)
}

/// A string with at least one non-whitespace character.
#[must_use]
pub fn is_nonempty_str(value: Option<&Value>) -> bool {
    value
        .and_then(Value::as_str)
        .is_some_and(|text| !text.trim().is_empty())
}

/// An RFC 3339 timestamp with a zone.
#[must_use]
pub fn is_timestamp(value: Option<&Value>) -> bool {
    value.and_then(Value::as_str).is_some_and(is_rfc3339_with_tz)
}

/// A safe repo-relative path string.
#[must_use]
pub fn is_safe_path_value(value: Option<&Value>) -> bool {
    value.and_then(Value::as_str).is_some_and(is_safe_repo_path)
}

/// A string that is one of `allowed`.
#[must_use]
pub fn one_of(value: Option<&Value>, allowed: &[&str]) -> bool {
    value
        .and_then(Value::as_str)
        .is_some_and(|text| allowed.contains(&text))
}

/// A missing key or an explicit `null`.
#[must_use]
pub fn is_absent_or_null(value: Option<&Value>) -> bool {
    value.is_none_or(Value::is_null)
}

/// 40 or 64 lowercase hex digits.
#[must_use]
pub fn is_commit_oid(text: &str) -> bool {
    matches!(text.len(), 40 | 64) && is_lower_hex(text)
}

/// Only `0-9` and `a-f`.
#[must_use]
pub fn is_lower_hex(text: &str) -> bool {
    text.bytes()
        .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
}
```

Add `pub mod validate;` to `src/protocol/mod.rs`.

- [ ] **Step 4: Implement the threads validator**

Create `apps/difit-wrapper/src/protocol/validate/threads.rs`:

```rust
//! `threads.json` v1: closed shapes, unique thread ids, globally unique
//! message ids, anchor bounds per kind, safe paths, and timestamps.

use std::collections::HashSet;

use serde_json::{Map, Value};

use super::{
    Verdict, check_allowed_keys, is_absent_or_null, is_commit_oid, is_nonempty_str,
    is_positive_int, is_safe_path_value, is_timestamp, one_of, run,
};

const ANCHOR_KINDS: [&str; 4] = ["line", "range", "file", "diff"];
const CATEGORIES: [&str; 3] = ["comment", "explainer", "finding"];
const SEVERITIES: [&str; 5] = ["critical", "high", "low", "medium", "nit"];

#[derive(Default)]
struct Seen {
    threads: HashSet<String>,
    messages: HashSet<String>,
}

/// Validate a decoded `threads.json`.
#[must_use]
pub fn validate_threads(value: &Value) -> Verdict {
    run(value, |root, errors| {
        check_allowed_keys(root, &["version", "threads"], "root", errors);
        let Some(threads) = root.get("threads").and_then(Value::as_array) else {
            errors.push("root.threads: must be an array".to_owned());
            return;
        };
        let mut seen = Seen::default();
        for (index, thread) in threads.iter().enumerate() {
            validate_thread(thread, &format!("threads[{index}]"), &mut seen, errors);
        }
    })
}

fn validate_thread(thread: &Value, location: &str, seen: &mut Seen, errors: &mut Vec<String>) {
    let Some(object) = thread.as_object() else {
        errors.push(format!("{location}: must be an object"));
        return;
    };
    let allowed = ["id", "anchor", "state", "outdated", "category", "severity", "messages"];
    check_allowed_keys(object, &allowed, location, errors);
    check_unique_id(object.get("id"), "thread", location, &mut seen.threads, errors);
    validate_anchor(object.get("anchor"), location, errors);
    validate_thread_fields(object, location, errors);
    let Some(messages) = object
        .get("messages")
        .and_then(Value::as_array)
        .filter(|messages| !messages.is_empty())
    else {
        errors.push(format!("{location}.messages: must be a non-empty array"));
        return;
    };
    for (index, message) in messages.iter().enumerate() {
        let message_location = format!("{location}.messages[{index}]");
        validate_message(message, &message_location, &mut seen.messages, errors);
    }
}

fn validate_thread_fields(object: &Map<String, Value>, location: &str, errors: &mut Vec<String>) {
    if !one_of(object.get("state"), &["open", "resolved"]) {
        errors.push(format!("{location}.state: must be 'open' or 'resolved'"));
    }
    if !matches!(object.get("outdated"), Some(Value::Bool(_))) {
        errors.push(format!("{location}.outdated: must be a boolean"));
    }
    if !one_of(object.get("category"), &CATEGORIES) {
        errors.push(format!("{location}.category: must be one of {CATEGORIES:?}"));
    }
    let severity = object.get("severity");
    if !is_absent_or_null(severity) && !one_of(severity, &SEVERITIES) {
        errors.push(format!("{location}.severity: must be null or one of {SEVERITIES:?}"));
    }
}

fn check_unique_id(
    id: Option<&Value>,
    noun: &str,
    location: &str,
    seen: &mut HashSet<String>,
    errors: &mut Vec<String>,
) {
    match id.and_then(Value::as_str).filter(|text| !text.trim().is_empty()) {
        None => errors.push(format!("{location}.id: must be a non-empty string")),
        Some(text) if !seen.insert(text.to_owned()) => {
            errors.push(format!("{location}.id: duplicate {noun} id '{text}'"));
        }
        Some(_) => {}
    }
}

fn validate_anchor(anchor: Option<&Value>, location: &str, errors: &mut Vec<String>) {
    let anchor_location = format!("{location}.anchor");
    let Some(object) = anchor.and_then(Value::as_object) else {
        errors.push(format!("{anchor_location}: must be an object"));
        return;
    };
    let allowed = ["kind", "file", "side", "start", "end", "commit", "snapshot"];
    check_allowed_keys(object, &allowed, &anchor_location, errors);
    let Some(kind) = object
        .get("kind")
        .and_then(Value::as_str)
        .filter(|kind| ANCHOR_KINDS.contains(kind))
    else {
        errors.push(format!("{anchor_location}.kind: must be one of {ANCHOR_KINDS:?}"));
        return;
    };
    if !one_of(object.get("side"), &["LEFT", "RIGHT"]) {
        errors.push(format!("{anchor_location}.side: must be 'LEFT' or 'RIGHT'"));
    }
    let commit = object.get("commit");
    if !is_absent_or_null(commit) && !commit.and_then(Value::as_str).is_some_and(is_commit_oid) {
        errors.push(format!("{anchor_location}.commit: must be null or 40/64 lowercase hex chars"));
    }
    let snapshot = object.get("snapshot");
    if !is_absent_or_null(snapshot) && !snapshot.is_some_and(Value::is_string) {
        errors.push(format!("{anchor_location}.snapshot: must be null or string"));
    }
    validate_bounds(object, kind, &anchor_location, errors);
}

fn validate_bounds(object: &Map<String, Value>, kind: &str, location: &str, errors: &mut Vec<String>) {
    let file = object.get("file");
    if kind == "diff" {
        if !is_absent_or_null(file) {
            errors.push(format!("{location}.file: must be null for 'diff' anchor"));
        }
    } else if !is_safe_path_value(file) {
        errors.push(format!("{location}.file: must be a safe repo-relative path"));
    }
    let (start, end) = (object.get("start"), object.get("end"));
    if kind == "file" || kind == "diff" {
        if !is_absent_or_null(start) || !is_absent_or_null(end) {
            errors.push(format!("{location}: start and end must be null for '{kind}' anchor"));
        }
        return;
    }
    if !is_positive_int(start) || !is_positive_int(end) {
        errors.push(format!("{location}: start and end must be positive integers for '{kind}'"));
        return;
    }
    let start = start.and_then(Value::as_u64).unwrap_or_default();
    let end = end.and_then(Value::as_u64).unwrap_or_default();
    if kind == "line" && end != start {
        errors.push(format!("{location}.end: must equal start ({start}) for 'line' anchor"));
    }
    if kind == "range" && start >= end {
        errors.push(format!("{location}.start: must be strictly less than end for 'range' anchor"));
    }
}

fn validate_message(message: &Value, location: &str, seen: &mut HashSet<String>, errors: &mut Vec<String>) {
    let Some(object) = message.as_object() else {
        errors.push(format!("{location}: must be an object"));
        return;
    };
    let allowed = ["id", "author", "authorRole", "body", "createdAt", "updatedAt"];
    check_allowed_keys(object, &allowed, location, errors);
    check_unique_id(object.get("id"), "message", location, seen, errors);
    if !is_nonempty_str(object.get("author")) {
        errors.push(format!("{location}.author: must be a non-empty string"));
    }
    if !one_of(object.get("authorRole"), &["human", "agent"]) {
        errors.push(format!("{location}.authorRole: must be 'human' or 'agent'"));
    }
    if !is_nonempty_str(object.get("body")) {
        errors.push(format!("{location}.body: must be a non-empty string"));
    }
    for field in ["createdAt", "updatedAt"] {
        if !is_timestamp(object.get(field)) {
            errors.push(format!(
                "{location}.{field}: must be a valid ISO-8601 timestamp with timezone"
            ));
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn doc(thread: &Value) -> Value {
        json!({"version": 1, "threads": [thread]})
    }

    fn thread_with(anchor: &Value) -> Value {
        json!({"id": "t", "anchor": anchor, "state": "open", "outdated": false,
               "category": "comment", "messages": [{"id": "m", "author": "a",
               "authorRole": "human", "body": "b", "createdAt": "2026-12-06T12:00:00Z",
               "updatedAt": "2026-12-06T12:00:00Z"}]})
    }

    #[test]
    fn a_whitespace_body_and_a_bad_commit_are_invalid() {
        let mut thread = thread_with(&json!({"kind": "line", "file": "a.rs", "side": "RIGHT",
            "start": 1, "end": 1, "commit": "ABC"}));
        thread["messages"][0]["body"] = json!("   ");
        let described = validate_threads(&doc(&thread)).describe().unwrap();
        assert!(described.contains("body"), "{described}");
        assert!(described.contains("commit"), "{described}");
    }

    #[test]
    fn a_message_id_repeated_across_threads_is_a_duplicate() {
        let first = thread_with(&json!({"kind": "diff", "side": "RIGHT"}));
        let mut second = first.clone();
        second["id"] = json!("t2");
        let value = json!({"version": 1, "threads": [first, second]});
        assert!(validate_threads(&value).describe().unwrap().contains("duplicate message id"));
    }

    #[test]
    fn version_zero_is_invalid_and_version_two_is_newer() {
        let mut value = json!({"version": 0, "threads": []});
        assert!(matches!(validate_threads(&value), Verdict::Invalid(_)));
        value["version"] = json!(2);
        assert!(matches!(validate_threads(&value), Verdict::Newer(_)));
    }
}
```

- [ ] **Step 5: Implement the viewed and guide validators**

Create `apps/difit-wrapper/src/protocol/validate/viewed.rs`:

```rust
//! `viewed.json` v1: safe path keys, states, content hash forms, timestamps,
//! and sources.

use serde_json::Value;

use super::{Verdict, check_allowed_keys, is_lower_hex, is_timestamp, one_of, run};
use crate::protocol::addressing::is_safe_repo_path;

/// Validate a decoded `viewed.json`.
#[must_use]
pub fn validate_viewed(value: &Value) -> Verdict {
    run(value, |root, errors| {
        check_allowed_keys(root, &["version", "files"], "root", errors);
        let Some(files) = root.get("files").and_then(Value::as_object) else {
            errors.push("root.files: must be an object".to_owned());
            return;
        };
        for (path, entry) in files {
            validate_entry(path, entry, errors);
        }
    })
}

/// `null`, `"deleted"`, or `"sha256:<64 lowercase hex>"`.
#[must_use]
pub fn is_content_hash(value: &Value) -> bool {
    match value {
        Value::Null => true,
        Value::String(text) => {
            text == "deleted"
                || text
                    .strip_prefix("sha256:")
                    .is_some_and(|hex| hex.len() == 64 && is_lower_hex(hex))
        }
        _ => false,
    }
}

fn validate_entry(path: &str, entry: &Value, errors: &mut Vec<String>) {
    let location = format!("files[{path:?}]");
    if !is_safe_repo_path(path) {
        errors.push(format!("{location}: key must be a safe repo-relative path"));
    }
    let Some(object) = entry.as_object() else {
        errors.push(format!("{location}: must be an object"));
        return;
    };
    let allowed = ["state", "contentHash", "updatedAt", "source"];
    check_allowed_keys(object, &allowed, &location, errors);
    if !one_of(object.get("state"), &["VIEWED", "UNVIEWED", "DISMISSED"]) {
        errors.push(format!("{location}.state: must be one of [\"DISMISSED\", \"UNVIEWED\", \"VIEWED\"]"));
    }
    if !object.get("contentHash").is_some_and(is_content_hash) {
        errors.push(format!("{location}.contentHash: must be null, 'deleted', or 'sha256:<64-hex>'"));
    }
    if !is_timestamp(object.get("updatedAt")) {
        errors.push(format!("{location}.updatedAt: must be a valid ISO-8601 timestamp with timezone"));
    }
    if !one_of(object.get("source"), &["local", "github"]) {
        errors.push(format!("{location}.source: must be 'local' or 'github'"));
    }
}
```

Create `apps/difit-wrapper/src/protocol/validate/guide.rs`:

```rust
//! `guide.json` v1: comparison, timestamp, unique group numbers, and unique
//! safe file paths across every group.

use std::collections::HashSet;

use serde_json::{Map, Value};

use super::{
    Verdict, check_allowed_keys, is_absent_or_null, is_nonempty_str, is_positive_int,
    is_safe_path_value, is_timestamp, run,
};

#[derive(Default)]
struct Seen {
    numbers: HashSet<u64>,
    paths: HashSet<String>,
}

/// Validate a decoded `guide.json`.
#[must_use]
pub fn validate_guide(value: &Value) -> Verdict {
    run(value, |root, errors| {
        let allowed = ["version", "comparison", "generatedAt", "groups"];
        check_allowed_keys(root, &allowed, "root", errors);
        if !is_nonempty_str(root.get("comparison")) {
            errors.push("root.comparison: must be a non-empty string".to_owned());
        }
        if !is_timestamp(root.get("generatedAt")) {
            errors.push("root.generatedAt: must be a valid ISO-8601 timestamp with timezone".to_owned());
        }
        let Some(groups) = root.get("groups").and_then(Value::as_array) else {
            errors.push("root.groups: must be an array".to_owned());
            return;
        };
        let mut seen = Seen::default();
        for (index, group) in groups.iter().enumerate() {
            validate_group(group, &format!("groups[{index}]"), &mut seen, errors);
        }
    })
}

fn validate_group(group: &Value, location: &str, seen: &mut Seen, errors: &mut Vec<String>) {
    let Some(object) = group.as_object() else {
        errors.push(format!("{location}: must be an object"));
        return;
    };
    let allowed = ["n", "kind", "ticket", "name", "orient", "files"];
    check_allowed_keys(object, &allowed, location, errors);
    check_group_number(object, location, seen, errors);
    validate_group_text(object, location, errors);
    let Some(files) = object.get("files").and_then(Value::as_array) else {
        errors.push(format!("{location}.files: must be an array"));
        return;
    };
    for (index, entry) in files.iter().enumerate() {
        validate_file(entry, &format!("{location}.files[{index}]"), seen, errors);
    }
}

fn check_group_number(object: &Map<String, Value>, location: &str, seen: &mut Seen, errors: &mut Vec<String>) {
    let number = object.get("n");
    if !is_positive_int(number) {
        errors.push(format!("{location}.n: must be a positive integer"));
        return;
    }
    let number = number.and_then(Value::as_u64).unwrap_or_default();
    if !seen.numbers.insert(number) {
        errors.push(format!("{location}.n: duplicate group number {number}"));
    }
}

fn validate_group_text(object: &Map<String, Value>, location: &str, errors: &mut Vec<String>) {
    if !is_nonempty_str(object.get("kind")) {
        errors.push(format!("{location}.kind: must be a non-empty string"));
    }
    let ticket = object.get("ticket");
    if !is_absent_or_null(ticket) && !is_nonempty_str(ticket) {
        errors.push(format!("{location}.ticket: must be null or a non-empty string"));
    }
    if !is_nonempty_str(object.get("name")) {
        errors.push(format!("{location}.name: must be a non-empty string"));
    }
    if !object.get("orient").is_some_and(Value::is_string) {
        errors.push(format!("{location}.orient: must be a string"));
    }
}

fn validate_file(entry: &Value, location: &str, seen: &mut Seen, errors: &mut Vec<String>) {
    let Some(object) = entry.as_object() else {
        errors.push(format!("{location}: must be an object"));
        return;
    };
    check_allowed_keys(object, &["path", "tag"], location, errors);
    let path = object.get("path");
    if !is_safe_path_value(path) {
        errors.push(format!("{location}.path: must be a safe repo-relative path"));
    } else if let Some(text) = path.and_then(Value::as_str)
        && !seen.paths.insert(text.to_owned())
    {
        errors.push(format!("{location}.path: duplicate file path '{text}'"));
    }
    if !object.get("tag").is_some_and(Value::is_string) {
        errors.push(format!("{location}.tag: must be a string"));
    }
}
```

- [ ] **Step 6: Run the tests and watch them pass**

Run: `cd apps/difit-wrapper && cargo test --test protocol_conformance && cargo test protocol::validate`

Expected: the conformance binary reports `5 passed`, and the three validator unit tests pass.

- [ ] **Step 7: Lint, full suite, commit**

Run: `cd apps/difit-wrapper && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test`

```bash
git add apps/difit-wrapper/src/protocol apps/difit-wrapper/tests/protocol_conformance.rs
git commit -m "feat(difit-wrapper): validate review protocol v1 documents"
```

---

### Task 6: Closed v1 models and the protocol store

help-me-pick: implement L4 (hours=2.5 cause=known material=familiar stakes=high verified=yes)

**Files:**
- Create: `apps/difit-wrapper/src/protocol/threads.rs`, `viewed.rs`, `guide.rs`, `store.rs`, `store_tests.rs`
- Modify: `apps/difit-wrapper/src/protocol/mod.rs`
- Test: `apps/difit-wrapper/tests/protocol_conformance.rs` (round trips), `apps/difit-wrapper/tests/protocol_lock.rs` (multi-process), `src/protocol/store_tests.rs`

High risk (persistence, concurrency): run the whole-task review after the unit reviews.

- [ ] **Step 1: Write the failing round-trip and multi-process tests**

Append to `apps/difit-wrapper/tests/protocol_conformance.rs` (imports: `use dif::protocol::guide::GuideDoc; use dif::protocol::json_format::to_pretty_bytes; use dif::protocol::store::{ProtocolDoc, ReadOutcome, parse_doc}; use dif::protocol::threads::ThreadsDoc; use dif::protocol::viewed::ViewedDoc;`):

```rust
fn assert_round_trip<D: ProtocolDoc + std::fmt::Debug>(relative: &str) {
    let bytes = std::fs::read(fixtures().join(relative)).unwrap();
    let ReadOutcome::Valid { doc, .. } = parse_doc::<D>(bytes.clone()) else {
        panic!("{relative} did not parse");
    };
    assert_eq!(to_pretty_bytes(&doc).unwrap(), bytes, "{relative}");
}

#[test]
fn every_valid_fixture_round_trips_byte_for_byte() {
    for name in fixture_names("threads", "valid") {
        assert_round_trip::<ThreadsDoc>(&format!("threads/valid/{name}"));
    }
    for name in fixture_names("viewed", "valid") {
        assert_round_trip::<ViewedDoc>(&format!("viewed/valid/{name}"));
    }
    for name in fixture_names("guide", "valid") {
        assert_round_trip::<GuideDoc>(&format!("guide/valid/{name}"));
    }
}
```

The valid fixtures are written as two-space JSON with ASCII-only text and a trailing newline, so a byte-equal round trip proves key order, absent versus `null` (the `anchors-all-kinds` fixture has both), and map order are preserved.

Create `apps/difit-wrapper/tests/protocol_lock.rs`:

```rust
//! The review protocol lock across processes: this test binary re-executes
//! itself as several writers that each append threads under the lock, and
//! nothing may be lost.

use std::path::Path;
use std::process::Command;

use dif::protocol::lock::LockOptions;
use dif::protocol::store::{ReadOutcome, read_doc, update_doc};
use dif::protocol::threads::ThreadsDoc;

const DIR_VAR: &str = "DIF_LOCK_TEST_DIR";
const WRITER_VAR: &str = "DIF_LOCK_TEST_WRITER";
const WRITERS: usize = 4;
const APPENDS_PER_WRITER: usize = 15;

fn thread_json(id: &str) -> serde_json::Value {
    serde_json::json!({
        "id": id,
        "anchor": {"kind": "diff", "file": null, "side": "RIGHT", "start": null, "end": null},
        "state": "open", "outdated": false, "category": "comment",
        "messages": [{"id": format!("{id}-m"), "author": "w", "authorRole": "human",
                      "body": "b", "createdAt": "2026-12-07T00:00:00Z",
                      "updatedAt": "2026-12-07T00:00:00Z"}]
    })
}

/// Runs only as a child of `concurrent_writers_lose_nothing`.
#[test]
fn lock_writer_child() {
    let (Ok(dir), Ok(writer)) = (std::env::var(DIR_VAR), std::env::var(WRITER_VAR)) else {
        return;
    };
    let path = Path::new(&dir).join("threads.json");
    for index in 0..APPENDS_PER_WRITER {
        let thread = serde_json::from_value(thread_json(&format!("w{writer}-{index}"))).unwrap();
        update_doc::<ThreadsDoc, ()>(&path, &LockOptions::default(), |doc| doc.threads.push(thread))
            .expect("locked append");
    }
}

#[test]
fn concurrent_writers_lose_nothing() {
    let dir = tempfile::tempdir().unwrap();
    let exe = std::env::current_exe().unwrap();
    let children: Vec<_> = (0..WRITERS)
        .map(|writer| {
            Command::new(&exe)
                .args(["lock_writer_child", "--exact", "--test-threads=1"])
                .env(DIR_VAR, dir.path())
                .env(WRITER_VAR, writer.to_string())
                .spawn()
                .unwrap()
        })
        .collect();
    for mut child in children {
        assert!(child.wait().unwrap().success());
    }
    let ReadOutcome::Valid { doc, .. } = read_doc::<ThreadsDoc>(&dir.path().join("threads.json"))
    else {
        panic!("threads.json unreadable after concurrent writes");
    };
    assert_eq!(doc.threads.len(), WRITERS * APPENDS_PER_WRITER);
    let leftovers: Vec<_> = std::fs::read_dir(dir.path())
        .unwrap()
        .flatten()
        .map(|entry| entry.file_name().to_string_lossy().into_owned())
        .filter(|name| name != "threads.json")
        .collect();
    assert!(leftovers.is_empty(), "{leftovers:?}");
}
```

- [ ] **Step 2: Run them and watch them fail**

Run: `cd apps/difit-wrapper && cargo test --test protocol_conformance --test protocol_lock`

Expected: FAIL to compile with `unresolved import `dif::protocol::store`` (and `threads`, `viewed`, `guide`).

- [ ] **Step 3: Implement the thread model**

Create `apps/difit-wrapper/src/protocol/threads.rs`:

```rust
//! The closed v1 `threads.json` model. Keys serialize in schema order and
//! tri-state fields keep absent, `null`, and values exactly as read.

use serde::{Deserialize, Serialize};

use super::tri::Tri;

/// `threads.json`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ThreadsDoc {
    /// Always 1.
    pub version: u32,
    /// Local review threads, in file order.
    pub threads: Vec<Thread>,
}

/// One local review thread.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Thread {
    /// Thread id (its own uniqueness namespace).
    pub id: String,
    /// Where the thread points.
    pub anchor: Anchor,
    /// Open or resolved.
    pub state: ThreadState,
    /// Set by a tool that re-anchors; preserved verbatim here.
    pub outdated: bool,
    /// Comment, finding, or explainer.
    pub category: Category,
    /// Optional severity.
    #[serde(default, skip_serializing_if = "Option::is_none", with = "super::tri")]
    pub severity: Tri<Severity>,
    /// Non-empty, in order.
    pub messages: Vec<Message>,
}

/// A thread anchor.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Anchor {
    /// Line, range, file, or diff.
    pub kind: AnchorKind,
    /// The file (`null` or absent for a diff anchor).
    #[serde(default, skip_serializing_if = "Option::is_none", with = "super::tri")]
    pub file: Tri<String>,
    /// LEFT (old) or RIGHT (new).
    pub side: Side,
    /// First line.
    #[serde(default, skip_serializing_if = "Option::is_none", with = "super::tri")]
    pub start: Tri<u64>,
    /// Last line.
    #[serde(default, skip_serializing_if = "Option::is_none", with = "super::tri")]
    pub end: Tri<u64>,
    /// The commit the anchor was made against.
    #[serde(default, skip_serializing_if = "Option::is_none", with = "super::tri")]
    pub commit: Tri<String>,
    /// The code the anchor covered.
    #[serde(default, skip_serializing_if = "Option::is_none", with = "super::tri")]
    pub snapshot: Tri<String>,
}

/// One message.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Message {
    /// Message id, unique across the whole file.
    pub id: String,
    /// Display author.
    pub author: String,
    /// Human or agent.
    pub author_role: AuthorRole,
    /// Non-empty body.
    pub body: String,
    /// RFC 3339 with a zone.
    pub created_at: String,
    /// RFC 3339 with a zone.
    pub updated_at: String,
}

/// Thread state.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ThreadState {
    /// Open.
    Open,
    /// Resolved.
    Resolved,
}

/// Thread category.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Category {
    /// A plain comment.
    Comment,
    /// A review finding.
    Finding,
    /// An explainer.
    Explainer,
}

/// Finding severity.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Severity {
    /// Critical.
    Critical,
    /// High.
    High,
    /// Medium.
    Medium,
    /// Low.
    Low,
    /// Nit.
    Nit,
}

/// Who wrote a message.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AuthorRole {
    /// A person.
    Human,
    /// An agent.
    Agent,
}

/// Anchor kind.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AnchorKind {
    /// One line.
    Line,
    /// A line range.
    Range,
    /// A whole file.
    File,
    /// The whole diff.
    Diff,
}

/// Diff side.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum Side {
    /// The old side.
    Left,
    /// The new side.
    Right,
}

impl ThreadsDoc {
    /// The empty document a missing file reads as.
    #[must_use]
    pub const fn empty() -> Self {
        Self {
            version: 1,
            threads: Vec::new(),
        }
    }

    /// The thread with `id`.
    #[must_use]
    pub fn thread(&self, id: &str) -> Option<&Thread> {
        self.threads.iter().find(|thread| thread.id == id)
    }

    /// Whether any thread holds a message with `id`.
    #[must_use]
    pub fn contains_message(&self, id: &str) -> bool {
        self.threads
            .iter()
            .any(|thread| thread.messages.iter().any(|message| message.id == id))
    }
}

impl Thread {
    /// Whether the thread is open.
    #[must_use]
    pub fn is_open(&self) -> bool {
        self.state == ThreadState::Open
    }
}

impl Category {
    /// The JSON name.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Comment => "comment",
            Self::Finding => "finding",
            Self::Explainer => "explainer",
        }
    }
}

impl Severity {
    /// The JSON name.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Critical => "critical",
            Self::High => "high",
            Self::Medium => "medium",
            Self::Low => "low",
            Self::Nit => "nit",
        }
    }
}
```

- [ ] **Step 4: Implement the viewed and guide models**

Create `apps/difit-wrapper/src/protocol/viewed.rs`:

```rust
//! The closed v1 `viewed.json` model. `files` keeps its key order, so a
//! rewrite never reorders entries another tool wrote.

use std::fmt;

use serde::de::{MapAccess, Visitor};
use serde::ser::SerializeMap;
use serde::{Deserialize, Deserializer, Serialize, Serializer};

/// `viewed.json`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ViewedDoc {
    /// Always 1.
    pub version: u32,
    /// Entries by safe repo-relative path, in file order.
    pub files: ViewedFiles,
}

/// One file's viewed entry.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ViewedEntry {
    /// VIEWED, UNVIEWED, or DISMISSED.
    pub state: ViewedStatus,
    /// `null`, `"deleted"`, or `"sha256:<hex>"`.
    pub content_hash: Option<String>,
    /// RFC 3339 with a zone.
    pub updated_at: String,
    /// Local or GitHub.
    pub source: ViewedSource,
}

/// Viewed state.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum ViewedStatus {
    /// Viewed at `contentHash`.
    Viewed,
    /// Not viewed.
    Unviewed,
    /// Viewed once, changed since.
    Dismissed,
}

/// Who last set an entry.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ViewedSource {
    /// A local tool or viewer.
    Local,
    /// A GitHub pull.
    Github,
}

/// An insertion-ordered map of viewed entries.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ViewedFiles(Vec<(String, ViewedEntry)>);

impl ViewedFiles {
    /// The entry for `path`.
    #[must_use]
    pub fn get(&self, path: &str) -> Option<&ViewedEntry> {
        self.0.iter().find(|(key, _)| key == path).map(|(_, entry)| entry)
    }

    /// Replace `path`'s entry in place, or append it.
    pub fn insert(&mut self, path: String, entry: ViewedEntry) {
        match self.0.iter_mut().find(|(key, _)| *key == path) {
            Some((_, existing)) => *existing = entry,
            None => self.0.push((path, entry)),
        }
    }

    /// Entries in order.
    pub fn iter(&self) -> impl Iterator<Item = (&str, &ViewedEntry)> {
        self.0.iter().map(|(path, entry)| (path.as_str(), entry))
    }

    /// Mutable entries in order.
    pub fn iter_mut(&mut self) -> impl Iterator<Item = (&str, &mut ViewedEntry)> {
        self.0.iter_mut().map(|(path, entry)| (path.as_str(), entry))
    }

    /// How many entries.
    #[must_use]
    pub fn len(&self) -> usize {
        self.0.len()
    }

    /// Whether there are none.
    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.0.is_empty()
    }
}

impl Serialize for ViewedFiles {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        let mut map = serializer.serialize_map(Some(self.0.len()))?;
        for (path, entry) in &self.0 {
            map.serialize_entry(path, entry)?;
        }
        map.end()
    }
}

impl<'de> Deserialize<'de> for ViewedFiles {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer.deserialize_map(FilesVisitor)
    }
}

struct FilesVisitor;

impl<'de> Visitor<'de> for FilesVisitor {
    type Value = ViewedFiles;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("a map of viewed entries")
    }

    fn visit_map<A: MapAccess<'de>>(self, mut access: A) -> Result<ViewedFiles, A::Error> {
        let mut files = ViewedFiles::default();
        while let Some((path, entry)) = access.next_entry::<String, ViewedEntry>()? {
            files.insert(path, entry);
        }
        Ok(files)
    }
}

impl ViewedDoc {
    /// The empty document a missing file reads as.
    #[must_use]
    pub fn empty() -> Self {
        Self {
            version: 1,
            files: ViewedFiles::default(),
        }
    }
}
```

Create `apps/difit-wrapper/src/protocol/guide.rs`:

```rust
//! The closed v1 `guide.json` model. The app reads it and never writes it.

use serde::{Deserialize, Serialize};

use super::tri::Tri;

/// `guide.json`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GuideDoc {
    /// Always 1.
    pub version: u32,
    /// The comparison the guide was written for.
    pub comparison: String,
    /// When it was generated.
    pub generated_at: String,
    /// Ordered groups.
    pub groups: Vec<GuideGroup>,
}

/// One guide group.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct GuideGroup {
    /// Unique 1-based number.
    pub n: u32,
    /// Free-form kind (`generated` marks review-not-required files).
    pub kind: String,
    /// Optional ticket key.
    #[serde(default, skip_serializing_if = "Option::is_none", with = "super::tri")]
    pub ticket: Tri<String>,
    /// Group name.
    pub name: String,
    /// One-line orientation.
    pub orient: String,
    /// Files, unique across every group.
    pub files: Vec<GuideFile>,
}

/// One guide file.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct GuideFile {
    /// Safe repo-relative path.
    pub path: String,
    /// Short reviewer-facing note.
    pub tag: String,
}

impl GuideDoc {
    /// Every guide path, in group then file order.
    #[must_use]
    pub fn paths(&self) -> Vec<String> {
        self.groups
            .iter()
            .flat_map(|group| group.files.iter().map(|file| file.path.clone()))
            .collect()
    }
}
```

- [ ] **Step 5: Implement the store**

Create `apps/difit-wrapper/src/protocol/store.rs`:

```rust
//! Version-gated reads and locked read-modify-write updates of protocol
//! documents. A missing file reads as the empty document and is not created
//! by a read. A corrupt or newer file is never overwritten. An update re-reads
//! the file under its lock, so a concurrent writer's change is kept.

use std::fs;
use std::io;
use std::path::Path;
use std::time::SystemTime;

use serde::Serialize;
use serde::de::DeserializeOwned;
use serde_json::Value;

use super::guide::GuideDoc;
use super::lock::{self, LockError, LockOptions};
use super::threads::ThreadsDoc;
use super::validate::{self, Verdict};
use super::viewed::ViewedDoc;
use super::{fs_secure, json_format};

/// A protocol document the store can read and write.
pub trait ProtocolDoc: Serialize + DeserializeOwned + Clone + PartialEq {
    /// The document a missing file reads as.
    fn empty() -> Self;
    /// Validate the decoded JSON.
    fn validate(value: &Value) -> Verdict;
}

impl ProtocolDoc for ThreadsDoc {
    fn empty() -> Self {
        Self::empty()
    }
    fn validate(value: &Value) -> Verdict {
        validate::validate_threads(value)
    }
}

impl ProtocolDoc for ViewedDoc {
    fn empty() -> Self {
        Self::empty()
    }
    fn validate(value: &Value) -> Verdict {
        validate::validate_viewed(value)
    }
}

impl ProtocolDoc for GuideDoc {
    fn empty() -> Self {
        Self {
            version: 1,
            comparison: String::new(),
            generated_at: String::new(),
            groups: Vec::new(),
        }
    }
    fn validate(value: &Value) -> Verdict {
        validate::validate_guide(value)
    }
}

/// A file's modification time and size, compared each tick to decide whether
/// to read it again.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct FileStamp {
    modified: Option<SystemTime>,
    len: u64,
}

/// The current stamp of `path`, or `None` when it is missing.
#[must_use]
pub fn stamp(path: &Path) -> Option<FileStamp> {
    let meta = fs::metadata(path).ok()?;
    Some(FileStamp {
        modified: meta.modified().ok(),
        len: meta.len(),
    })
}

/// What reading a document found.
#[derive(Debug, Clone, PartialEq)]
pub enum ReadOutcome<D> {
    /// No file.
    Missing,
    /// A valid v1 document and the exact bytes read.
    Valid {
        /// The document.
        doc: D,
        /// The file's bytes.
        bytes: Vec<u8>,
    },
    /// Unparsable, a missing or lower version, or a broken invariant.
    Corrupt(String),
    /// A version above 1.
    Newer(String),
}

/// Read and validate `path`.
#[must_use]
pub fn read_doc<D: ProtocolDoc>(path: &Path) -> ReadOutcome<D> {
    match fs::read(path) {
        Ok(bytes) => parse_doc(bytes),
        Err(error) if error.kind() == io::ErrorKind::NotFound => ReadOutcome::Missing,
        Err(error) => ReadOutcome::Corrupt(format!("could not read {}: {error}", path.display())),
    }
}

/// Validate and decode `bytes` (never [`ReadOutcome::Missing`]).
#[must_use]
pub fn parse_doc<D: ProtocolDoc>(bytes: Vec<u8>) -> ReadOutcome<D> {
    let value: Value = match serde_json::from_slice(&bytes) {
        Ok(value) => value,
        Err(error) => {
            return ReadOutcome::Corrupt(format!(
                "invalid JSON at line {} col {}: {error}",
                error.line(),
                error.column()
            ));
        }
    };
    match D::validate(&value) {
        Verdict::Newer(message) => return ReadOutcome::Newer(message),
        Verdict::Invalid(errors) => return ReadOutcome::Corrupt(errors.join("; ")),
        Verdict::Valid => {}
    }
    match serde_json::from_slice::<D>(&bytes) {
        Ok(doc) => ReadOutcome::Valid { doc, bytes },
        Err(error) => ReadOutcome::Corrupt(error.to_string()),
    }
}

/// Why an update wrote nothing.
#[derive(Debug)]
pub enum StoreError {
    /// The lock could not be taken.
    Lock(LockError),
    /// The file on disk is corrupt.
    Corrupt(String),
    /// The file on disk is a newer version.
    Newer(String),
    /// The change would produce an invalid document.
    Invalid(Vec<String>),
    /// Writing failed.
    Io(io::Error),
}

impl std::fmt::Display for StoreError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Lock(error) => write!(formatter, "{error}"),
            Self::Corrupt(message) | Self::Newer(message) => write!(formatter, "{message}"),
            Self::Invalid(errors) => write!(formatter, "invalid change: {}", errors.join("; ")),
            Self::Io(error) => write!(formatter, "{error}"),
        }
    }
}

/// The outcome of a successful update.
#[derive(Debug)]
pub struct Written<R> {
    /// What the change closure returned.
    pub result: R,
    /// The file's bytes after the update.
    pub bytes: Vec<u8>,
    /// Whether the document changed (and so was written).
    pub changed: bool,
}

/// Lock `path`, re-read it, apply `change` to that fresh copy, validate the
/// whole document, and write it atomically when it changed.
pub fn update_doc<D: ProtocolDoc, R>(
    path: &Path,
    options: &LockOptions,
    change: impl FnOnce(&mut D) -> R,
) -> Result<Written<R>, StoreError> {
    let _guard = lock::acquire(&lock::lock_path_for(path), options).map_err(StoreError::Lock)?;
    let (before, before_bytes) = match read_doc::<D>(path) {
        ReadOutcome::Missing => (D::empty(), None),
        ReadOutcome::Valid { doc, bytes } => (doc, Some(bytes)),
        ReadOutcome::Corrupt(message) => return Err(StoreError::Corrupt(message)),
        ReadOutcome::Newer(message) => return Err(StoreError::Newer(message)),
    };
    let mut doc = before.clone();
    let result = change(&mut doc);
    if before_bytes.is_some() && doc == before {
        let bytes = before_bytes.unwrap_or_default();
        return Ok(Written { result, bytes, changed: false });
    }
    let bytes = checked_bytes(&doc)?;
    fs_secure::write_atomic(path, &bytes).map_err(StoreError::Io)?;
    Ok(Written { result, bytes, changed: true })
}

fn checked_bytes<D: ProtocolDoc>(doc: &D) -> Result<Vec<u8>, StoreError> {
    let bytes = json_format::to_pretty_bytes(doc).map_err(|error| StoreError::Invalid(vec![error.to_string()]))?;
    let value: Value = serde_json::from_slice(&bytes).map_err(|error| StoreError::Invalid(vec![error.to_string()]))?;
    match D::validate(&value) {
        Verdict::Valid => Ok(bytes),
        Verdict::Newer(message) => Err(StoreError::Invalid(vec![message])),
        Verdict::Invalid(errors) => Err(StoreError::Invalid(errors)),
    }
}

#[cfg(test)]
#[path = "store_tests.rs"]
mod tests;
```

Add to `src/protocol/mod.rs`: `pub mod guide; pub mod store; pub mod threads; pub mod viewed;` (alphabetical with the rest).

- [ ] **Step 6: Write the store unit tests**

Create `apps/difit-wrapper/src/protocol/store_tests.rs`:

```rust
//! Tests for [`super`] (the protocol store).

use std::os::unix::fs::PermissionsExt;
use std::time::Duration;

use super::*;
use crate::protocol::threads::{AuthorRole, Message};

const ONE_THREAD: &str = "{\n  \"version\": 1,\n  \"threads\": [\n    {\n      \"id\": \"t1\",\n      \"anchor\": {\n        \"kind\": \"diff\",\n        \"side\": \"RIGHT\"\n      },\n      \"state\": \"open\",\n      \"outdated\": false,\n      \"category\": \"comment\",\n      \"messages\": [\n        {\n          \"id\": \"m1\",\n          \"author\": \"jp\",\n          \"authorRole\": \"human\",\n          \"body\": \"caf\\u00e9\",\n          \"createdAt\": \"2026-12-07T00:00:00Z\",\n          \"updatedAt\": \"2026-12-07T00:00:00Z\"\n        }\n      ]\n    }\n  ]\n}\n";

fn reply(id: &str, body: &str) -> Message {
    Message {
        id: id.to_owned(),
        author: "claude".to_owned(),
        author_role: AuthorRole::Agent,
        body: body.to_owned(),
        created_at: "2026-12-07T00:01:00Z".to_owned(),
        updated_at: "2026-12-07T00:01:00Z".to_owned(),
    }
}

fn quick() -> LockOptions {
    LockOptions {
        timeout: Duration::from_millis(150),
        stale_after: Duration::from_secs(30),
    }
}

#[test]
fn a_missing_file_reads_as_missing_and_an_update_creates_it_owner_only() {
    let tmp = tempfile::tempdir().unwrap();
    let path = tmp.path().join("threads.json");
    assert_eq!(read_doc::<ThreadsDoc>(&path), ReadOutcome::Missing);
    assert!(!path.exists(), "a read never creates the file");
    let written = update_doc::<ThreadsDoc, ()>(&path, &quick(), |_| {}).unwrap();
    assert!(written.changed);
    assert_eq!(std::fs::read(&path).unwrap(), b"{\n  \"version\": 1,\n  \"threads\": []\n}\n");
    assert_eq!(std::fs::metadata(&path).unwrap().permissions().mode() & 0o777, 0o600);
    assert!(!tmp.path().join("threads.lock").exists());
}

#[test]
fn corrupt_and_newer_files_are_reported_and_never_overwritten() {
    let tmp = tempfile::tempdir().unwrap();
    let path = tmp.path().join("threads.json");
    for (bytes, newer) in [(&b"{not json"[..], false), (&b"{\"version\": 2, \"threads\": []}\n"[..], true)] {
        std::fs::write(&path, bytes).unwrap();
        let outcome = read_doc::<ThreadsDoc>(&path);
        assert_eq!(matches!(outcome, ReadOutcome::Newer(_)), newer);
        let error = update_doc::<ThreadsDoc, ()>(&path, &quick(), |doc| doc.threads.clear()).unwrap_err();
        assert!(matches!(error, StoreError::Corrupt(_) | StoreError::Newer(_)));
        assert_eq!(std::fs::read(&path).unwrap(), bytes, "never overwritten");
    }
}

#[test]
fn an_unchanged_document_is_not_rewritten_even_in_another_format() {
    let tmp = tempfile::tempdir().unwrap();
    let path = tmp.path().join("threads.json");
    std::fs::write(&path, ONE_THREAD).unwrap();
    let written = update_doc::<ThreadsDoc, ()>(&path, &quick(), |_| {}).unwrap();
    assert!(!written.changed);
    assert_eq!(std::fs::read_to_string(&path).unwrap(), ONE_THREAD, "the \\u escape survives");
}

#[test]
fn an_update_keeps_unrelated_fields_and_appends_in_order() {
    let tmp = tempfile::tempdir().unwrap();
    let path = tmp.path().join("threads.json");
    std::fs::write(&path, ONE_THREAD).unwrap();
    update_doc::<ThreadsDoc, ()>(&path, &quick(), |doc| doc.threads[0].messages.push(reply("m2", "ok"))).unwrap();
    let text = std::fs::read_to_string(&path).unwrap();
    assert!(!text.contains("\"file\""), "an absent anchor key stays absent: {text}");
    assert!(text.contains("caf\u{e9}"), "non-ASCII is written raw");
    let ReadOutcome::Valid { doc, .. } = read_doc::<ThreadsDoc>(&path) else { panic!() };
    let ids: Vec<_> = doc.threads[0].messages.iter().map(|m| m.id.as_str()).collect();
    assert_eq!(ids, ["m1", "m2"]);
}

#[test]
fn a_change_that_breaks_an_invariant_writes_nothing() {
    let tmp = tempfile::tempdir().unwrap();
    let path = tmp.path().join("threads.json");
    std::fs::write(&path, ONE_THREAD).unwrap();
    let error = update_doc::<ThreadsDoc, ()>(&path, &quick(), |doc| doc.threads[0].messages.push(reply("m1", "dup"))).unwrap_err();
    let StoreError::Invalid(errors) = error else { panic!("expected Invalid") };
    assert!(errors.join(";").contains("duplicate message id"));
    assert_eq!(std::fs::read_to_string(&path).unwrap(), ONE_THREAD);
}

#[test]
fn a_held_lock_surfaces_as_a_lock_error() {
    let tmp = tempfile::tempdir().unwrap();
    let path = tmp.path().join("viewed.json");
    let _held = lock::acquire(&tmp.path().join("viewed.lock"), &quick()).unwrap();
    let error = update_doc::<ViewedDoc, ()>(&path, &quick(), |_| {}).unwrap_err();
    assert!(matches!(error, StoreError::Lock(LockError::Timeout { .. })));
}

#[test]
fn a_stamp_moves_when_the_file_is_replaced() {
    let tmp = tempfile::tempdir().unwrap();
    let path = tmp.path().join("threads.json");
    assert_eq!(stamp(&path), None);
    std::fs::write(&path, "a").unwrap();
    let before = stamp(&path);
    std::fs::write(&path, "bb").unwrap();
    assert_ne!(stamp(&path), before);
}
```

- [ ] **Step 7: Run every new test and watch it pass**

Run: `cd apps/difit-wrapper && cargo test protocol::store && cargo test --test protocol_conformance --test protocol_lock`

Expected: the store tests pass (`7 passed`), the conformance binary reports `6 passed`, and `protocol_lock` reports `2 passed` (`lock_writer_child` passes as a no-op in the parent run).

- [ ] **Step 8: Lint, full suite, commit**

Run: `cd apps/difit-wrapper && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test`

```bash
git add apps/difit-wrapper/src/protocol apps/difit-wrapper/tests/protocol_conformance.rs apps/difit-wrapper/tests/protocol_lock.rs
git commit -m "feat(difit-wrapper): add closed v1 models and the locked protocol store"
```

---
### Task 7: Viewer-private state

help-me-pick: implement L2 (hours=1.5 cause=known material=familiar stakes=published verified=yes)

**Files:**
- Create: `apps/difit-wrapper/src/viewer_state/mod.rs`, `paths.rs`, `storage.rs`, `runtime.rs`, `llm_session.rs`, `legacy.rs`
- Move: `apps/difit-wrapper/src/inject/held.rs` -> `apps/difit-wrapper/src/viewer_state/held.rs`
- Modify: `apps/difit-wrapper/src/lib.rs`, `apps/difit-wrapper/src/inject/mod.rs`, `apps/difit-wrapper/src/tui/startup/mod.rs`, `apps/difit-wrapper/src/tui/app/mod.rs`, `apps/difit-wrapper/src/tui/app/review_surface.rs` (imports and `HeldComments::load` calls only)
- Test: unit tests in each new file

The launch path still uses the legacy files until the cutover; only `HeldComments` moves now (its writes become `0600` atomic writes).

- [ ] **Step 1: Write the failing tests**

Create `apps/difit-wrapper/src/viewer_state/mod.rs`:

```rust
//! Viewer-private state under `<reviewDir>/.difit-wrapper/`: the GitHub sync
//! record, held comment ids, runtime metadata, and LLM session ids. No skill
//! or other viewer reads anything in this directory.

pub mod held;
pub mod legacy;
pub mod llm_session;
pub mod paths;
pub mod runtime;
pub mod storage;
```

Add `pub mod viewer_state;` to `src/lib.rs` (alphabetical, after `pub mod tui;` and before `pub mod web;`).

Create `apps/difit-wrapper/src/viewer_state/paths.rs` with only its test:

```rust
//! The private directory layout.

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_private_file_lives_in_the_dot_directory() {
        let viewer = ViewerPaths::new(Path::new("/s/r/b/dot"));
        assert_eq!(viewer.dir, PathBuf::from("/s/r/b/dot/.difit-wrapper"));
        assert_eq!(viewer.github, viewer.dir.join("github.json"));
        assert_eq!(viewer.held, viewer.dir.join("held.json"));
        assert_eq!(viewer.session, viewer.dir.join("session.json"));
        assert_eq!(viewer.llm_session(AgentKind::Claude), viewer.dir.join("claude-session"));
        assert_eq!(viewer.llm_session(AgentKind::Codex), viewer.dir.join("codex-session"));
    }
}
```

Create `apps/difit-wrapper/src/viewer_state/storage.rs` with only its tests:

```rust
//! Preparing the review and private directories.

#[cfg(test)]
mod tests {
    use std::os::unix::fs::PermissionsExt;

    use super::*;
    use crate::protocol::addressing::{AddressInputs, create_review_paths_from_inputs};

    fn paths_under(state: &Path) -> ReviewPaths {
        let state_text = state.display().to_string();
        create_review_paths_from_inputs(&AddressInputs {
            xdg_state_home: Some(&state_text),
            home: Path::new("/nonexistent-home"),
            origin_url: Some("git@github.com:o/r.git"),
            common_git_dir: Path::new("/w/r/.git"),
            branch: "feat/x",
            comparison: "develop",
        })
        .unwrap()
    }

    #[test]
    fn prepares_owner_only_review_and_private_directories() {
        let tmp = tempfile::tempdir().unwrap();
        let storage = ReviewStorage::prepare(paths_under(&tmp.path().join("state")));
        assert!(storage.is_ready());
        for dir in [&storage.paths.review_dir, &storage.viewer.dir] {
            let mode = std::fs::metadata(dir).unwrap().permissions().mode() & 0o777;
            assert_eq!(mode, 0o700, "{}", dir.display());
        }
        assert!(storage.when_ready(&storage.viewer.held).is_some());
    }

    #[test]
    fn an_uncreatable_directory_disables_storage_with_the_path_and_error() {
        let tmp = tempfile::tempdir().unwrap();
        std::fs::write(tmp.path().join("state"), "a file, not a directory").unwrap();
        let storage = ReviewStorage::prepare(paths_under(&tmp.path().join("state")));
        let StorageStatus::Disabled(reason) = &storage.status else {
            panic!("expected disabled storage");
        };
        assert!(reason.contains(&storage.paths.review_dir.display().to_string()), "{reason}");
        assert!(storage.when_ready(&storage.viewer.held).is_none());
    }
}
```

Create `apps/difit-wrapper/src/viewer_state/runtime.rs` with only its test:

```rust
//! Runtime metadata for this launch.

#[cfg(test)]
mod tests {
    use std::os::unix::fs::PermissionsExt;

    use super::*;

    #[test]
    fn writes_only_runtime_fields_owner_only_and_removes_cleanly() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("session.json");
        let meta = RuntimeMeta {
            pid: 7,
            difit_port: 4600,
            shell_port: 4601,
            shell_url: "http://127.0.0.1:4601/".to_owned(),
            comparison: "develop".to_owned(),
            started_at: "2026-12-07T00:00:00Z".to_owned(),
        };
        write(&path, &meta).unwrap();
        let value: serde_json::Value =
            serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        let keys: Vec<_> = value.as_object().unwrap().keys().cloned().collect();
        assert_eq!(keys, ["comparison", "difitPort", "pid", "shellPort", "shellUrl", "startedAt"]);
        assert_eq!(std::fs::metadata(&path).unwrap().permissions().mode() & 0o777, 0o600);
        remove(&path);
        assert!(!path.exists());
        remove(&path);
    }
}
```

(`keys` comes back sorted because `serde_json::Map` is ordered by key.)

Create `apps/difit-wrapper/src/viewer_state/llm_session.rs` with only its test:

```rust
//! Remembered LLM session ids.

#[cfg(test)]
mod tests {
    use std::os::unix::fs::PermissionsExt;

    use super::*;

    #[test]
    fn a_saved_id_reads_back_trimmed_and_owner_only() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("claude-session");
        assert_eq!(read_session_id(&path), None);
        write_session_id(&path, "abc-123").unwrap();
        assert_eq!(read_session_id(&path).as_deref(), Some("abc-123"));
        assert_eq!(std::fs::metadata(&path).unwrap().permissions().mode() & 0o777, 0o600);
        std::fs::write(&path, "  \n").unwrap();
        assert_eq!(read_session_id(&path), None);
    }
}
```

Create `apps/difit-wrapper/src/viewer_state/legacy.rs` with only its tests:

```rust
//! The legacy `.difit/` transcript notice.

#[cfg(test)]
mod tests {
    use std::os::unix::fs::PermissionsExt;

    use super::*;

    #[test]
    fn names_the_transcript_by_the_old_slug_rules() {
        let path = legacy_transcript_path(Path::new("/r"), "Feat/Share", &ComparisonKey::parse("develop"));
        assert_eq!(path, PathBuf::from("/r/.difit/feat-share-difit-at-develop.json"));
        let dot = legacy_transcript_path(Path::new("/r"), "x", &ComparisonKey::Uncommitted);
        assert_eq!(dot, PathBuf::from("/r/.difit/x-difit-dot.json"));
    }

    #[test]
    fn notices_an_existing_transcript_without_reading_it() {
        let tmp = tempfile::tempdir().unwrap();
        let comparison = ComparisonKey::parse("develop");
        assert_eq!(legacy_notice(tmp.path(), "feat/x", &comparison), None);
        let path = legacy_transcript_path(tmp.path(), "feat/x", &comparison);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(&path, "[]").unwrap();
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o000)).unwrap();
        let notice = legacy_notice(tmp.path(), "feat/x", &comparison).unwrap();
        assert!(notice.contains("left untouched"), "{notice}");
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600)).unwrap();
    }
}
```

Move the held comments module:

```bash
git mv apps/difit-wrapper/src/inject/held.rs apps/difit-wrapper/src/viewer_state/held.rs
```

Remove `pub mod held;` from `src/inject/mod.rs`. Change `use crate::inject::held::HeldComments;` to `use crate::viewer_state::held::HeldComments;` in `src/tui/startup/mod.rs`, `src/tui/app/mod.rs`, and `src/tui/app/review_surface.rs`. In `held.rs`, update the tests to call `HeldComments::load(Some(path.clone()))` / `load(Some(path))`, and add:

```rust
    #[test]
    fn saved_ids_are_owner_only_and_an_in_memory_queue_writes_nothing() {
        use std::os::unix::fs::PermissionsExt;
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("held.json");
        HeldComments::load(Some(path.clone())).save(&ids(&["m1"]));
        assert_eq!(std::fs::metadata(&path).unwrap().permissions().mode() & 0o777, 0o600);
        let mut in_memory = HeldComments::load(None);
        in_memory.save(&ids(&["m2"]));
        assert_eq!(in_memory.ids(), ids(&["m2"]));
    }
```

- [ ] **Step 2: Run them and watch them fail**

Run: `cd apps/difit-wrapper && cargo test viewer_state::`

Expected: FAIL to compile with `cannot find type `ViewerPaths``, `ReviewStorage`, `RuntimeMeta`, `cannot find function `read_session_id``, `legacy_transcript_path`, and a type mismatch on `HeldComments::load(Some(...))`.

- [ ] **Step 3: Implement the private layout and storage preparation**

Add above the test in `paths.rs`:

```rust
//! The viewer-private directory `<reviewDir>/.difit-wrapper/` and its files.

use std::path::{Path, PathBuf};

use crate::session::AgentKind;

/// The private directory's name inside the review directory.
pub const PRIVATE_DIR_NAME: &str = ".difit-wrapper";

/// Every private path for one review.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ViewerPaths {
    /// `<reviewDir>/.difit-wrapper`.
    pub dir: PathBuf,
    /// The GitHub registry, offline queues, and PR comment content.
    pub github: PathBuf,
    /// Message ids held for "Send all".
    pub held: PathBuf,
    /// Runtime metadata for the running launch.
    pub session: PathBuf,
    /// The Claude session id.
    pub claude_session: PathBuf,
    /// The Codex session id.
    pub codex_session: PathBuf,
}

impl ViewerPaths {
    /// The private paths inside `review_dir`.
    #[must_use]
    pub fn new(review_dir: &Path) -> Self {
        let dir = review_dir.join(PRIVATE_DIR_NAME);
        Self {
            github: dir.join("github.json"),
            held: dir.join("held.json"),
            session: dir.join("session.json"),
            claude_session: dir.join("claude-session"),
            codex_session: dir.join("codex-session"),
            dir,
        }
    }

    /// The session id file for `agent`.
    #[must_use]
    pub fn llm_session(&self, agent: AgentKind) -> &Path {
        match agent {
            AgentKind::Claude => &self.claude_session,
            AgentKind::Codex => &self.codex_session,
        }
    }
}
```

Add above the tests in `storage.rs`:

```rust
//! Preparing the review directory and its private directory at launch. When
//! they cannot be created, storage is disabled for the session: difit and the
//! shell still run, but nothing is written under the review state root.

use std::path::{Path, PathBuf};

use super::paths::ViewerPaths;
use crate::protocol::addressing::ReviewPaths;
use crate::protocol::fs_secure;

/// Whether this launch may write review state.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum StorageStatus {
    /// Both directories exist with mode `0700`.
    Ready,
    /// Creation failed: the review directory and the error.
    Disabled(String),
}

/// The canonical and private locations of one review, and whether they are usable.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReviewStorage {
    /// Canonical paths.
    pub paths: ReviewPaths,
    /// Private paths.
    pub viewer: ViewerPaths,
    /// Ready or disabled.
    pub status: StorageStatus,
}

impl ReviewStorage {
    /// Create the review and private directories (`0700`) for `paths`.
    #[must_use]
    pub fn prepare(paths: ReviewPaths) -> Self {
        let viewer = ViewerPaths::new(&paths.review_dir);
        let created = fs_secure::ensure_secure_dir(&paths.xdg_state_root, &paths.review_dir)
            .and_then(|()| fs_secure::ensure_secure_dir(&paths.review_dir, &viewer.dir));
        let status = match created {
            Ok(()) => StorageStatus::Ready,
            Err(error) => StorageStatus::Disabled(format!(
                "{}: {error}",
                paths.review_dir.display()
            )),
        };
        Self { paths, viewer, status }
    }

    /// Whether review state may be written.
    #[must_use]
    pub const fn is_ready(&self) -> bool {
        matches!(self.status, StorageStatus::Ready)
    }

    /// `path` when storage is ready, else `None` (keep that state in memory).
    #[must_use]
    pub fn when_ready(&self, path: &Path) -> Option<PathBuf> {
        self.is_ready().then(|| path.to_path_buf())
    }
}
```

- [ ] **Step 4: Implement runtime metadata, session ids, the legacy notice, and held writes**

Add above the test in `runtime.rs`:

```rust
//! `session.json`: runtime metadata for the running launch. It replaces the
//! legacy `.difit/.session-*.json` file and carries no transcript path,
//! control port, or comparison update URL.

use std::io;
use std::path::Path;

use serde::Serialize;

use crate::protocol::{fs_secure, json_format};

/// What a running launch records about itself.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeMeta {
    /// The `dif` process id.
    pub pid: u32,
    /// The difit port.
    pub difit_port: u16,
    /// The web shell port.
    pub shell_port: u16,
    /// The URL opened in the browser.
    pub shell_url: String,
    /// The canonical comparison.
    pub comparison: String,
    /// When the launch started (UTC).
    pub started_at: String,
}

/// Write `meta` to `path` (`0600`, atomic).
pub fn write(path: &Path, meta: &RuntimeMeta) -> io::Result<()> {
    let bytes = json_format::to_pretty_bytes(meta).map_err(io::Error::other)?;
    fs_secure::write_atomic(path, &bytes)
}

/// Remove `path`, ignoring any failure (best effort on exit).
pub fn remove(path: &Path) {
    let _ = fs_secure::remove_if_exists(path);
}
```

Add above the test in `llm_session.rs`:

```rust
//! Remembered LLM session ids (`claude-session`, `codex-session`), so a
//! relaunch can resume the same conversation.

use std::io;
use std::path::Path;

use crate::protocol::fs_secure;

/// The saved id, trimmed, or `None` when missing or blank.
#[must_use]
pub fn read_session_id(path: &Path) -> Option<String> {
    let id = std::fs::read_to_string(path).ok()?.trim().to_owned();
    (!id.is_empty()).then_some(id)
}

/// Save `id` (`0600`, atomic).
pub fn write_session_id(path: &Path, id: &str) -> io::Result<()> {
    fs_secure::write_atomic(path, id.as_bytes())
}
```

Add above the tests in `legacy.rs`:

```rust
//! The one log line shown when the repository still holds a legacy `.difit/`
//! transcript for this branch and comparison. `dif` never reads, imports,
//! or deletes legacy review files.

use std::path::{Path, PathBuf};

use crate::comparison::ComparisonKey;

/// The legacy transcript path under the old slug rules.
#[must_use]
pub fn legacy_transcript_path(repo_root: &Path, branch: &str, comparison: &ComparisonKey) -> PathBuf {
    let branch_slug = non_empty_or(legacy_slugify(branch), "branch");
    let raw_scope = comparison
        .difit_args()
        .join(" ")
        .to_lowercase()
        .replace('@', "at")
        .replace('.', "dot");
    let scope_slug = non_empty_or(legacy_slugify(&raw_scope), "diff");
    repo_root
        .join(".difit")
        .join(format!("{branch_slug}-difit-{scope_slug}.json"))
}

/// The notice line when a legacy transcript exists, checked by metadata only.
#[must_use]
pub fn legacy_notice(repo_root: &Path, branch: &str, comparison: &ComparisonKey) -> Option<String> {
    legacy_transcript_path(repo_root, branch, comparison)
        .is_file()
        .then(|| {
            "[dif] Legacy .difit review files were found for this review. They are left untouched and are not shown.".to_owned()
        })
}

/// The retired slug rule: Unicode lowercase, then non-ASCII-alphanumeric runs to dashes.
fn legacy_slugify(value: &str) -> String {
    let mut slug = String::with_capacity(value.len());
    let mut previous_was_dash = false;
    for character in value.to_lowercase().chars() {
        if character.is_ascii_alphanumeric() {
            slug.push(character);
            previous_was_dash = false;
        } else if !previous_was_dash {
            slug.push('-');
            previous_was_dash = true;
        }
    }
    slug.trim_matches('-').to_owned()
}

fn non_empty_or(value: String, fallback: &str) -> String {
    if value.is_empty() {
        fallback.to_owned()
    } else {
        value
    }
}
```

In `src/viewer_state/held.rs`, change the module doc to name `held.json` in the private directory, make `path` an `Option<PathBuf>`, and write atomically:

```rust
/// The held message ids for one review and the file they persist to.
pub struct HeldComments {
    path: Option<PathBuf>,
    saved: Vec<String>,
}

impl HeldComments {
    /// Read the held ids saved at `path`. A missing, unreadable, or absent
    /// (`None`, storage disabled) file means nothing is held.
    #[must_use]
    pub fn load(path: Option<PathBuf>) -> Self {
        let saved = path
            .as_ref()
            .and_then(|path| fs::read_to_string(path).ok())
            .and_then(|text| serde_json::from_str(&text).ok())
            .unwrap_or_default();
        Self { path, saved }
    }

    /// The held message ids as last saved.
    #[must_use]
    pub fn ids(&self) -> &[String] {
        &self.saved
    }

    /// Save `held` when it differs from what was last saved. An empty queue
    /// removes the file. Without a path the queue lives in memory only.
    pub fn save(&mut self, held: &[String]) {
        if self.saved == held {
            return;
        }
        let written = self.path.as_ref().map_or(Ok(()), |path| write_held(path, held));
        if written.is_ok() {
            self.saved = held.to_vec();
        }
    }
}

fn write_held(path: &std::path::Path, held: &[String]) -> std::io::Result<()> {
    if held.is_empty() {
        return crate::protocol::fs_secure::remove_if_exists(path);
    }
    let text = serde_json::to_string_pretty(held).map_err(std::io::Error::other)?;
    crate::protocol::fs_secure::write_atomic(path, text.as_bytes())
}
```

Remove the `use crate::difit::transcript;` import from `held.rs`. In `src/tui/startup/mod.rs` change the load to `HeldComments::load(Some(target.review_paths.held_comments.clone()))`, and in `src/tui/app/review_surface.rs` wrap the existing path argument in `Some(...)`.

- [ ] **Step 5: Run the tests and watch them pass**

Run: `cd apps/difit-wrapper && cargo test viewer_state::`

Expected: every `viewer_state::` test passes (paths, storage, runtime, llm_session, legacy, held).

- [ ] **Step 6: Lint, full suite, commit**

Run: `cd apps/difit-wrapper && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test`

```bash
git add -A apps/difit-wrapper/src
git commit -m "feat(difit-wrapper): add the viewer-private state layout"
```

---

### Task 8: Private GitHub record and PR comment content

help-me-pick: implement L4 (hours=1.5 cause=known material=familiar stakes=high verified=yes)

**Files:**
- Create: `apps/difit-wrapper/src/github/content.rs`
- Modify: `apps/difit-wrapper/src/github/mod.rs`, `apps/difit-wrapper/src/github/registry.rs`, `apps/difit-wrapper/src/github/registry_tests.rs`
- Test: unit tests in `content.rs`, additions to `registry_tests.rs`

PR comments leave the transcript in the cutover, so the private record must hold their content and survive a relaunch. A corrupt private record is moved aside and the session starts empty.

- [ ] **Step 1: Write the failing tests**

Create `apps/difit-wrapper/src/github/content.rs` with only its tests and add `pub mod content;` to `src/github/mod.rs` (and a module-list line: `//!   - [`content`]: PR comment content kept in the private record.`):

```rust
//! PR comment content.

#[cfg(test)]
mod tests {
    use std::collections::HashSet;

    use serde_json::json;

    use super::*;

    fn snapshot_threads() -> Vec<Value> {
        vec![
            json!({"id": "gh-root", "filePath": "a.rs", "position": {"side": "new", "line": 1},
                   "messages": [{"id": "gh-root", "body": "pr", "author": "User"},
                                {"id": "gh-reply", "body": "bot", "author": "bot[bot]"}]}),
            json!({"id": "thr-1", "filePath": "b.rs", "position": {"side": "new", "line": 2},
                   "messages": [{"id": "msg-1", "body": "local", "author": "User"},
                                {"id": "pr-in-local", "body": "to the PR", "author": "User",
                                 "createdAt": "2026-12-07T00:02:00Z"}]}),
        ]
    }

    #[test]
    fn splits_pr_threads_from_pr_replies_inside_local_threads() {
        let pr_ids: HashSet<&str> = ["gh-root", "gh-reply", "pr-in-local"].into();
        let content = content_from_snapshot(&snapshot_threads(), |id| pr_ids.contains(id));
        assert_eq!(content.threads.len(), 1);
        assert_eq!(content.threads[0]["id"], "gh-root");
        assert_eq!(content.threads[0]["messages"].as_array().unwrap().len(), 2);
        assert_eq!(content.local_replies.len(), 1);
        assert_eq!(content.local_replies[0].local_thread_id, "thr-1");
        assert_eq!(content.local_replies[0].message["id"], "pr-in-local");
        assert_eq!(replies_for(&content, "thr-1").len(), 1);
        assert!(replies_for(&content, "thr-2").is_empty());
    }

    #[test]
    fn local_messages_never_enter_the_content() {
        let content = content_from_snapshot(&snapshot_threads(), |_| false);
        assert_eq!(content, PrContent::default());
    }
}
```

Append to `apps/difit-wrapper/src/github/registry_tests.rs`:

```rust
#[test]
fn a_corrupt_record_is_moved_aside_and_the_session_starts_empty() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("github.json");
    std::fs::write(&path, "{ not json").unwrap();
    let registry = SharedRegistry::load(path.clone());
    assert!(registry.snapshot().comments.is_empty());
    assert!(!path.exists());
    assert_eq!(
        std::fs::read_to_string(dir.path().join("github.json.corrupt")).unwrap(),
        "{ not json"
    );
    let notice = registry.take_load_notice().unwrap();
    assert!(notice.contains("github.json.corrupt"), "{notice}");
    assert_eq!(registry.take_load_notice(), None);
}

#[test]
fn saved_records_are_versioned_owner_only_and_keep_content() {
    use std::os::unix::fs::PermissionsExt;
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("github.json");
    let registry = SharedRegistry::load(path.clone());
    let content = crate::github::content::PrContent {
        threads: vec![serde_json::json!({"id": "gh-1", "messages": [{"id": "gh-1"}]})],
        local_replies: Vec::new(),
    };
    registry.set_content(content.clone());
    let saved: serde_json::Value =
        serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
    assert_eq!(saved["version"], 1);
    assert_eq!(std::fs::metadata(&path).unwrap().permissions().mode() & 0o777, 0o600);
    assert_eq!(SharedRegistry::load(path).snapshot().content, content);
}

#[test]
fn unchanged_content_is_not_rewritten() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("github.json");
    let registry = SharedRegistry::load(path.clone());
    registry.set_content(crate::github::content::PrContent::default());
    assert!(!path.exists(), "an unchanged empty content writes nothing");
}

#[test]
fn an_in_memory_registry_never_touches_disk() {
    let registry = SharedRegistry::in_memory();
    registry.mark_pending(&["m1".to_owned()]);
    assert!(registry.github_ids().contains("m1"));
    assert_eq!(registry.take_load_notice(), None);
}
```

- [ ] **Step 2: Run them and watch them fail**

Run: `cd apps/difit-wrapper && cargo test github::content github::registry`

Expected: FAIL to compile with `cannot find function `content_from_snapshot``, `cannot find type `PrContent``, and `no method named `take_load_notice`` / `set_content` / `in_memory`.

- [ ] **Step 3: Implement the content store**

Add above the tests in `content.rs`:

```rust
//! PR comment content kept in the private `github.json`: PR-only threads in
//! difit's server shape, and PR messages that sit inside a local thread,
//! linked by the local thread id. It is refreshed from each difit snapshot
//! and projected back into difit when a new comment session is seeded, so PR
//! comments survive a relaunch without ever entering `threads.json`.

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::bridge::difit_shape::{message_id, messages, root_message_id, thread_id};

/// Everything PR-bound that difit holds.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PrContent {
    /// PR-only threads (root message is a PR comment), PR messages only.
    #[serde(default)]
    pub threads: Vec<Value>,
    /// PR messages inside local threads.
    #[serde(default)]
    pub local_replies: Vec<LocalReply>,
}

/// One PR message inside a local thread.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalReply {
    /// The local (canonical) thread id.
    pub local_thread_id: String,
    /// The message in difit's server shape.
    pub message: Value,
}

/// The PR content in `threads`, where `is_pr` says which message ids are PR
/// comments.
#[must_use]
pub fn content_from_snapshot(threads: &[Value], is_pr: impl Fn(&str) -> bool) -> PrContent {
    let mut content = PrContent::default();
    for thread in threads {
        let Some(local_thread_id) = thread_id(thread) else {
            continue;
        };
        let pr_messages: Vec<Value> = messages(thread)
            .iter()
            .filter(|message| message_id(message).is_some_and(&is_pr))
            .cloned()
            .collect();
        if root_message_id(thread).is_some_and(&is_pr) {
            let mut kept = thread.clone();
            kept["messages"] = Value::Array(pr_messages);
            content.threads.push(kept);
            continue;
        }
        content.local_replies.extend(pr_messages.into_iter().map(|message| LocalReply {
            local_thread_id: local_thread_id.to_owned(),
            message,
        }));
    }
    content
}

/// The PR messages stored for local thread `local_thread_id`, in stored order.
#[must_use]
pub fn replies_for<'a>(content: &'a PrContent, local_thread_id: &str) -> Vec<&'a Value> {
    content
        .local_replies
        .iter()
        .filter(|reply| reply.local_thread_id == local_thread_id)
        .map(|reply| &reply.message)
        .collect()
}
```

This depends on `crate::bridge::difit_shape`, which Task 9 creates. Create it now with exactly these helpers (Task 9 adds `DifitSnapshot` to the same file):

Create `apps/difit-wrapper/src/bridge/mod.rs`:

```rust
//! The two-way bridge between canonical `threads.json` and difit's live
//! comments: projection, adoption, the three-way reconcile, and the per-tick
//! driver that seeds new difit sessions and writes under the protocol lock.

pub mod difit_shape;
```

Create `apps/difit-wrapper/src/bridge/difit_shape.rs`:

```rust
//! Helpers over difit's raw server-shape comment JSON, which the bridge keeps
//! as `serde_json::Value` so every field difit holds round-trips unchanged.

use serde_json::Value;

/// A thread's id.
#[must_use]
pub fn thread_id(thread: &Value) -> Option<&str> {
    thread["id"].as_str().filter(|id| !id.is_empty())
}

/// A thread's messages (empty when absent).
#[must_use]
pub fn messages(thread: &Value) -> &[Value] {
    thread["messages"].as_array().map_or(&[][..], Vec::as_slice)
}

/// A message's id.
#[must_use]
pub fn message_id(message: &Value) -> Option<&str> {
    message["id"].as_str().filter(|id| !id.is_empty())
}

/// The id of a thread's first message.
#[must_use]
pub fn root_message_id(thread: &Value) -> Option<&str> {
    messages(thread).first().and_then(message_id)
}
```

Add `pub mod bridge;` to `src/lib.rs` (alphabetical: after `pub mod cli;`... place it after `pub mod comparison;`? Keep strict alphabetical order: `bridge` comes before `cli`).

- [ ] **Step 4: Version the registry, add content, and write it privately**

In `apps/difit-wrapper/src/github/registry.rs`:

Replace the `Registry` struct and its derive with:

```rust
fn registry_version() -> u32 {
    1
}

/// The persisted private record: version 1.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Registry {
    /// Always 1.
    #[serde(default = "registry_version")]
    pub version: u32,
    #[serde(default)]
    pub comments: BTreeMap<String, SyncedComment>,
    /// Viewed-file changes GitHub does not have yet: the latest per path.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub queued_viewed: BTreeMap<String, bool>,
    /// A review submit the browser asked for that GitHub has not taken yet.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub queued_submit: Option<SubmitRequest>,
    /// PR comment content, so PR comments survive a relaunch.
    #[serde(default)]
    pub content: PrContent,
}

impl Default for Registry {
    fn default() -> Self {
        Self {
            version: 1,
            comments: BTreeMap::new(),
            queued_viewed: BTreeMap::new(),
            queued_submit: None,
            content: PrContent::default(),
        }
    }
}
```

Replace `SharedRegistry` and its `load`/`update_state` with:

```rust
/// The state shared between the web shell and the poller, saved to `path`
/// (`0600`, atomic) on every change unless it lives in memory only.
#[derive(Debug, Clone)]
pub struct SharedRegistry {
    inner: Arc<Mutex<State>>,
    path: PathBuf,
    persist: bool,
    load_notice: Arc<Mutex<Option<String>>>,
}

impl SharedRegistry {
    /// Load the record at `path`. A missing file starts empty; an unreadable,
    /// corrupt, or newer one is moved aside to `<name>.corrupt`, starts empty,
    /// and leaves a notice for the log.
    #[must_use]
    pub fn load(path: PathBuf) -> Self {
        let (registry, notice) = read_registry(&path);
        Self::with(registry, path, true, notice)
    }

    /// A record kept in memory only (storage disabled).
    #[must_use]
    pub fn in_memory() -> Self {
        Self::with(Registry::default(), PathBuf::new(), false, None)
    }

    fn with(registry: Registry, path: PathBuf, persist: bool, notice: Option<String>) -> Self {
        Self {
            inner: Arc::new(Mutex::new(State {
                registry,
                session: Session::new(),
            })),
            path,
            persist,
            load_notice: Arc::new(Mutex::new(notice)),
        }
    }

    /// Take the load notice, once.
    pub fn take_load_notice(&self) -> Option<String> {
        self.load_notice
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .take()
    }

    /// Replace the PR content, saving only when it changed.
    pub fn set_content(&self, content: PrContent) {
        if self.read(|state| state.registry.content != content) {
            self.update(|registry| registry.content = content);
        }
    }

    /// Whether `id` is a PR comment the registry tracks.
    #[must_use]
    pub fn is_pr_comment(&self, id: &str) -> bool {
        self.read(|state| state.registry.comments.contains_key(id))
    }
```

Keep `path`, `snapshot`, `read`, `github_ids`, `mark_pending`, `update`, `session`, and `lock` as they are, and change `update_state` to save through the private writer:

```rust
    #[allow(clippy::significant_drop_tightening)]
    pub fn update_state<T>(&self, change: impl FnOnce(&mut State) -> T) -> T {
        let mut state = self.lock();
        let change_result = change(&mut state);
        if self.persist
            && let Ok(text) = serde_json::to_string_pretty(&state.registry)
        {
            let _ = fs_secure::write_atomic(&self.path, format!("{text}\n").as_bytes());
        }
        change_result
    }
```

Add the reader below the impl:

```rust
fn read_registry(path: &Path) -> (Registry, Option<String>) {
    let text = match fs::read_to_string(path) {
        Ok(text) => text,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            return (Registry::default(), None);
        }
        Err(error) => {
            return (Registry::default(), Some(format!(
                "[dif] Could not read the private GitHub record {}: {error}. Starting empty.",
                path.display()
            )));
        }
    };
    match serde_json::from_str::<Registry>(&text) {
        Ok(registry) if registry.version == 1 => (registry, None),
        _ => (Registry::default(), Some(move_aside(path))),
    }
}

fn move_aside(path: &Path) -> String {
    let mut name = path.file_name().unwrap_or_default().to_os_string();
    name.push(".corrupt");
    let aside = path.with_file_name(name);
    match fs::rename(path, &aside) {
        Ok(()) => format!(
            "[dif] The private GitHub record was unreadable. Moved it to {} and started empty.",
            aside.display()
        ),
        Err(error) => format!(
            "[dif] The private GitHub record {} was unreadable and could not be moved aside ({error}). Starting empty.",
            path.display()
        ),
    }
}
```

Update imports: remove `use crate::difit::transcript;`, add `use super::content::PrContent;` and `use crate::protocol::fs_secure;`. Update the module doc's first sentence to say the record is persisted as the private `github.json` and now also carries PR comment content.

- [ ] **Step 5: Run the tests and watch them pass**

Run: `cd apps/difit-wrapper && cargo test github::`

Expected: every `github::` test passes, including the four new registry tests and the two content tests. `Registry` no longer derives `Eq` (it holds `serde_json::Value`); fix any test that needed `Eq` by comparing fields instead.

- [ ] **Step 6: Lint, full suite, commit**

Run: `cd apps/difit-wrapper && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test`

```bash
git add apps/difit-wrapper/src
git commit -m "feat(difit-wrapper): keep PR comment content in a private versioned record"
```

---
### Task 9: Bridge projection and file/diff anchor placement

help-me-pick: implement L3 (hours=1.5 cause=known material=familiar stakes=published verified=no)

**Files:**
- Create: `apps/difit-wrapper/src/bridge/anchors.rs`, `apps/difit-wrapper/src/bridge/projection.rs`
- Modify: `apps/difit-wrapper/src/bridge/mod.rs`, `apps/difit-wrapper/src/bridge/difit_shape.rs`
- Test: unit tests in `anchors.rs` and `projection.rs`

Pure and unused until the cutover.

- [ ] **Step 1: Write the failing tests**

Create `apps/difit-wrapper/src/bridge/anchors.rs` with only its tests, and add `pub mod anchors; pub mod projection;` to `src/bridge/mod.rs`:

```rust
//! Placing file and diff anchors.

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::threads::{Anchor, AnchorKind, Side};

    const DIFF: &str = r#"{"repositoryId":"r","files":[
      {"path":"a.rs","status":"modified","chunks":[{"header":"@@ -3,2 +4,2 @@","lines":[
        {"type":"hunk","content":"@@"},
        {"type":"delete","content":"x","oldLineNumber":3},
        {"type":"add","content":"y","newLineNumber":4},
        {"type":"normal","content":"z","oldLineNumber":4,"newLineNumber":5}]}]},
      {"path":"gone.rs","status":"deleted","chunks":[{"header":"@@","lines":[
        {"type":"delete","content":"q","oldLineNumber":1}]}]}]}"#;

    fn anchor(kind: AnchorKind, file: Option<&str>, side: Side) -> Anchor {
        Anchor {
            kind,
            file: Some(file.map(ToOwned::to_owned)),
            side,
            start: Some(None),
            end: Some(None),
            commit: None,
            snapshot: None,
        }
    }

    fn placed(path: &str, side: DiffSide, line: u64) -> Option<Placement> {
        Some(Placement { file_path: path.to_owned(), side, line })
    }

    #[test]
    fn a_file_anchor_lands_on_its_sides_first_displayed_line() {
        let index = DiffIndex::from_diff_json(DIFF.as_bytes()).unwrap();
        let right = anchor(AnchorKind::File, Some("a.rs"), Side::Right);
        assert_eq!(index.place(&right, &[]), placed("a.rs", DiffSide::New, 4));
        let left = anchor(AnchorKind::File, Some("a.rs"), Side::Left);
        assert_eq!(index.place(&left, &[]), placed("a.rs", DiffSide::Old, 3));
    }

    #[test]
    fn a_file_without_lines_on_the_anchor_side_uses_the_other_side() {
        let index = DiffIndex::from_diff_json(DIFF.as_bytes()).unwrap();
        let gone = anchor(AnchorKind::File, Some("gone.rs"), Side::Right);
        assert_eq!(index.place(&gone, &[]), placed("gone.rs", DiffSide::Old, 1));
    }

    #[test]
    fn a_file_outside_the_diff_cannot_be_placed() {
        let index = DiffIndex::from_diff_json(DIFF.as_bytes()).unwrap();
        let missing = anchor(AnchorKind::File, Some("missing.rs"), Side::Right);
        assert_eq!(index.place(&missing, &[]), None);
        let line = anchor(AnchorKind::Line, Some("a.rs"), Side::Right);
        assert_eq!(index.place(&line, &[]), None, "line anchors need no placement");
    }

    #[test]
    fn a_diff_anchor_prefers_the_first_guide_file_in_the_diff() {
        let index = DiffIndex::from_diff_json(DIFF.as_bytes()).unwrap();
        let diff = anchor(AnchorKind::Diff, None, Side::Right);
        let guide = vec!["missing.rs".to_owned(), "gone.rs".to_owned()];
        assert_eq!(index.place(&diff, &guide), placed("gone.rs", DiffSide::Old, 1));
        assert_eq!(index.place(&diff, &[]), placed("a.rs", DiffSide::New, 4));
    }

    #[test]
    fn an_unreadable_diff_has_no_index() {
        assert_eq!(DiffIndex::from_diff_json(b"<html>"), None);
    }
}
```

Create `apps/difit-wrapper/src/bridge/projection.rs` with only its tests:

```rust
//! Canonical threads in difit's shape.

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::bridge::anchors::DiffSide;
    use crate::github::content::LocalReply;
    use crate::protocol::threads::{Anchor, AnchorKind, Category, Side, ThreadState};

    fn message(id: &str, author: &str, role: AuthorRole, at: &str) -> Message {
        Message {
            id: id.to_owned(),
            author: author.to_owned(),
            author_role: role,
            body: format!("body {id}"),
            created_at: at.to_owned(),
            updated_at: at.to_owned(),
        }
    }

    fn thread(kind: AnchorKind, side: Side, start: Option<u64>, end: Option<u64>) -> Thread {
        Thread {
            id: "thr-1".to_owned(),
            anchor: Anchor {
                kind,
                file: Some(Some("src/a.rs".to_owned())),
                side,
                start: Some(start),
                end: Some(end),
                commit: Some(None),
                snapshot: Some(Some("let x = 1;".to_owned())),
            },
            state: ThreadState::Open,
            outdated: false,
            category: Category::Finding,
            severity: None,
            messages: vec![
                message("msg-1", "jp", AuthorRole::Human, "2026-12-07T00:00:00Z"),
                message("msg-2", "claude", AuthorRole::Agent, "2026-12-07T00:05:00Z"),
            ],
        }
    }

    #[test]
    fn a_line_thread_keeps_ids_and_maps_the_reviewer_to_user() {
        let projected = project_thread(&thread(AnchorKind::Line, Side::Right, Some(5), Some(5)), None, "jp", &[]).unwrap();
        assert_eq!(projected["id"], "thr-1");
        assert_eq!(projected["filePath"], "src/a.rs");
        assert_eq!(projected["position"], json!({"side": "new", "line": 5}));
        assert_eq!(projected["codeSnapshot"], json!({"content": "let x = 1;"}));
        assert_eq!(projected["messages"][0]["id"], "msg-1");
        assert_eq!(projected["messages"][0]["author"], "User");
        assert_eq!(projected["messages"][1]["author"], "claude");
        assert_eq!(projected["createdAt"], "2026-12-07T00:00:00Z");
        assert_eq!(projected["updatedAt"], "2026-12-07T00:05:00Z");
    }

    #[test]
    fn a_range_thread_projects_a_line_range_on_the_old_side() {
        let projected = project_thread(&thread(AnchorKind::Range, Side::Left, Some(3), Some(6)), None, "jp", &[]).unwrap();
        assert_eq!(projected["position"], json!({"side": "old", "line": {"start": 3, "end": 6}}));
    }

    #[test]
    fn only_another_humans_name_and_agents_stay_verbatim() {
        let projected = project_thread(&thread(AnchorKind::Line, Side::Right, Some(5), Some(5)), None, "someone-else", &[]).unwrap();
        assert_eq!(projected["messages"][0]["author"], "jp");
    }

    #[test]
    fn a_file_thread_needs_a_placement_and_a_resolved_thread_never_projects() {
        let file = thread(AnchorKind::File, Side::Right, None, None);
        assert_eq!(project_thread(&file, None, "jp", &[]), None);
        let placement = Placement { file_path: "src/a.rs".to_owned(), side: DiffSide::New, line: 9 };
        let projected = project_thread(&file, Some(&placement), "jp", &[]).unwrap();
        assert_eq!(projected["position"], json!({"side": "new", "line": 9}));
        let mut resolved = thread(AnchorKind::Line, Side::Right, Some(5), Some(5));
        resolved.state = ThreadState::Resolved;
        assert_eq!(project_thread(&resolved, None, "jp", &[]), None);
    }

    #[test]
    fn a_null_snapshot_omits_the_code_snapshot() {
        let mut plain = thread(AnchorKind::Line, Side::Right, Some(5), Some(5));
        plain.anchor.snapshot = Some(None);
        let projected = project_thread(&plain, None, "jp", &[]).unwrap();
        assert!(projected.get("codeSnapshot").is_none());
    }

    #[test]
    fn pr_replies_sit_in_created_order_and_pr_only_threads_follow_local_ones() {
        let doc = ThreadsDoc { version: 1, threads: vec![thread(AnchorKind::Line, Side::Right, Some(5), Some(5))] };
        let content = PrContent {
            threads: vec![json!({"id": "gh-1", "messages": [{"id": "gh-1"}]})],
            local_replies: vec![LocalReply {
                local_thread_id: "thr-1".to_owned(),
                message: json!({"id": "pr-1", "body": "to the PR", "author": "User",
                                "createdAt": "2026-12-07T00:02:00Z", "updatedAt": "2026-12-07T00:02:00Z"}),
            }],
        };
        let all = project_all(&doc, &BTreeMap::new(), "jp", &content);
        assert_eq!(all.len(), 2);
        let ids: Vec<_> = all[0]["messages"].as_array().unwrap().iter().map(|m| m["id"].as_str().unwrap()).collect();
        assert_eq!(ids, ["msg-1", "pr-1", "msg-2"]);
        assert_eq!(all[1]["id"], "gh-1");
    }
}
```

- [ ] **Step 2: Run them and watch them fail**

Run: `cd apps/difit-wrapper && cargo test bridge::`

Expected: FAIL to compile with `cannot find type `DiffIndex``, `Placement`, `DiffSide`, and `cannot find function `project_thread`` / `project_all`.

- [ ] **Step 3: Implement anchor placement**

Add above the tests in `anchors.rs`:

```rust
//! Placing `file` and `diff` anchors on a displayed line using difit's own
//! `/api/diff` response. difit has no file- or diff-level comment, so such a
//! thread renders on the first displayed line of its file; the canonical
//! anchor is never rewritten.

use serde_json::Value;

use crate::protocol::threads::{Anchor, AnchorKind, Side};

/// A difit position side.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DiffSide {
    /// The old side (`LEFT`).
    Old,
    /// The new side (`RIGHT`).
    New,
}

impl DiffSide {
    /// difit's name for the side.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Old => "old",
            Self::New => "new",
        }
    }
}

/// Where a `file` or `diff` thread renders.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Placement {
    /// The file it renders on.
    pub file_path: String,
    /// The side.
    pub side: DiffSide,
    /// The first displayed line on that side.
    pub line: u64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct FileLines {
    path: String,
    first_new: Option<u64>,
    first_old: Option<u64>,
}

/// The first displayed line on each side of every file in one diff.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct DiffIndex {
    files: Vec<FileLines>,
}

impl DiffIndex {
    /// Index a `/api/diff` response, or `None` when it is not one.
    #[must_use]
    pub fn from_diff_json(bytes: &[u8]) -> Option<Self> {
        let value: Value = serde_json::from_slice(bytes).ok()?;
        let files = value["files"].as_array()?.iter().filter_map(file_lines).collect();
        Some(Self { files })
    }

    /// Where `anchor` renders: `None` for line and range anchors (they carry
    /// their own position) and for a file or diff the diff does not show.
    #[must_use]
    pub fn place(&self, anchor: &Anchor, guide_paths: &[String]) -> Option<Placement> {
        match anchor.kind {
            AnchorKind::File => self.place_file(anchor.file.as_ref()?.as_deref()?, anchor.side),
            AnchorKind::Diff => self.place_diff(guide_paths, anchor.side),
            AnchorKind::Line | AnchorKind::Range => None,
        }
    }

    fn place_file(&self, path: &str, side: Side) -> Option<Placement> {
        let file = self.files.iter().find(|file| file.path == path)?;
        let new = file.first_new.map(|line| (DiffSide::New, line));
        let old = file.first_old.map(|line| (DiffSide::Old, line));
        let (side, line) = if side == Side::Right { new.or(old) } else { old.or(new) }?;
        Some(Placement {
            file_path: path.to_owned(),
            side,
            line,
        })
    }

    fn place_diff(&self, guide_paths: &[String], side: Side) -> Option<Placement> {
        let in_diff = |path: &str| self.files.iter().any(|file| file.path == path);
        let candidate = guide_paths
            .iter()
            .map(String::as_str)
            .find(|path| in_diff(path))
            .or_else(|| self.files.first().map(|file| file.path.as_str()))?;
        self.place_file(candidate, side)
    }
}

fn file_lines(file: &Value) -> Option<FileLines> {
    let path = file["path"].as_str()?.to_owned();
    let lines = file["chunks"]
        .as_array()
        .into_iter()
        .flatten()
        .flat_map(|chunk| chunk["lines"].as_array().into_iter().flatten())
        .filter(|line| !matches!(line["type"].as_str(), Some("hunk" | "header")));
    let (mut first_new, mut first_old) = (None, None);
    for line in lines {
        first_new = first_new.or_else(|| line["newLineNumber"].as_u64());
        first_old = first_old.or_else(|| line["oldLineNumber"].as_u64());
        if first_new.is_some() && first_old.is_some() {
            break;
        }
    }
    Some(FileLines {
        path,
        first_new,
        first_old,
    })
}
```

- [ ] **Step 4: Implement the projection and the snapshot type**

Add to `apps/difit-wrapper/src/bridge/difit_shape.rs` (after the imports):

```rust
use serde::Deserialize;

/// One `GET /api/comments-json` response with threads kept as raw JSON.
#[derive(Debug, Clone, Default, PartialEq, Deserialize)]
pub struct DifitSnapshot {
    /// The comment session's version (0 for a new session).
    pub version: i64,
    /// Threads in difit's server shape.
    #[serde(default)]
    pub threads: Vec<Value>,
}
```

Add above the tests in `projection.rs`:

```rust
//! Canonical threads projected into difit's server shape. Only open threads
//! project; `file` and `diff` threads need a placement. The reviewer's own
//! human messages project as difit's `User` author, the only author the
//! browser lets them edit.

use std::collections::BTreeMap;

use serde_json::{Value, json};

use super::anchors::Placement;
use crate::github::content::{PrContent, replies_for};
use crate::protocol::threads::{AnchorKind, AuthorRole, Message, Side, Thread, ThreadsDoc};

/// The author difit's browser gives the reviewer's own comments.
pub const DIFIT_REVIEWER_AUTHOR: &str = "User";

/// One canonical message in difit's shape.
#[must_use]
pub fn project_message(message: &Message, reviewer: &str) -> Value {
    let author = if message.author_role == AuthorRole::Human && message.author == reviewer {
        DIFIT_REVIEWER_AUTHOR
    } else {
        message.author.as_str()
    };
    json!({
        "id": message.id,
        "body": message.body,
        "author": author,
        "createdAt": message.created_at,
        "updatedAt": message.updated_at,
    })
}

/// One open canonical thread (plus its PR replies) in difit's shape, or
/// `None` when it is resolved or cannot be placed.
#[must_use]
pub fn project_thread(
    thread: &Thread,
    placement: Option<&Placement>,
    reviewer: &str,
    pr_replies: &[&Value],
) -> Option<Value> {
    if !thread.is_open() {
        return None;
    }
    let (file_path, position) = position_for(thread, placement)?;
    let mut messages: Vec<Value> = thread
        .messages
        .iter()
        .map(|message| project_message(message, reviewer))
        .collect();
    insert_replies(&mut messages, pr_replies);
    let created_at = messages.first().map_or(Value::Null, |first| first["createdAt"].clone());
    let updated_at = messages
        .iter()
        .filter_map(|message| message["updatedAt"].as_str())
        .max()
        .map_or(Value::Null, |latest| json!(latest));
    let mut projected = json!({
        "id": thread.id,
        "filePath": file_path,
        "createdAt": created_at,
        "updatedAt": updated_at,
        "position": position,
        "messages": messages,
    });
    if let Some(Some(snapshot)) = &thread.anchor.snapshot {
        projected["codeSnapshot"] = json!({ "content": snapshot });
    }
    Some(projected)
}

fn position_for(thread: &Thread, placement: Option<&Placement>) -> Option<(String, Value)> {
    let anchor = &thread.anchor;
    match anchor.kind {
        AnchorKind::Line | AnchorKind::Range => {
            let file = anchor.file.clone().flatten()?;
            let start = anchor.start.flatten()?;
            let line = if anchor.kind == AnchorKind::Range {
                json!({ "start": start, "end": anchor.end.flatten()? })
            } else {
                json!(start)
            };
            let side = if anchor.side == Side::Right { "new" } else { "old" };
            Some((file, json!({ "side": side, "line": line })))
        }
        AnchorKind::File | AnchorKind::Diff => placement.map(|placed| {
            let position = json!({ "side": placed.side.as_str(), "line": placed.line });
            (placed.file_path.clone(), position)
        }),
    }
}

/// Insert each PR reply after the last message created no later than it,
/// never before the root.
fn insert_replies(messages: &mut Vec<Value>, replies: &[&Value]) {
    for reply in replies {
        let created = reply["createdAt"].as_str().unwrap_or_default();
        let at = messages
            .iter()
            .rposition(|message| message["createdAt"].as_str().unwrap_or_default() <= created)
            .map_or(1, |index| index + 1)
            .min(messages.len());
        messages.insert(at, (*reply).clone());
    }
}

/// Every open, placeable local thread by id (with its PR replies).
#[must_use]
pub fn projection_map(
    doc: &ThreadsDoc,
    placements: &BTreeMap<String, Placement>,
    reviewer: &str,
    content: &PrContent,
) -> BTreeMap<String, Value> {
    doc.threads
        .iter()
        .filter_map(|thread| {
            let replies = replies_for(content, &thread.id);
            let projected = project_thread(thread, placements.get(&thread.id), reviewer, &replies)?;
            Some((thread.id.clone(), projected))
        })
        .collect()
}

/// What a new difit comment session is seeded with: every open, placeable
/// local thread in file order, then every PR-only thread.
#[must_use]
pub fn project_all(
    doc: &ThreadsDoc,
    placements: &BTreeMap<String, Placement>,
    reviewer: &str,
    content: &PrContent,
) -> Vec<Value> {
    let local = doc.threads.iter().filter_map(|thread| {
        let replies = replies_for(content, &thread.id);
        project_thread(thread, placements.get(&thread.id), reviewer, &replies)
    });
    local.chain(content.threads.iter().cloned()).collect()
}
```

- [ ] **Step 5: Run the tests and watch them pass**

Run: `cd apps/difit-wrapper && cargo test bridge::`

Expected: `bridge::anchors` (5) and `bridge::projection` (6) tests pass.

- [ ] **Step 6: Lint, full suite, commit**

Run: `cd apps/difit-wrapper && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test`

```bash
git add apps/difit-wrapper/src/bridge
git commit -m "feat(difit-wrapper): project canonical threads into difit's shape"
```

---

### Task 10: Bridge adoption

help-me-pick: implement L2 (hours=1 cause=known material=familiar stakes=published verified=yes)

**Files:**
- Create: `apps/difit-wrapper/src/bridge/adopt.rs`
- Modify: `apps/difit-wrapper/src/bridge/mod.rs`
- Test: unit tests in `adopt.rs`

- [ ] **Step 1: Write the failing tests**

Create `apps/difit-wrapper/src/bridge/adopt.rs` with only its tests, and add `pub mod adopt;` to `src/bridge/mod.rs`:

```rust
//! difit threads and messages adopted into canonical form.

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::protocol::store::{ProtocolDoc, ReadOutcome, parse_doc};
    use crate::protocol::threads::{AnchorKind, Side, ThreadState};

    const SHA: &str = "194f6de1e0a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6";

    fn ctx(commit: Option<&str>) -> AdoptContext {
        AdoptContext {
            reviewer: "jp".to_owned(),
            commit: commit.map(ToOwned::to_owned),
            agent_names: ["claude".to_owned()].into(),
            now: "2026-12-07T09:00:00Z".to_owned(),
        }
    }

    fn browser_thread(line: &Value, snapshot: Option<&str>) -> Value {
        let mut thread = json!({
            "id": "Ab3dEf6hIj9kLm2n", "filePath": "src/a.rs", "createdAt": "2026-12-07T08:00:00.123Z",
            "updatedAt": "2026-12-07T08:00:00.123Z", "position": {"side": "new", "line": line},
            "messages": [{"id": "Ab3dEf6hIj9kLm2n", "body": "why?", "author": "User",
                          "createdAt": "2026-12-07T08:00:00.123Z", "updatedAt": "2026-12-07T08:00:00.123Z"}]
        });
        if let Some(content) = snapshot {
            thread["codeSnapshot"] = json!({"content": content, "language": "rust"});
        }
        thread
    }

    #[test]
    fn a_browser_thread_takes_the_canonical_defaults() {
        let thread = adopt_thread(&browser_thread(&json!(7), Some("x")), |_| true, &ctx(Some(SHA))).unwrap();
        assert_eq!(thread.id, "Ab3dEf6hIj9kLm2n");
        assert_eq!(thread.anchor.kind, AnchorKind::Line);
        assert_eq!(thread.anchor.side, Side::Right);
        assert_eq!((thread.anchor.start, thread.anchor.end), (Some(Some(7)), Some(Some(7))));
        assert_eq!(thread.anchor.commit, Some(Some(SHA.to_owned())));
        assert_eq!(thread.anchor.snapshot, Some(Some("x".to_owned())));
        assert_eq!(thread.state, ThreadState::Open);
        assert!(!thread.outdated);
        assert_eq!(thread.category, crate::protocol::threads::Category::Comment);
        assert_eq!(thread.severity, None);
        let message = &thread.messages[0];
        assert_eq!((message.author.as_str(), message.author_role), ("jp", AuthorRole::Human));
        assert_eq!(message.created_at, "2026-12-07T08:00:00.123Z");
    }

    #[test]
    fn ranges_sides_snapshots_and_worktree_commits_map_exactly() {
        let range = adopt_thread(&browser_thread(&json!({"start": 3, "end": 6}), Some("")), |_| true, &ctx(None)).unwrap();
        assert_eq!(range.anchor.kind, AnchorKind::Range);
        assert_eq!(range.anchor.snapshot, Some(None), "an empty snapshot becomes null");
        assert_eq!(range.anchor.commit, Some(None), "worktree scopes record no commit");
        let same = adopt_thread(&browser_thread(&json!({"start": 4, "end": 4}), None), |_| true, &ctx(None)).unwrap();
        assert_eq!(same.anchor.kind, AnchorKind::Line);
        let mut old_side = browser_thread(&json!(2), None);
        old_side["position"]["side"] = json!("old");
        assert_eq!(adopt_thread(&old_side, |_| true, &ctx(None)).unwrap().anchor.side, Side::Left);
        assert!(adopt_thread(&browser_thread(&json!({"start": 6, "end": 3}), None), |_| true, &ctx(None)).is_none());
    }

    #[test]
    fn hidden_messages_are_dropped_and_a_fully_hidden_thread_is_not_adopted() {
        let mut thread = browser_thread(&json!(7), None);
        thread["messages"].as_array_mut().unwrap().push(json!({"id": "pr-1", "body": "pr", "author": "User",
            "createdAt": "2026-12-07T08:01:00Z", "updatedAt": "2026-12-07T08:01:00Z"}));
        let adopted = adopt_thread(&thread, |id| id != "pr-1", &ctx(None)).unwrap();
        assert_eq!(adopted.messages.len(), 1);
        assert!(adopt_thread(&thread, |_| false, &ctx(None)).is_none());
    }

    #[test]
    fn other_authors_are_agents_only_when_the_file_already_says_so() {
        let agent = adopt_message(&json!({"id": "m", "body": "b", "author": "claude"}), &ctx(None)).unwrap();
        assert_eq!(agent.author_role, AuthorRole::Agent);
        let human = adopt_message(&json!({"id": "m", "body": "b", "author": "alice"}), &ctx(None)).unwrap();
        assert_eq!(human.author_role, AuthorRole::Human);
        assert_eq!(human.created_at, "2026-12-07T09:00:00Z", "missing timestamps take now");
    }

    #[test]
    fn an_adopted_thread_is_a_valid_v1_document() {
        let thread = adopt_thread(&browser_thread(&json!(7), Some("x")), |_| true, &ctx(Some(SHA))).unwrap();
        let doc = ThreadsDoc { version: 1, threads: vec![thread] };
        let bytes = crate::protocol::json_format::to_pretty_bytes(&doc).unwrap();
        assert!(matches!(parse_doc::<ThreadsDoc>(bytes), ReadOutcome::Valid { .. }));
        assert_eq!(<ThreadsDoc as ProtocolDoc>::empty().threads.len(), 0);
    }

    #[test]
    fn agent_names_come_from_agent_messages_in_the_file() {
        let mut doc = ThreadsDoc::empty();
        let mut thread = adopt_thread(&browser_thread(&json!(1), None), |_| true, &ctx(None)).unwrap();
        thread.messages[0].author = "codex".to_owned();
        thread.messages[0].author_role = AuthorRole::Agent;
        doc.threads.push(thread);
        assert_eq!(agent_names(&doc), ["codex".to_owned()].into());
    }
}
```

- [ ] **Step 2: Run them and watch them fail**

Run: `cd apps/difit-wrapper && cargo test bridge::adopt`

Expected: FAIL to compile with `cannot find type `AdoptContext`` and `cannot find function `adopt_thread``.

- [ ] **Step 3: Implement adoption**

Add above the tests in `adopt.rs`:

```rust
//! difit threads and messages adopted into canonical v1 form: ids and
//! timestamps kept, `User` mapped to the reviewer handle, and the canonical
//! defaults (`comment`, open, not outdated, no severity) for new threads.

use std::collections::HashSet;

use serde_json::Value;

use super::difit_shape::{message_id, messages, thread_id};
use super::projection::DIFIT_REVIEWER_AUTHOR;
use crate::protocol::threads::{
    Anchor, AnchorKind, AuthorRole, Category, Message, Side, Thread, ThreadState, ThreadsDoc,
};

/// What adoption needs besides difit's JSON.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AdoptContext {
    /// The reviewer handle `User` maps to.
    pub reviewer: String,
    /// `git rev-parse HEAD` for a base-ref comparison, `None` for `.`,
    /// `working`, and `staged`.
    pub commit: Option<String>,
    /// Authors the file already uses with `authorRole: "agent"`.
    pub agent_names: HashSet<String>,
    /// The timestamp for a message difit gave none.
    pub now: String,
}

/// Every author the document uses with `authorRole: "agent"`.
#[must_use]
pub fn agent_names(doc: &ThreadsDoc) -> HashSet<String> {
    doc.threads
        .iter()
        .flat_map(|thread| thread.messages.iter())
        .filter(|message| message.author_role == AuthorRole::Agent)
        .map(|message| message.author.clone())
        .collect()
}

/// One difit message as canonical, or `None` without an id or body.
#[must_use]
pub fn adopt_message(raw: &Value, ctx: &AdoptContext) -> Option<Message> {
    let id = message_id(raw)?.to_owned();
    let body = raw["body"].as_str()?.to_owned();
    let author = raw["author"].as_str().unwrap_or_default();
    let (author, author_role) = if author == DIFIT_REVIEWER_AUTHOR {
        (ctx.reviewer.clone(), AuthorRole::Human)
    } else if ctx.agent_names.contains(author) {
        (author.to_owned(), AuthorRole::Agent)
    } else {
        (author.to_owned(), AuthorRole::Human)
    };
    let created_at = non_empty(raw["createdAt"].as_str()).unwrap_or(ctx.now.as_str()).to_owned();
    let updated_at = non_empty(raw["updatedAt"].as_str()).map_or_else(|| created_at.clone(), ToOwned::to_owned);
    Some(Message {
        id,
        author,
        author_role,
        body,
        created_at,
        updated_at,
    })
}

/// A browser-created difit thread as a new canonical thread, keeping only
/// messages `keep` accepts (PR comments are never adopted).
#[must_use]
pub fn adopt_thread(raw: &Value, keep: impl Fn(&str) -> bool, ctx: &AdoptContext) -> Option<Thread> {
    let id = thread_id(raw)?.to_owned();
    let anchor = anchor_from_difit(raw, ctx.commit.clone())?;
    let adopted: Vec<Message> = messages(raw)
        .iter()
        .filter(|message| message_id(message).is_some_and(&keep))
        .filter_map(|message| adopt_message(message, ctx))
        .collect();
    if adopted.is_empty() {
        return None;
    }
    Some(Thread {
        id,
        anchor,
        state: ThreadState::Open,
        outdated: false,
        category: Category::Comment,
        severity: None,
        messages: adopted,
    })
}

fn anchor_from_difit(raw: &Value, commit: Option<String>) -> Option<Anchor> {
    let file = non_empty(raw["filePath"].as_str())?.to_owned();
    let side = if raw["position"]["side"].as_str() == Some("old") { Side::Left } else { Side::Right };
    let (kind, start, end) = line_bounds(&raw["position"]["line"])?;
    let snapshot = non_empty(raw["codeSnapshot"]["content"].as_str()).map(ToOwned::to_owned);
    Some(Anchor {
        kind,
        file: Some(Some(file)),
        side,
        start: Some(Some(start)),
        end: Some(Some(end)),
        commit: Some(commit),
        snapshot: Some(snapshot),
    })
}

fn line_bounds(line: &Value) -> Option<(AnchorKind, u64, u64)> {
    if let Some(number) = line.as_u64() {
        return Some((AnchorKind::Line, number, number));
    }
    let (start, end) = (line["start"].as_u64()?, line["end"].as_u64()?);
    match start.cmp(&end) {
        std::cmp::Ordering::Equal => Some((AnchorKind::Line, start, end)),
        std::cmp::Ordering::Less => Some((AnchorKind::Range, start, end)),
        std::cmp::Ordering::Greater => None,
    }
}

fn non_empty(value: Option<&str>) -> Option<&str> {
    value.filter(|text| !text.is_empty())
}
```

- [ ] **Step 4: Run the tests and watch them pass**

Run: `cd apps/difit-wrapper && cargo test bridge::adopt`

Expected: `test result: ok. 6 passed`.

- [ ] **Step 5: Lint, full suite, commit**

Run: `cd apps/difit-wrapper && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test`

```bash
git add apps/difit-wrapper/src/bridge
git commit -m "feat(difit-wrapper): adopt difit comments into canonical threads"
```

---
### Task 11: Reconcile views and the three-way plan

help-me-pick: implement L4 (hours=2.5 cause=known material=familiar stakes=high verified=yes)

**Files:**
- Create: `apps/difit-wrapper/src/bridge/view.rs`, `apps/difit-wrapper/src/bridge/reconcile.rs`, `apps/difit-wrapper/src/bridge/reconcile_messages.rs`, `apps/difit-wrapper/src/bridge/reconcile_tests.rs`
- Modify: `apps/difit-wrapper/src/bridge/mod.rs`
- Test: `reconcile_tests.rs` (one test per spec reconcile row, plus conflicts, agent reverts, and PR isolation), unit tests in `view.rs`

High risk (sync, data loss): run the whole-task review after the unit reviews. Pure.

- [ ] **Step 1: Write the failing tests**

Add `pub mod reconcile; mod reconcile_messages; pub mod view;` to `src/bridge/mod.rs`.

Create `apps/difit-wrapper/src/bridge/view.rs` with only its tests:

```rust
//! The reconcile views.

#[cfg(test)]
mod tests {
    use std::collections::HashSet;

    use serde_json::json;

    use super::*;

    #[test]
    fn difit_view_hides_pr_threads_pr_messages_and_excluded_threads() {
        let threads = vec![
            json!({"id": "gh-1", "messages": [{"id": "gh-1", "body": "pr"}]}),
            json!({"id": "thr-1", "messages": [{"id": "m1", "body": "a", "updatedAt": "t"},
                                               {"id": "pr-1", "body": "pr"}]}),
            json!({"id": "thr-file", "messages": [{"id": "mf", "body": "f"}]}),
        ];
        let hidden = |id: &str| id == "gh-1" || id == "pr-1";
        let excluded: HashSet<String> = ["thr-file".to_owned()].into();
        let view = difit_view(&threads, &hidden, &excluded);
        assert_eq!(view.keys().collect::<Vec<_>>(), ["thr-1"]);
        assert_eq!(view["thr-1"], vec![ViewMessage { id: "m1".into(), body: "a".into(), updated_at: "t".into() }]);
    }
}
```

Create `apps/difit-wrapper/src/bridge/reconcile.rs` containing only the test module include:

```rust
//! The three-way reconcile plan.

#[cfg(test)]
#[path = "reconcile_tests.rs"]
mod tests;
```

Create `apps/difit-wrapper/src/bridge/reconcile_tests.rs`:

```rust
//! Tests for [`super`]: one per reconcile row, plus the conflict rule, agent
//! reverts, stale saves, and PR comment isolation.

use std::collections::{BTreeMap, HashSet};

use serde_json::{Value, json};

use super::*;
use crate::bridge::adopt::AdoptContext;
use crate::bridge::projection::projection_map;
use crate::bridge::view::{canonical_view, difit_view};
use crate::difit::editor::DifitEdit;
use crate::github::content::PrContent;
use crate::protocol::threads::{
    Anchor, AnchorKind, AuthorRole, Category, Message, Side, Thread, ThreadState, ThreadsDoc,
};

const T0: &str = "2026-12-07T00:00:00Z";
const T1: &str = "2026-12-07T00:01:00Z";
const T2: &str = "2026-12-07T00:02:00Z";

fn message(id: &str, role: AuthorRole, body: &str, at: &str) -> Message {
    let author = if role == AuthorRole::Human { "jp" } else { "claude" };
    Message {
        id: id.into(),
        author: author.into(),
        author_role: role,
        body: body.into(),
        created_at: at.into(),
        updated_at: at.into(),
    }
}

fn thread(id: &str, messages: Vec<Message>) -> Thread {
    Thread {
        id: id.into(),
        anchor: Anchor {
            kind: AnchorKind::Line,
            file: Some(Some("a.rs".into())),
            side: Side::Right,
            start: Some(Some(3)),
            end: Some(Some(3)),
            commit: Some(None),
            snapshot: Some(None),
        },
        state: ThreadState::Open,
        outdated: false,
        category: Category::Finding,
        severity: None,
        messages,
    }
}

fn asked_and_answered() -> Thread {
    thread("thr-1", vec![
        message("m1", AuthorRole::Human, "why?", T0),
        message("m2", AuthorRole::Agent, "because", T1),
    ])
}

fn docs(threads: Vec<Thread>) -> ThreadsDoc {
    ThreadsDoc { version: 1, threads }
}

fn in_difit(doc: &ThreadsDoc) -> Vec<Value> {
    projection_map(doc, &BTreeMap::new(), "jp", &PrContent::default())
        .into_values()
        .collect()
}

fn ctx() -> AdoptContext {
    AdoptContext {
        reviewer: "jp".into(),
        commit: None,
        agent_names: ["claude".into()].into(),
        now: T2.into(),
    }
}

/// Base, difit, and canonical as documents, so each test edits one side.
struct Case {
    base: ThreadsDoc,
    difit: Vec<Value>,
    canonical: ThreadsDoc,
    tombstones: HashSet<String>,
    hidden: HashSet<String>,
}

impl Case {
    fn agreed(doc: &ThreadsDoc) -> Self {
        Self {
            base: doc.clone(),
            difit: in_difit(doc),
            canonical: doc.clone(),
            tombstones: HashSet::new(),
            hidden: HashSet::new(),
        }
    }

    fn plan(&self) -> Plan {
        let hidden = |id: &str| self.hidden.contains(id);
        let none: HashSet<String> = HashSet::new();
        let base = canonical_view(&self.base, &none);
        let difit = difit_view(&self.difit, &hidden, &none);
        let canonical = canonical_view(&self.canonical, &none);
        let projection = projection_map(&self.canonical, &BTreeMap::new(), "jp", &PrContent::default());
        plan(
            &ReconcileInput {
                base: &base,
                difit: &difit,
                canonical: &canonical,
                doc: &self.canonical,
                difit_threads: &self.difit,
                projection: &projection,
                tombstones: &self.tombstones,
                hidden: &hidden,
            },
            &ctx(),
        )
    }
}

fn browser_message(id: &str, body: &str) -> Value {
    json!({"id": id, "body": body, "author": "User", "createdAt": T2, "updatedAt": T2})
}

#[test]
fn agreement_plans_nothing() {
    assert_eq!(Case::agreed(&docs(vec![asked_and_answered()])).plan(), Plan::default());
}

#[test]
fn a_browser_thread_is_adopted() {
    let mut case = Case::agreed(&docs(vec![]));
    case.difit.push(json!({"id": "b1", "filePath": "a.rs", "position": {"side": "new", "line": 2},
                           "messages": [browser_message("b1", "new")]}));
    let plan = case.plan();
    let [CanonicalChange::AdoptThread(adopted)] = plan.canonical.as_slice() else {
        panic!("{plan:?}");
    };
    assert_eq!((adopted.id.as_str(), adopted.messages[0].author.as_str()), ("b1", "jp"));
    assert!(plan.difit.is_empty());
}

#[test]
fn a_browser_reply_is_appended() {
    let mut case = Case::agreed(&docs(vec![asked_and_answered()]));
    case.difit[0]["messages"].as_array_mut().unwrap().push(browser_message("m3", "more"));
    let plan = case.plan();
    assert!(matches!(plan.canonical.as_slice(),
        [CanonicalChange::AppendMessage { thread_id, message }] if thread_id == "thr-1" && message.id == "m3"));
}

#[test]
fn a_browser_edit_updates_canonical() {
    let mut case = Case::agreed(&docs(vec![asked_and_answered()]));
    case.difit[0]["messages"][0]["body"] = json!("why not?");
    case.difit[0]["messages"][0]["updatedAt"] = json!(T2);
    assert_eq!(case.plan().canonical, vec![CanonicalChange::SetBody {
        message_id: "m1".into(),
        body: "why not?".into(),
        updated_at: T2.into(),
    }]);
}

#[test]
fn a_browser_resolve_resolves_canonical() {
    let mut case = Case::agreed(&docs(vec![asked_and_answered()]));
    case.difit.clear();
    assert_eq!(case.plan().canonical, vec![CanonicalChange::Resolve { thread_id: "thr-1".into() }]);
}

#[test]
fn a_browser_delete_of_a_human_reply_removes_and_tombstones_it() {
    let doc = docs(vec![thread("thr-1", vec![
        message("m1", AuthorRole::Human, "a", T0),
        message("m2", AuthorRole::Human, "b", T1),
    ])]);
    let mut case = Case::agreed(&doc);
    case.difit[0]["messages"].as_array_mut().unwrap().pop();
    let plan = case.plan();
    assert_eq!(plan.canonical, vec![CanonicalChange::RemoveMessage { message_id: "m2".into() }]);
    assert_eq!(plan.tombstones, vec!["m2".to_owned()]);
}

#[test]
fn a_browser_delete_of_an_agent_reply_is_reprojected() {
    let mut case = Case::agreed(&docs(vec![asked_and_answered()]));
    case.difit[0]["messages"].as_array_mut().unwrap().pop();
    let plan = case.plan();
    assert!(plan.canonical.is_empty());
    assert!(matches!(plan.difit.as_slice(),
        [DifitEdit::AddMessage { thread_id, message }] if thread_id == "thr-1" && message["id"] == "m2"));
}

#[test]
fn an_external_thread_or_reopen_is_pushed() {
    let mut case = Case::agreed(&docs(vec![]));
    case.canonical = docs(vec![asked_and_answered()]);
    assert!(matches!(case.plan().difit.as_slice(), [DifitEdit::AddThread(added)] if added["id"] == "thr-1"));
}

#[test]
fn an_external_reply_and_edit_are_pushed() {
    let mut case = Case::agreed(&docs(vec![asked_and_answered()]));
    case.canonical.threads[0].messages[1].body = "edited".into();
    case.canonical.threads[0].messages[1].updated_at = T2.into();
    case.canonical.threads[0].messages.push(message("m3", AuthorRole::Agent, "follow-up", T2));
    let plan = case.plan();
    assert!(plan.canonical.is_empty());
    assert!(plan.difit.contains(&DifitEdit::SetBody {
        message_id: "m2".into(),
        body: "edited".into(),
        updated_at: T2.into(),
    }));
    assert!(plan.difit.iter().any(|edit| matches!(edit, DifitEdit::AddMessage { message, .. } if message["id"] == "m3")));
}

#[test]
fn an_external_resolve_removes_the_thread_from_difit() {
    let mut case = Case::agreed(&docs(vec![asked_and_answered()]));
    case.canonical.threads[0].state = ThreadState::Resolved;
    let plan = case.plan();
    assert!(plan.canonical.is_empty());
    assert_eq!(plan.difit, vec![DifitEdit::Remove { message_id: "m1".into() }]);
}

#[test]
fn an_external_delete_removes_from_difit_and_tombstones() {
    let doc = docs(vec![asked_and_answered()]);
    let mut reply_gone = Case::agreed(&doc);
    reply_gone.canonical.threads[0].messages.pop();
    let plan = reply_gone.plan();
    assert_eq!(plan.difit, vec![DifitEdit::Remove { message_id: "m2".into() }]);
    assert_eq!(plan.tombstones, vec!["m2".to_owned()]);
    let mut thread_gone = Case::agreed(&doc);
    thread_gone.canonical.threads.clear();
    let plan = thread_gone.plan();
    assert_eq!(plan.difit, vec![DifitEdit::Remove { message_id: "m1".into() }]);
    assert_eq!(plan.tombstones, vec!["m1".to_owned(), "m2".to_owned()]);
}

#[test]
fn a_stale_save_never_reopens_a_thread_or_resurrects_a_message() {
    let doc = docs(vec![asked_and_answered()]);
    let mut resolved = doc.clone();
    resolved.threads[0].state = ThreadState::Resolved;
    let reopen = Case { base: docs(vec![]), difit: in_difit(&doc), canonical: resolved,
                        tombstones: HashSet::new(), hidden: HashSet::new() };
    let plan = reopen.plan();
    assert!(plan.canonical.is_empty(), "never reopened");
    assert_eq!(plan.difit, vec![DifitEdit::Remove { message_id: "m1".into() }]);

    let mut resurrect = Case::agreed(&doc);
    resurrect.canonical.threads[0].messages.pop();
    resurrect.base = resurrect.canonical.clone();
    resurrect.tombstones.insert("m2".into());
    let plan = resurrect.plan();
    assert!(plan.canonical.is_empty(), "never re-adopted");
    assert_eq!(plan.difit, vec![DifitEdit::Remove { message_id: "m2".into() }]);
}

#[test]
fn a_same_message_conflict_takes_the_newer_and_a_tie_goes_to_canonical() {
    let doc = docs(vec![asked_and_answered()]);
    let edited = |difit_at: &str, canonical_at: &str| {
        let mut case = Case::agreed(&doc);
        case.difit[0]["messages"][0]["body"] = json!("browser");
        case.difit[0]["messages"][0]["updatedAt"] = json!(difit_at);
        case.canonical.threads[0].messages[0].body = "skill".into();
        case.canonical.threads[0].messages[0].updated_at = canonical_at.into();
        case.plan()
    };
    assert!(matches!(edited(T2, T1).canonical.as_slice(), [CanonicalChange::SetBody { body, .. }] if body == "browser"));
    assert!(matches!(edited(T1, T2).difit.as_slice(), [DifitEdit::SetBody { body, .. }] if body == "skill"));
    let tie = edited(T2, T2);
    assert!(tie.canonical.is_empty());
    assert!(matches!(tie.difit.as_slice(), [DifitEdit::SetBody { body, .. }] if body == "skill"));
}

#[test]
fn an_agent_body_edited_in_difit_is_reverted() {
    let mut case = Case::agreed(&docs(vec![asked_and_answered()]));
    case.difit[0]["messages"][1]["body"] = json!("tampered");
    case.difit[0]["messages"][1]["updatedAt"] = json!(T2);
    let plan = case.plan();
    assert!(plan.canonical.is_empty());
    assert_eq!(plan.difit, vec![DifitEdit::SetBody {
        message_id: "m2".into(),
        body: "because".into(),
        updated_at: T1.into(),
    }]);
}

#[test]
fn pr_comments_are_never_adopted() {
    let mut case = Case::agreed(&docs(vec![asked_and_answered()]));
    case.difit.push(json!({"id": "gh-1", "filePath": "a.rs", "position": {"side": "new", "line": 9},
                           "messages": [browser_message("gh-1", "pr")]}));
    case.difit[0]["messages"].as_array_mut().unwrap().push(browser_message("pr-reply", "to the PR"));
    case.hidden = ["gh-1".into(), "pr-reply".into()].into();
    assert_eq!(case.plan(), Plan::default());
}
```

- [ ] **Step 2: Run them and watch them fail**

Run: `cd apps/difit-wrapper && cargo test bridge::reconcile bridge::view`

Expected: FAIL to compile with `cannot find function `difit_view``, `canonical_view`, `cannot find type `Plan``, `ReconcileInput`, `CanonicalChange`, and `cannot find function `plan``.

- [ ] **Step 3: Implement the views**

Add above the tests in `view.rs`:

```rust
//! The three views the reconcile compares, keyed by thread id: base (the
//! projection last confirmed in a difit snapshot), difit (a snapshot minus
//! every PR comment), and canonical (open threads in `threads.json`).
//! Unplaceable `file` and `diff` threads are left out of all three.

use std::collections::{BTreeMap, HashSet};
use std::hash::BuildHasher;

use serde_json::Value;

use super::difit_shape::{message_id, messages, root_message_id, thread_id};
use crate::protocol::threads::ThreadsDoc;

/// One message as the reconcile compares it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ViewMessage {
    /// Message id.
    pub id: String,
    /// Body.
    pub body: String,
    /// `updatedAt`, compared as a string the way difit's own merge does.
    pub updated_at: String,
}

/// A thread's messages in order.
pub type ViewThread = Vec<ViewMessage>;

/// Threads by id.
pub type View = BTreeMap<String, ViewThread>;

/// Open canonical threads, minus `excluded`.
#[must_use]
pub fn canonical_view<S: BuildHasher>(doc: &ThreadsDoc, excluded: &HashSet<String, S>) -> View {
    doc.threads
        .iter()
        .filter(|thread| thread.is_open() && !excluded.contains(&thread.id))
        .map(|thread| {
            let messages = thread
                .messages
                .iter()
                .map(|message| ViewMessage {
                    id: message.id.clone(),
                    body: message.body.clone(),
                    updated_at: message.updated_at.clone(),
                })
                .collect();
            (thread.id.clone(), messages)
        })
        .collect()
}

/// difit's threads without PR-only threads, PR messages, or `excluded` threads.
#[must_use]
pub fn difit_view<S: BuildHasher>(
    threads: &[Value],
    hidden: &dyn Fn(&str) -> bool,
    excluded: &HashSet<String, S>,
) -> View {
    threads
        .iter()
        .filter_map(|thread| {
            let id = thread_id(thread)?;
            if root_message_id(thread).is_none_or(hidden) || excluded.contains(id) {
                return None;
            }
            let kept = messages(thread)
                .iter()
                .filter_map(|message| {
                    let message_id = message_id(message).filter(|id| !hidden(id))?;
                    Some(ViewMessage {
                        id: message_id.to_owned(),
                        body: message["body"].as_str().unwrap_or_default().to_owned(),
                        updated_at: message["updatedAt"].as_str().unwrap_or_default().to_owned(),
                    })
                })
                .collect();
            Some((id.to_owned(), kept))
        })
        .collect()
}

/// The message with `id` in `thread`.
#[must_use]
pub fn find<'a>(thread: &'a [ViewMessage], id: &str) -> Option<&'a ViewMessage> {
    thread.iter().find(|message| message.id == id)
}
```

- [ ] **Step 4: Implement the thread-level plan**

Replace the contents of `reconcile.rs` above the test include with:

```rust
//! The three-way reconcile plan. Each tick compares base (the projection last
//! confirmed in difit), difit (a snapshot minus PR comments), and canonical
//! (`threads.json`), and plans canonical changes, one difit push, and new
//! session tombstones. Stale saves are checked before adoption. Pure.

use std::collections::{BTreeMap, BTreeSet, HashSet};

use serde_json::Value;

use super::adopt::{AdoptContext, adopt_thread};
use super::difit_shape::{root_message_id, thread_id};
use super::reconcile_messages::plan_messages;
use super::view::{View, ViewMessage};
use crate::difit::editor::DifitEdit;
use crate::protocol::threads::{Message, Thread, ThreadState, ThreadsDoc};

/// One planned change to `threads.json`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum CanonicalChange {
    /// A browser-created thread.
    AdoptThread(Thread),
    /// A browser reply.
    AppendMessage {
        /// The canonical thread.
        thread_id: String,
        /// The adopted message.
        message: Message,
    },
    /// A browser edit of a human message.
    SetBody {
        /// The message.
        message_id: String,
        /// The new body.
        body: String,
        /// The edit's `updatedAt`.
        updated_at: String,
    },
    /// A browser Resolve.
    Resolve {
        /// The thread.
        thread_id: String,
    },
    /// A browser Delete of a human reply.
    RemoveMessage {
        /// The message.
        message_id: String,
    },
}

/// One tick's plan.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Plan {
    /// Changes for `threads.json`, applied as one locked write.
    pub canonical: Vec<CanonicalChange>,
    /// Edits for one `POST /api/comments`.
    pub difit: Vec<DifitEdit>,
    /// Message ids this tick saw removed from canonical.
    pub tombstones: Vec<String>,
}

/// Everything a reconcile tick compares.
pub struct ReconcileInput<'a> {
    /// The projection last confirmed in difit.
    pub base: &'a View,
    /// The snapshot minus PR comments and unplaceable threads.
    pub difit: &'a View,
    /// Open, placeable canonical threads.
    pub canonical: &'a View,
    /// `threads.json` as last read (every state).
    pub doc: &'a ThreadsDoc,
    /// The snapshot's raw threads (for adoption).
    pub difit_threads: &'a [Value],
    /// The projection of every open, placeable canonical thread.
    pub projection: &'a BTreeMap<String, Value>,
    /// Message ids removed from canonical this session.
    pub tombstones: &'a HashSet<String>,
    /// Whether a message id is a PR comment.
    pub hidden: &'a dyn Fn(&str) -> bool,
}

/// Plan one tick.
#[must_use]
pub fn plan(input: &ReconcileInput<'_>, ctx: &AdoptContext) -> Plan {
    let mut plan = Plan::default();
    let ids: BTreeSet<&String> = input
        .base
        .keys()
        .chain(input.difit.keys())
        .chain(input.canonical.keys())
        .collect();
    for id in ids {
        match (input.difit.get(id), input.canonical.get(id)) {
            (Some(_), Some(_)) => plan_messages(input, ctx, id, &mut plan),
            (Some(difit_thread), None) => plan_difit_only(input, ctx, id, difit_thread, &mut plan),
            (None, Some(_)) => plan_canonical_only(input, id, &mut plan),
            (None, None) => {}
        }
    }
    plan
}

/// difit holds a thread canonical does not show open.
fn plan_difit_only(
    input: &ReconcileInput<'_>,
    ctx: &AdoptContext,
    id: &str,
    difit_thread: &[ViewMessage],
    plan: &mut Plan,
) {
    let resolved = input
        .doc
        .thread(id)
        .is_some_and(|thread| thread.state == ThreadState::Resolved);
    let tombstoned = difit_thread
        .iter()
        .any(|message| input.tombstones.contains(&message.id));
    let remove = raw_thread(input, id)
        .and_then(root_message_id)
        .map(|root| DifitEdit::Remove { message_id: root.to_owned() });
    if resolved || tombstoned {
        plan.difit.extend(remove);
        return;
    }
    if input.base.contains_key(id) {
        plan.difit.extend(remove);
        plan.tombstones.extend(difit_thread.iter().map(|message| message.id.clone()));
        return;
    }
    let clashes = input.doc.thread(id).is_some()
        || difit_thread.iter().any(|message| input.doc.contains_message(&message.id));
    if clashes {
        return;
    }
    let keep = |message_id: &str| !(input.hidden)(message_id);
    if let Some(thread) = raw_thread(input, id).and_then(|raw| adopt_thread(raw, keep, ctx)) {
        plan.canonical.push(CanonicalChange::AdoptThread(thread));
    }
}

/// Canonical shows a thread open that difit does not hold.
fn plan_canonical_only(input: &ReconcileInput<'_>, id: &str, plan: &mut Plan) {
    if input.base.contains_key(id) {
        plan.canonical.push(CanonicalChange::Resolve { thread_id: id.to_owned() });
    } else if let Some(projected) = input.projection.get(id) {
        plan.difit.push(DifitEdit::AddThread(projected.clone()));
    }
}

pub(super) fn raw_thread<'a>(input: &ReconcileInput<'a>, id: &str) -> Option<&'a Value> {
    input
        .difit_threads
        .iter()
        .find(|thread| thread_id(thread) == Some(id))
}
```

- [ ] **Step 5: Implement the message-level plan**

Create `apps/difit-wrapper/src/bridge/reconcile_messages.rs`:

```rust
//! The message-level reconcile rows for a thread both difit and canonical
//! hold: replies, edits under the conflict rule, deletes, and stale saves.

use serde_json::Value;

use super::adopt::{AdoptContext, adopt_message};
use super::difit_shape::{message_id, messages};
use super::reconcile::{CanonicalChange, Plan, ReconcileInput, raw_thread};
use super::view::{ViewMessage, find};
use crate::difit::editor::DifitEdit;
use crate::protocol::threads::AuthorRole;

/// Plan every message of `thread_id` (held by both difit and canonical).
pub(super) fn plan_messages(input: &ReconcileInput<'_>, ctx: &AdoptContext, thread_id: &str, plan: &mut Plan) {
    let empty = Vec::new();
    let base = input.base.get(thread_id).unwrap_or(&empty);
    let difit = input.difit.get(thread_id).unwrap_or(&empty);
    let canonical = input.canonical.get(thread_id).unwrap_or(&empty);
    let mut ids: Vec<&str> = canonical.iter().map(|message| message.id.as_str()).collect();
    for message in difit.iter().chain(base) {
        if !ids.contains(&message.id.as_str()) {
            ids.push(message.id.as_str());
        }
    }
    for id in ids {
        let in_base = find(base, id);
        match (find(difit, id), find(canonical, id)) {
            (Some(held), Some(stored)) => plan_body(input, id, in_base, held, stored, plan),
            (Some(_), None) => plan_difit_message(input, ctx, thread_id, id, in_base.is_some(), plan),
            (None, Some(_)) => plan_canonical_message(input, thread_id, id, in_base.is_some(), plan),
            (None, None) => {}
        }
    }
}

/// A message difit holds and canonical does not.
fn plan_difit_message(
    input: &ReconcileInput<'_>,
    ctx: &AdoptContext,
    thread_id: &str,
    id: &str,
    in_base: bool,
    plan: &mut Plan,
) {
    let remove = DifitEdit::Remove { message_id: id.to_owned() };
    if input.tombstones.contains(id) {
        plan.difit.push(remove);
    } else if in_base {
        plan.difit.push(remove);
        plan.tombstones.push(id.to_owned());
    } else if !input.doc.contains_message(id)
        && let Some(message) = raw_message(input, thread_id, id).and_then(|raw| adopt_message(raw, ctx))
    {
        plan.canonical.push(CanonicalChange::AppendMessage {
            thread_id: thread_id.to_owned(),
            message,
        });
    }
}

/// A message canonical holds and difit does not.
fn plan_canonical_message(input: &ReconcileInput<'_>, thread_id: &str, id: &str, in_base: bool, plan: &mut Plan) {
    let thread = input.doc.thread(thread_id);
    let index = thread.and_then(|thread| thread.messages.iter().position(|message| message.id == id));
    let is_human_reply = thread.zip(index).is_some_and(|(thread, index)| {
        index > 0 && thread.messages[index].author_role == AuthorRole::Human
    });
    if in_base && is_human_reply {
        plan.canonical.push(CanonicalChange::RemoveMessage { message_id: id.to_owned() });
        plan.tombstones.push(id.to_owned());
    } else if let Some(message) = projected_message(input, thread_id, id) {
        plan.difit.push(DifitEdit::AddMessage {
            thread_id: thread_id.to_owned(),
            message,
        });
    }
}

/// Both hold the message: reconcile its body. A human edit from difit wins
/// unless canonical also changed it, then the newer `updatedAt` wins and a tie
/// goes to canonical. Agent messages always follow canonical.
fn plan_body(
    input: &ReconcileInput<'_>,
    id: &str,
    base: Option<&ViewMessage>,
    held: &ViewMessage,
    stored: &ViewMessage,
    plan: &mut Plan,
) {
    if held.body == stored.body {
        return;
    }
    let difit_changed = base.is_none_or(|before| before.body != held.body);
    let canonical_changed = base.is_none_or(|before| before.body != stored.body);
    let difit_wins = match (difit_changed, canonical_changed) {
        (true, false) => true,
        (false, true) => false,
        _ => held.updated_at > stored.updated_at,
    };
    if difit_wins && is_human(input, id) {
        plan.canonical.push(CanonicalChange::SetBody {
            message_id: id.to_owned(),
            body: held.body.clone(),
            updated_at: held.updated_at.clone(),
        });
    } else {
        plan.difit.push(DifitEdit::SetBody {
            message_id: id.to_owned(),
            body: stored.body.clone(),
            updated_at: stored.updated_at.clone(),
        });
    }
}

fn is_human(input: &ReconcileInput<'_>, id: &str) -> bool {
    input
        .doc
        .threads
        .iter()
        .flat_map(|thread| thread.messages.iter())
        .any(|message| message.id == id && message.author_role == AuthorRole::Human)
}

fn raw_message<'a>(input: &ReconcileInput<'a>, thread_id: &str, id: &str) -> Option<&'a Value> {
    messages(raw_thread(input, thread_id)?)
        .iter()
        .find(|message| message_id(message) == Some(id))
}

fn projected_message(input: &ReconcileInput<'_>, thread_id: &str, id: &str) -> Option<Value> {
    messages(input.projection.get(thread_id)?)
        .iter()
        .find(|message| message_id(message) == Some(id))
        .cloned()
}
```

- [ ] **Step 6: Run the tests and watch them pass**

Run: `cd apps/difit-wrapper && cargo test bridge::reconcile bridge::view`

Expected: `bridge::reconcile::tests` reports `15 passed` and the view test passes.

- [ ] **Step 7: Lint, full suite, commit**

Run: `cd apps/difit-wrapper && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test`

```bash
git add apps/difit-wrapper/src/bridge
git commit -m "feat(difit-wrapper): plan the three-way threads reconcile"
```

---

### Task 12: Applying plans, base advancement, seeding, and the locked write

help-me-pick: implement L4 (hours=1.5 cause=known material=familiar stakes=high verified=yes)

**Files:**
- Create: `apps/difit-wrapper/src/bridge/apply.rs`, `base.rs`, `seed.rs`, `write.rs`
- Modify: `apps/difit-wrapper/src/bridge/mod.rs`
- Test: unit tests in each new file

High risk (persistence, concurrency): run the whole-task review after the unit reviews.

- [ ] **Step 1: Write the failing tests**

Add `pub mod apply; pub mod base; pub mod seed; pub mod write;` to `src/bridge/mod.rs`.

Create `apps/difit-wrapper/src/bridge/apply.rs` with only its tests:

```rust
//! Applying canonical changes.

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::store::{ReadOutcome, parse_doc};
    use crate::protocol::threads::{Anchor, AnchorKind, AuthorRole, Category, Side};

    fn message(id: &str, body: &str) -> Message {
        Message {
            id: id.into(),
            author: "jp".into(),
            author_role: AuthorRole::Human,
            body: body.into(),
            created_at: "2026-12-07T00:00:00Z".into(),
            updated_at: "2026-12-07T00:00:00Z".into(),
        }
    }

    fn thread(id: &str, messages: Vec<Message>) -> Thread {
        Thread {
            id: id.into(),
            anchor: Anchor { kind: AnchorKind::Diff, file: None, side: Side::Right, start: None, end: None, commit: None, snapshot: None },
            state: ThreadState::Open,
            outdated: false,
            category: Category::Comment,
            severity: None,
            messages,
        }
    }

    fn doc() -> ThreadsDoc {
        ThreadsDoc { version: 1, threads: vec![thread("t1", vec![message("m1", "a"), message("m2", "b")])] }
    }

    #[test]
    fn a_change_that_no_longer_fits_is_skipped() {
        let mut current = doc();
        assert!(!apply_change(&mut current, &CanonicalChange::AdoptThread(thread("t1", vec![message("x", "x")]))));
        assert!(!apply_change(&mut current, &CanonicalChange::AdoptThread(thread("t9", vec![message("m1", "x")]))));
        let missing_thread = CanonicalChange::AppendMessage { thread_id: "gone".into(), message: message("m3", "c") };
        assert!(!apply_change(&mut current, &missing_thread), "never recreates a thread");
        assert!(!apply_change(&mut current, &CanonicalChange::RemoveMessage { message_id: "m1".into() }), "never removes a root");
        assert_eq!(current, doc());
    }

    #[test]
    fn fitting_changes_apply() {
        let mut current = doc();
        let changes = [
            CanonicalChange::AppendMessage { thread_id: "t1".into(), message: message("m3", "c") },
            CanonicalChange::SetBody { message_id: "m1".into(), body: "edited".into(), updated_at: "2026-12-07T01:00:00Z".into() },
            CanonicalChange::RemoveMessage { message_id: "m2".into() },
            CanonicalChange::Resolve { thread_id: "t1".into() },
        ];
        assert_eq!(apply_changes(&mut current, &changes), 4);
        let ids: Vec<_> = current.threads[0].messages.iter().map(|m| m.id.as_str()).collect();
        assert_eq!(ids, ["m1", "m3"]);
        assert_eq!(current.threads[0].messages[0].body, "edited");
        assert_eq!(current.threads[0].state, ThreadState::Resolved);
        let bytes = crate::protocol::json_format::to_pretty_bytes(&current).unwrap();
        assert!(matches!(parse_doc::<ThreadsDoc>(bytes), ReadOutcome::Valid { .. }));
    }

    #[test]
    fn invalid_changes_are_found_individually() {
        let changes = [
            CanonicalChange::SetBody { message_id: "m1".into(), body: "fine".into(), updated_at: "2026-12-07T01:00:00Z".into() },
            CanonicalChange::SetBody { message_id: "m2".into(), body: "   ".into(), updated_at: "2026-12-07T01:00:00Z".into() },
        ];
        assert_eq!(find_invalid_changes(&doc(), &changes), vec![1]);
    }
}
```

Create `apps/difit-wrapper/src/bridge/base.rs` with only its tests:

```rust
//! Base advancement.

#[cfg(test)]
mod tests {
    use super::*;
    use crate::bridge::view::ViewMessage;

    fn view(entries: &[(&str, &[(&str, &str)])]) -> View {
        entries
            .iter()
            .map(|(thread, messages)| {
                let messages = messages
                    .iter()
                    .map(|(id, body)| ViewMessage { id: (*id).into(), body: (*body).into(), updated_at: String::new() })
                    .collect();
                ((*thread).into(), messages)
            })
            .collect()
    }

    #[test]
    fn agreement_advances_and_disagreement_keeps_the_old_base() {
        let base = view(&[("t", &[("m1", "old")])]);
        let difit = view(&[("t", &[("m1", "new"), ("m2", "pushed?")])]);
        let canonical = view(&[("t", &[("m1", "new")])]);
        let next = advance_base(&base, &difit, &canonical);
        assert_eq!(next, view(&[("t", &[("m1", "new")])]), "m2 is only in difit and never was in base");
    }

    #[test]
    fn a_change_difit_has_not_confirmed_keeps_the_base_entry() {
        let base = view(&[("t", &[("m1", "a"), ("m2", "b")])]);
        let difit = view(&[("t", &[("m1", "a"), ("m2", "b")])]);
        let canonical = view(&[("t", &[("m1", "a")])]);
        assert_eq!(advance_base(&base, &difit, &canonical), base, "a removal not yet confirmed stays in base");
    }

    #[test]
    fn a_thread_gone_from_both_sides_leaves_the_base() {
        let base = view(&[("t", &[("m1", "a")])]);
        assert!(advance_base(&base, &View::new(), &View::new()).is_empty());
        let one_sided = advance_base(&base, &view(&[("t", &[("m1", "a")])]), &View::new());
        assert_eq!(one_sided, base);
    }
}
```

Create `apps/difit-wrapper/src/bridge/seed.rs` with only its tests:

```rust
//! New difit comment sessions.

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn detects_a_restarted_or_switched_session_without_looping_on_an_empty_one() {
        assert!(!is_new_session(0, true, None), "the first fetch seeds through the driver");
        assert!(is_new_session(0, true, Some(5)));
        assert!(is_new_session(3, false, Some(5)));
        assert!(!is_new_session(0, true, Some(0)), "an empty session that stayed empty");
        assert!(!is_new_session(6, false, Some(5)));
    }

    #[test]
    fn the_seed_keeps_what_difit_holds_and_adds_the_rest() {
        let current = vec![json!({"id": "typed-early", "v": "difit"}), json!({"id": "thr-1", "v": "difit"})];
        let projection = vec![json!({"id": "thr-1", "v": "canonical"}), json!({"id": "thr-2", "v": "canonical"})];
        let seeded = seed_threads(&current, &projection);
        let ids: Vec<_> = seeded.iter().map(|thread| thread["id"].as_str().unwrap()).collect();
        assert_eq!(ids, ["typed-early", "thr-1", "thr-2"]);
        assert_eq!(seeded[1]["v"], "difit");
    }
}
```

Create `apps/difit-wrapper/src/bridge/write.rs` with only its tests:

```rust
//! The locked canonical write.

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use super::*;
    use crate::protocol::store::{ReadOutcome, read_doc, update_doc};
    use crate::protocol::threads::{Anchor, AnchorKind, AuthorRole, Category, Message, Side, Thread, ThreadState};

    fn thread(id: &str) -> Thread {
        Thread {
            id: id.into(),
            anchor: Anchor { kind: AnchorKind::Diff, file: None, side: Side::Right, start: None, end: None, commit: None, snapshot: None },
            state: ThreadState::Open,
            outdated: false,
            category: Category::Comment,
            severity: None,
            messages: vec![Message {
                id: format!("{id}-m"),
                author: "jp".into(),
                author_role: AuthorRole::Human,
                body: "b".into(),
                created_at: "2026-12-07T00:00:00Z".into(),
                updated_at: "2026-12-07T00:00:00Z".into(),
            }],
        }
    }

    fn quick() -> LockOptions {
        LockOptions { timeout: Duration::from_millis(200), stale_after: Duration::from_secs(30) }
    }

    #[test]
    fn an_external_write_between_read_and_lock_is_kept() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("threads.json");
        update_doc::<ThreadsDoc, ()>(&path, &quick(), |doc| doc.threads.push(thread("a"))).unwrap();
        // The tick planned against a read that held only "a".
        let planned = [CanonicalChange::AdoptThread(thread("b"))];
        // A skill writes "c" before the tick takes the lock.
        update_doc::<ThreadsDoc, ()>(&path, &quick(), |doc| doc.threads.push(thread("c"))).unwrap();
        let (after, _) = apply_under_lock(&path, &quick(), &planned).unwrap();
        let ids: Vec<_> = after.threads.iter().map(|t| t.id.as_str()).collect();
        assert_eq!(ids, ["a", "c", "b"]);
        let ReadOutcome::Valid { doc, .. } = read_doc::<ThreadsDoc>(&path) else { panic!() };
        assert_eq!(doc, after);
    }

    #[test]
    fn an_append_to_a_thread_the_fresh_read_lacks_is_deferred() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("threads.json");
        update_doc::<ThreadsDoc, ()>(&path, &quick(), |doc| doc.threads.push(thread("a"))).unwrap();
        let planned = [CanonicalChange::AppendMessage { thread_id: "deleted-meanwhile".into(), message: thread("x").messages[0].clone() }];
        let (after, _) = apply_under_lock(&path, &quick(), &planned).unwrap();
        assert_eq!(after.threads.len(), 1);
        assert!(after.thread("deleted-meanwhile").is_none());
    }
}
```

- [ ] **Step 2: Run them and watch them fail**

Run: `cd apps/difit-wrapper && cargo test bridge::apply bridge::base bridge::seed bridge::write`

Expected: FAIL to compile with `cannot find function `apply_change``, `advance_base`, `is_new_session`, `seed_threads`, and `apply_under_lock`.

- [ ] **Step 3: Implement apply**

Add above the tests in `apply.rs`:

```rust
//! Applying planned canonical changes to a fresh `threads.json` read. A change
//! that no longer fits (its thread is gone, its id already exists, or it would
//! remove a thread's root) is skipped, so the next tick re-plans it instead of
//! recreating anything.

use super::reconcile::CanonicalChange;
use crate::protocol::threads::{Message, Thread, ThreadState, ThreadsDoc};
use crate::protocol::validate::{Verdict, validate_threads};

/// Apply one change. Returns whether it applied.
pub fn apply_change(doc: &mut ThreadsDoc, change: &CanonicalChange) -> bool {
    match change {
        CanonicalChange::AdoptThread(thread) => adopt(doc, thread),
        CanonicalChange::AppendMessage { thread_id, message } => append(doc, thread_id, message),
        CanonicalChange::SetBody { message_id, body, updated_at } => set_body(doc, message_id, body, updated_at),
        CanonicalChange::Resolve { thread_id } => resolve(doc, thread_id),
        CanonicalChange::RemoveMessage { message_id } => remove_reply(doc, message_id),
    }
}

/// Apply every change in order. Returns how many applied.
pub fn apply_changes(doc: &mut ThreadsDoc, changes: &[CanonicalChange]) -> usize {
    changes.iter().filter(|change| apply_change(doc, change)).count()
}

/// The indexes of changes that, applied alone to `doc`, break a v1 invariant.
#[must_use]
pub fn find_invalid_changes(doc: &ThreadsDoc, changes: &[CanonicalChange]) -> Vec<usize> {
    changes
        .iter()
        .enumerate()
        .filter(|(_, change)| {
            let mut trial = doc.clone();
            apply_change(&mut trial, change) && !is_valid(&trial)
        })
        .map(|(index, _)| index)
        .collect()
}

fn is_valid(doc: &ThreadsDoc) -> bool {
    serde_json::to_value(doc).is_ok_and(|value| validate_threads(&value) == Verdict::Valid)
}

fn adopt(doc: &mut ThreadsDoc, thread: &Thread) -> bool {
    let clashes = doc.thread(&thread.id).is_some()
        || thread.messages.iter().any(|message| doc.contains_message(&message.id));
    if !clashes {
        doc.threads.push(thread.clone());
    }
    !clashes
}

fn append(doc: &mut ThreadsDoc, thread_id: &str, message: &Message) -> bool {
    if doc.contains_message(&message.id) {
        return false;
    }
    let Some(thread) = doc.threads.iter_mut().find(|thread| thread.id == thread_id) else {
        return false;
    };
    thread.messages.push(message.clone());
    true
}

fn set_body(doc: &mut ThreadsDoc, message_id: &str, body: &str, updated_at: &str) -> bool {
    let Some(message) = doc
        .threads
        .iter_mut()
        .flat_map(|thread| thread.messages.iter_mut())
        .find(|message| message.id == message_id)
    else {
        return false;
    };
    if message.body == body {
        return false;
    }
    body.clone_into(&mut message.body);
    updated_at.clone_into(&mut message.updated_at);
    true
}

fn resolve(doc: &mut ThreadsDoc, thread_id: &str) -> bool {
    let Some(thread) = doc
        .threads
        .iter_mut()
        .find(|thread| thread.id == thread_id && thread.state == ThreadState::Open)
    else {
        return false;
    };
    thread.state = ThreadState::Resolved;
    true
}

fn remove_reply(doc: &mut ThreadsDoc, message_id: &str) -> bool {
    for thread in &mut doc.threads {
        if let Some(index) = thread.messages.iter().position(|message| message.id == message_id) {
            if index == 0 {
                return false;
            }
            thread.messages.remove(index);
            return true;
        }
    }
    false
}
```

- [ ] **Step 4: Implement base advancement, seeding, and the locked write**

Add above the tests in `base.rs`:

```rust
//! Advancing the base: the projection last confirmed in a difit snapshot. An
//! entity enters or moves in the base only when difit and canonical agree on
//! it, and leaves only when both have dropped it. A change difit has not
//! confirmed (a removal merged away by a stale save) keeps its old base entry,
//! so the next tick plans it again.

use std::collections::BTreeSet;

use super::view::{View, ViewMessage, ViewThread, find};

/// The base after a tick that saw `difit` and wrote `canonical`.
#[must_use]
pub fn advance_base(base: &View, difit: &View, canonical: &View) -> View {
    let ids: BTreeSet<&String> = base.keys().chain(difit.keys()).chain(canonical.keys()).collect();
    ids.into_iter()
        .filter_map(|id| {
            let next = match (difit.get(id), canonical.get(id)) {
                (None, None) => None,
                (Some(held), Some(stored)) => {
                    Some(next_messages(base.get(id).map_or(&[][..], Vec::as_slice), held, stored))
                }
                _ => base.get(id).cloned(),
            }?;
            Some((id.clone(), next))
        })
        .collect()
}

fn next_messages(base: &[ViewMessage], difit: &[ViewMessage], canonical: &[ViewMessage]) -> ViewThread {
    let mut ids: Vec<&str> = canonical.iter().map(|message| message.id.as_str()).collect();
    for message in difit.iter().chain(base) {
        if !ids.contains(&message.id.as_str()) {
            ids.push(message.id.as_str());
        }
    }
    ids.into_iter()
        .filter_map(|id| match (find(difit, id), find(canonical, id)) {
            (Some(held), Some(stored)) if held.body == stored.body => Some(stored.clone()),
            (None, None) => None,
            _ => find(base, id).cloned(),
        })
        .collect()
}
```

Add above the tests in `seed.rs`:

```rust
//! New difit comment sessions: when HEAD or the base moves, or difit restarts,
//! difit starts an empty session at version 0. The bridge seeds it from the
//! canonical projection instead of reading it as mass deletion.

use serde_json::Value;

use super::difit_shape::thread_id;

/// Whether a snapshot (`version`, `is_empty`) is a new comment session after
/// one at `last_version`: its version went down, or it is an empty version 0
/// after a non-zero one. The first fetch is seeded by the driver.
#[must_use]
pub const fn is_new_session(version: i64, is_empty: bool, last_version: Option<i64>) -> bool {
    match last_version {
        None => false,
        Some(last) => version < last || (version == 0 && is_empty && last != 0),
    }
}

/// What difit holds, plus every projected thread it does not hold yet. A
/// comment typed before the seed lands is kept, and adopted on the next tick.
#[must_use]
pub fn seed_threads(current: &[Value], projection: &[Value]) -> Vec<Value> {
    let mut threads = current.to_vec();
    for projected in projection {
        let held = threads.iter().any(|thread| thread_id(thread) == thread_id(projected));
        if !held {
            threads.push(projected.clone());
        }
    }
    threads
}
```

Add above the tests in `write.rs`:

```rust
//! One tick's canonical changes applied as a single locked read-modify-write
//! against a fresh read, so a skill's write that landed after the tick's read
//! is kept. A change that no longer fits is skipped and re-planned next tick.

use std::path::Path;

use super::apply::apply_changes;
use super::reconcile::CanonicalChange;
use crate::protocol::lock::LockOptions;
use crate::protocol::store::{StoreError, update_doc};
use crate::protocol::threads::ThreadsDoc;

/// Apply `changes` under `threads.lock`. Returns the document and file bytes
/// after the write.
pub fn apply_under_lock(
    path: &Path,
    options: &LockOptions,
    changes: &[CanonicalChange],
) -> Result<(ThreadsDoc, Vec<u8>), StoreError> {
    let written = update_doc::<ThreadsDoc, ThreadsDoc>(path, options, |fresh| {
        apply_changes(fresh, changes);
        fresh.clone()
    })?;
    Ok((written.result, written.bytes))
}
```

- [ ] **Step 5: Run the tests and watch them pass**

Run: `cd apps/difit-wrapper && cargo test bridge::apply bridge::base bridge::seed bridge::write`

Expected: all 10 new tests pass.

- [ ] **Step 6: Lint, full suite, commit**

Run: `cd apps/difit-wrapper && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test`

```bash
git add apps/difit-wrapper/src/bridge
git commit -m "feat(difit-wrapper): apply reconcile plans under the threads lock"
```

---
### Task 13: The bridge sync driver

help-me-pick: implement L4 (hours=3 cause=known material=familiar stakes=high verified=yes)

**Files:**
- Create: `apps/difit-wrapper/src/bridge/difit_api.rs`, `canonical.rs`, `placement.rs`, `live.rs`, `sync.rs`, `sync_tests.rs`
- Modify: `apps/difit-wrapper/src/bridge/mod.rs`, `apps/difit-wrapper/src/git_watcher.rs`
- Test: `sync_tests.rs` (driver against a fake difit that merges exactly like difit 5.0.8), unit tests in `canonical.rs`, `placement.rs`, `live.rs`, `git_watcher.rs`

High risk (sync, concurrency, persistence): run the whole-task review after the unit reviews. The driver is unused by the app until the cutover. The fake difit is a mock at a trait boundary this crate owns (`DifitComments`) and reproduces difit's real `POST /api/comments` semantics: a matching `baseVersion` replaces the list, a stale one merges by thread and message id keeping the newer `updatedAt` and never deleting, and the version bumps only when the list changed.

- [ ] **Step 1: Write the failing tests**

Add to `src/bridge/mod.rs`: `pub mod canonical; pub mod difit_api; pub mod live; pub mod placement; pub mod sync;`.

Add to the tests in `apps/difit-wrapper/src/git_watcher.rs` (create a `#[cfg(test)] mod tests` if the file has none):

```rust
    #[test]
    fn a_signature_source_reads_the_latest_value() {
        let source = super::SignatureSource::fixed(Some("sig".to_owned()));
        assert_eq!(source.current().as_deref(), Some("sig"));
        assert_eq!(super::SignatureSource::default().current(), None);
    }
```

Create `apps/difit-wrapper/src/bridge/live.rs` with only its test:

```rust
//! State the bridge shares with the shell and the TUI.

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn logs_drain_once() {
        let live = BridgeLive::default();
        live.log("one");
        live.log("two");
        assert_eq!(live.take_logs(), ["one", "two"]);
        assert!(live.take_logs().is_empty());
    }
}
```

Create `apps/difit-wrapper/src/bridge/canonical.rs` with only its tests:

```rust
//! The bridge's view of threads.json.

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::lock::LockOptions;
    use crate::protocol::store::update_doc;

    #[test]
    fn missing_reads_as_empty_and_disabled_has_no_document() {
        let tmp = tempfile::tempdir().unwrap();
        let mut cache = CanonicalCache::new(Some(tmp.path().join("threads.json")));
        cache.refresh();
        assert_eq!(cache.writable(), Some(&ThreadsDoc::empty()));
        assert!(!tmp.path().join("threads.json").exists());
        let mut disabled = CanonicalCache::new(None);
        disabled.refresh();
        assert_eq!(disabled.state(), &CanonicalState::Disabled);
    }

    #[test]
    fn corrupt_is_read_only_until_fixed() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("threads.json");
        std::fs::write(&path, "{").unwrap();
        let mut cache = CanonicalCache::new(Some(path.clone()));
        cache.refresh();
        assert!(matches!(cache.state(), CanonicalState::ReadOnly(reason) if reason.contains("threads.json")));
        std::fs::write(&path, "{\"version\": 1, \"threads\": []}\n").unwrap();
        cache.refresh();
        assert_eq!(cache.writable(), Some(&ThreadsDoc::empty()));
    }

    #[test]
    fn its_own_write_is_recognized_and_a_later_external_write_is_seen() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("threads.json");
        let mut cache = CanonicalCache::new(Some(path.clone()));
        cache.refresh();
        let written = update_doc::<ThreadsDoc, ()>(&path, &LockOptions::default(), |_| {}).unwrap();
        cache.note_written(ThreadsDoc::empty(), written.bytes);
        cache.refresh();
        assert_eq!(cache.writable(), Some(&ThreadsDoc::empty()));
        std::fs::write(&path, "{\"version\": 2, \"threads\": []}\n").unwrap();
        cache.refresh();
        assert!(matches!(cache.state(), CanonicalState::ReadOnly(_)));
    }
}
```

Create `apps/difit-wrapper/src/bridge/placement.rs` with only its tests:

```rust
//! Cached file and diff anchor placement.

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::threads::{Anchor, AnchorKind, AuthorRole, Category, Message, Side, Thread, ThreadState};

    const DIFF: &[u8] = br#"{"files":[{"path":"a.rs","chunks":[{"lines":[{"type":"add","content":"x","newLineNumber":2}]}]}]}"#;

    fn file_thread(id: &str, file: &str) -> Thread {
        Thread {
            id: id.into(),
            anchor: Anchor { kind: AnchorKind::File, file: Some(Some(file.into())), side: Side::Right, start: Some(None), end: Some(None), commit: None, snapshot: None },
            state: ThreadState::Open,
            outdated: false,
            category: Category::Comment,
            severity: None,
            messages: vec![Message { id: format!("{id}-m"), author: "jp".into(), author_role: AuthorRole::Human,
                body: "b".into(), created_at: "2026-12-07T00:00:00Z".into(), updated_at: "2026-12-07T00:00:00Z".into() }],
        }
    }

    #[test]
    fn line_only_reviews_never_fetch_the_diff() {
        let mut cache = PlacementCache::default();
        let placements = cache.placements(&ThreadsDoc::empty(), "sig", Vec::new, || panic!("no fetch"));
        assert_eq!(placements, Placements::default());
    }

    #[test]
    fn placements_are_cached_per_key_and_unplaceable_threads_are_reported() {
        let doc = ThreadsDoc { version: 1, threads: vec![file_thread("in", "a.rs"), file_thread("out", "z.rs")] };
        let mut cache = PlacementCache::default();
        let mut fetches = 0;
        let mut fetch = || {
            fetches += 1;
            Some(DIFF.to_vec())
        };
        let first = cache.placements(&doc, "sig-1", Vec::new, &mut fetch);
        let _ = cache.placements(&doc, "sig-1", Vec::new, &mut fetch);
        let _ = cache.placements(&doc, "sig-2", Vec::new, &mut fetch);
        assert_eq!(fetches, 2);
        assert_eq!(first.by_thread["in"].line, 2);
        assert!(first.unplaced.contains("out"));
    }
}
```

Create `apps/difit-wrapper/src/bridge/sync.rs` containing only `#[cfg(test)] #[path = "sync_tests.rs"] mod tests;` and create `apps/difit-wrapper/src/bridge/sync_tests.rs`:

```rust
//! Tests for [`super`] (the bridge driver) against a fake difit that merges
//! exactly like difit 5.0.8's `POST /api/comments`.

use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde_json::{Value, json};

use super::*;
use crate::bridge::difit_shape::messages;
use crate::git_watcher::SignatureSource;
use crate::protocol::lock::{self, LockOptions};
use crate::protocol::store::{ReadOutcome, read_doc, update_doc};
use crate::protocol::threads::{
    Anchor, AnchorKind, AuthorRole, Category, Message, Severity, Side, Thread, ThreadState, ThreadsDoc,
};

const SHA: &str = "194f6de1e0a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6";

#[derive(Default)]
struct FakeState {
    version: i64,
    threads: Vec<Value>,
    fail_saves: bool,
    saves: usize,
    diff: Option<Vec<u8>>,
}

#[derive(Clone, Default)]
struct FakeDifit(Arc<Mutex<FakeState>>);

impl DifitComments for FakeDifit {
    fn fetch(&self) -> Option<DifitSnapshot> {
        let state = self.0.lock().unwrap();
        Some(DifitSnapshot { version: state.version, threads: state.threads.clone() })
    }

    fn save(&self, threads: &[Value], base_version: i64) -> anyhow::Result<()> {
        let mut state = self.0.lock().unwrap();
        anyhow::ensure!(!state.fail_saves, "difit is down");
        state.saves += 1;
        let next = if base_version == state.version {
            threads.to_vec()
        } else {
            merge_like_difit(&state.threads, threads)
        };
        if next != state.threads {
            state.threads = next;
            state.version += 1;
        }
        Ok(())
    }

    fn diff(&self, _query: &str) -> Option<Vec<u8>> {
        self.0.lock().unwrap().diff.clone()
    }
}

impl FakeDifit {
    fn browser_save(&self, change: impl FnOnce(&mut Vec<Value>)) {
        let snapshot = self.fetch().unwrap();
        let mut threads = snapshot.threads;
        change(&mut threads);
        self.save(&threads, snapshot.version).unwrap();
    }

    fn restart(&self) {
        let mut state = self.0.lock().unwrap();
        state.version = 0;
        state.threads.clear();
    }

    fn threads(&self) -> Vec<Value> {
        self.0.lock().unwrap().threads.clone()
    }
}

/// difit 5.0.8 `mergeCommentThreads`: match by id, keep the newer `updatedAt`
/// per message (incoming wins a tie), append new entries, never delete.
fn merge_like_difit(existing: &[Value], incoming: &[Value]) -> Vec<Value> {
    let mut merged = existing.to_vec();
    for thread in incoming {
        let Some(held) = merged.iter_mut().find(|held| held["id"] == thread["id"]) else {
            merged.push(thread.clone());
            continue;
        };
        for message in messages(thread) {
            let list = held["messages"].as_array_mut().unwrap();
            match list.iter_mut().find(|known| known["id"] == message["id"]) {
                None => list.push(message.clone()),
                Some(known) if message["updatedAt"].as_str() >= known["updatedAt"].as_str() => *known = message.clone(),
                Some(_) => {}
            }
        }
    }
    merged
}

fn quick() -> LockOptions {
    LockOptions { timeout: Duration::from_millis(100), stale_after: Duration::from_secs(30) }
}

fn message(id: &str, role: AuthorRole, body: &str) -> Message {
    let author = if role == AuthorRole::Human { "jp" } else { "claude" };
    Message { id: id.into(), author: author.into(), author_role: role, body: body.into(),
              created_at: "2026-12-07T00:00:00Z".into(), updated_at: "2026-12-07T00:00:00Z".into() }
}

fn finding(id: &str, messages: Vec<Message>) -> Thread {
    Thread {
        id: id.into(),
        anchor: Anchor { kind: AnchorKind::Line, file: Some(Some("a.rs".into())), side: Side::Right,
                         start: Some(Some(3)), end: Some(Some(3)), commit: Some(Some(SHA.into())), snapshot: Some(None) },
        state: ThreadState::Open,
        outdated: false,
        category: Category::Finding,
        severity: Some(Some(Severity::High)),
        messages,
    }
}

fn browser_message(id: &str, body: &str, at: &str) -> Value {
    json!({"id": id, "body": body, "author": "User", "createdAt": at, "updatedAt": at})
}

struct Rig {
    _dir: tempfile::TempDir,
    path: PathBuf,
    difit: FakeDifit,
    live: BridgeLive,
    sync: BridgeSync,
}

fn rig() -> Rig {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("threads.json");
    let difit = FakeDifit::default();
    let live = BridgeLive::default();
    let config = BridgeConfig {
        threads_path: Some(path.clone()),
        guide_path: dir.path().join("guide.json"),
        reviewer: "jp".into(),
        lock: quick(),
        commit: Box::new(|| Some(SHA.to_owned())),
        signature: SignatureSource::fixed(Some("sig".into())),
        live: live.clone(),
    };
    let sync = BridgeSync::new(config, Box::new(difit.clone()));
    Rig { _dir: dir, path, difit, live, sync }
}

impl Rig {
    fn write(&self, change: impl FnOnce(&mut ThreadsDoc)) {
        update_doc::<ThreadsDoc, ()>(&self.path, &quick(), change).unwrap();
    }

    fn canonical(&self) -> ThreadsDoc {
        match read_doc::<ThreadsDoc>(&self.path) {
            ReadOutcome::Valid { doc, .. } => doc,
            ReadOutcome::Missing => ThreadsDoc::empty(),
            other => panic!("{other:?}"),
        }
    }

    fn step_hiding(&mut self, hidden: &HashSet<String>) {
        let snapshot = self.difit.fetch().unwrap();
        let hide = |id: &str| hidden.contains(id);
        if self.sync.needs_seed(&snapshot) {
            self.sync.seed(&snapshot, &PrContent::default());
        } else {
            self.sync.tick(&snapshot, &hide, &PrContent::default());
        }
    }

    fn step(&mut self) {
        self.step_hiding(&HashSet::new());
    }
}

fn asked_and_answered() -> Thread {
    finding("thr-1", vec![message("msg-1", AuthorRole::Human, "why?"), message("msg-2", AuthorRole::Agent, "because")])
}

#[test]
fn a_seed_pushes_open_threads_with_distinct_thread_and_message_ids() {
    let mut rig = rig();
    rig.write(|doc| {
        doc.threads.push(asked_and_answered());
        let mut resolved = finding("thr-2", vec![message("msg-9", AuthorRole::Human, "old")]);
        resolved.state = ThreadState::Resolved;
        doc.threads.push(resolved);
    });
    rig.step();
    let held = rig.difit.threads();
    assert_eq!(held.len(), 1);
    assert_eq!((held[0]["id"].as_str(), held[0]["messages"][0]["id"].as_str()), (Some("thr-1"), Some("msg-1")));
}

#[test]
fn browser_changes_land_with_canonical_metadata_preserved() {
    let mut rig = rig();
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    rig.difit.browser_save(|threads| {
        threads[0]["messages"].as_array_mut().unwrap().push(browser_message("msg-3", "and then?", "2026-12-07T01:00:00.000Z"));
        threads.push(json!({"id": "b1", "filePath": "a.rs", "position": {"side": "new", "line": 7},
                            "messages": [browser_message("b1", "new thread", "2026-12-07T01:00:00.000Z")]}));
    });
    rig.step();
    let doc = rig.canonical();
    let first = doc.thread("thr-1").unwrap();
    assert_eq!((first.category, first.severity), (Category::Finding, Some(Some(Severity::High))));
    assert_eq!(first.anchor.commit, Some(Some(SHA.to_owned())));
    assert_eq!(first.messages[2].id, "msg-3");
    assert_eq!(first.messages[2].author, "jp");
    let adopted = doc.thread("b1").unwrap();
    assert_eq!((adopted.category, adopted.anchor.commit.clone()), (Category::Comment, Some(Some(SHA.to_owned()))));
}

#[test]
fn a_browser_resolve_and_a_human_reply_delete_land_canonically() {
    let mut rig = rig();
    rig.write(|doc| {
        doc.threads.push(finding("thr-1", vec![message("m1", AuthorRole::Human, "a"), message("m2", AuthorRole::Human, "b")]));
        doc.threads.push(finding("thr-2", vec![message("m9", AuthorRole::Human, "c")]));
    });
    rig.step();
    rig.step();
    rig.difit.browser_save(|threads| {
        threads[0]["messages"].as_array_mut().unwrap().pop();
        threads.retain(|thread| thread["id"] != "thr-2");
    });
    rig.step();
    let doc = rig.canonical();
    assert_eq!(doc.thread("thr-1").unwrap().messages.len(), 1);
    assert_eq!(doc.thread("thr-2").unwrap().state, ThreadState::Resolved);
}

#[test]
fn an_external_write_reaches_difit_and_is_never_written_back() {
    let mut rig = rig();
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    rig.step();
    rig.write(|doc| doc.threads[0].messages.push(message("msg-3", AuthorRole::Agent, "more")));
    let before = std::fs::read(&rig.path).unwrap();
    rig.step();
    assert_eq!(std::fs::read(&rig.path).unwrap(), before, "the bridge never rewrites an external write");
    assert_eq!(rig.difit.threads()[0]["messages"].as_array().unwrap().len(), 3);
}

#[test]
fn stale_base_version_drops_a_removal_until_the_next_tick() {
    let mut rig = rig();
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    rig.step();
    rig.write(|doc| {
        doc.threads[0].messages.pop();
    });
    let stale = rig.difit.fetch().unwrap();
    rig.difit.browser_save(|threads| {
        threads[0]["messages"].as_array_mut().unwrap().push(browser_message("msg-3", "late", "2026-12-07T02:00:00.000Z"));
    });
    rig.sync.tick(&stale, &|_: &str| false, &PrContent::default());
    let ids = |rig: &Rig| -> Vec<String> {
        messages(&rig.difit.threads()[0]).iter().map(|m| m["id"].as_str().unwrap().to_owned()).collect()
    };
    assert_eq!(ids(&rig), ["msg-1", "msg-2", "msg-3"], "the stale push merged: removal dropped, browser save kept");
    rig.step();
    assert_eq!(ids(&rig), ["msg-1", "msg-3"], "the removal is planned again and lands");
    let canonical: Vec<_> = rig.canonical().threads[0].messages.iter().map(|m| m.id.clone()).collect();
    assert_eq!(canonical, ["msg-1", "msg-3"]);
}

#[test]
fn a_new_session_is_reseeded_not_read_as_deletion() {
    let mut rig = rig();
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    rig.step();
    rig.difit.restart();
    rig.step();
    assert_eq!(rig.difit.threads()[0]["id"], "thr-1");
    rig.step();
    assert_eq!(rig.canonical().threads[0].state, ThreadState::Open, "never resolved by the empty session");
}

#[test]
fn an_empty_review_seeds_without_posting_or_looping() {
    let mut rig = rig();
    rig.step();
    rig.step();
    rig.step();
    assert_eq!(rig.difit.0.lock().unwrap().saves, 0);
}

#[test]
fn pr_comments_never_reach_threads_json() {
    let mut rig = rig();
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    rig.step();
    let before = rig.canonical();
    rig.difit.browser_save(|threads| {
        threads[0]["messages"].as_array_mut().unwrap().push(browser_message("pr-1", "to the PR", "2026-12-07T01:00:00Z"));
        threads.push(json!({"id": "gh-1", "filePath": "a.rs", "position": {"side": "new", "line": 9},
                            "messages": [browser_message("gh-1", "pr thread", "2026-12-07T01:00:00Z")]}));
    });
    rig.step_hiding(&["pr-1".to_owned(), "gh-1".to_owned()].into());
    assert_eq!(rig.canonical(), before);
}

#[test]
fn a_read_only_threads_file_is_never_written_and_recovers_when_fixed() {
    let mut rig = rig();
    std::fs::write(&rig.path, "{ broken").unwrap();
    rig.step();
    rig.difit.browser_save(|threads| {
        threads.push(json!({"id": "b1", "filePath": "a.rs", "position": {"side": "new", "line": 1},
                            "messages": [browser_message("b1", "kept in difit", "2026-12-07T01:00:00Z")]}));
    });
    rig.step();
    assert_eq!(std::fs::read_to_string(&rig.path).unwrap(), "{ broken");
    assert!(rig.live.read(|live| live.threads_notice.is_some() && live.canonical.is_none()));
    assert!(rig.live.take_logs().iter().any(|line| line.contains("threads.json")));
    std::fs::write(&rig.path, "{\"version\": 1, \"threads\": []}\n").unwrap();
    rig.step();
    assert!(rig.canonical().thread("b1").is_some(), "browser changes made while read-only are adopted");
    assert!(rig.live.read(|live| live.threads_notice.is_none()));
}

#[test]
fn a_lock_held_for_five_ticks_logs_once_then_the_change_lands() {
    let mut rig = rig();
    rig.step();
    rig.difit.browser_save(|threads| {
        threads.push(json!({"id": "b1", "filePath": "a.rs", "position": {"side": "new", "line": 1},
                            "messages": [browser_message("b1", "wait", "2026-12-07T01:00:00Z")]}));
    });
    let held = lock::acquire(&rig.path.with_extension("lock"), &quick()).unwrap();
    for _ in 0..6 {
        rig.step();
    }
    let logs = rig.live.take_logs();
    assert_eq!(logs.iter().filter(|line| line.contains("threads.lock")).count(), 1, "{logs:?}");
    assert!(logs.iter().any(|line| line.contains(&std::process::id().to_string())));
    drop(held);
    rig.step();
    assert!(rig.canonical().thread("b1").is_some());
}

#[test]
fn a_failed_push_keeps_the_base_and_retries() {
    let mut rig = rig();
    rig.step();
    rig.difit.0.lock().unwrap().fail_saves = true;
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    assert!(rig.difit.threads().is_empty());
    rig.difit.0.lock().unwrap().fail_saves = false;
    rig.step();
    assert_eq!(rig.difit.threads()[0]["id"], "thr-1");
}

#[test]
fn an_invalid_browser_edit_is_logged_once_and_retried_only_when_changed() {
    let mut rig = rig();
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    rig.step();
    let edit = |rig: &Rig, body: &str, at: &str| {
        rig.difit.browser_save(|threads| {
            threads[0]["messages"][0]["body"] = json!(body);
            threads[0]["messages"][0]["updatedAt"] = json!(at);
        });
    };
    edit(&rig, "   ", "2026-12-07T03:00:00Z");
    rig.step();
    rig.step();
    assert_eq!(rig.live.take_logs().len(), 1);
    assert_eq!(rig.canonical().threads[0].messages[0].body, "why?");
    edit(&rig, "ok", "2026-12-07T04:00:00Z");
    rig.step();
    assert_eq!(rig.canonical().threads[0].messages[0].body, "ok");
}

#[test]
fn an_unplaceable_file_thread_is_reported_and_not_projected() {
    let mut rig = rig();
    rig.difit.0.lock().unwrap().diff = Some(br#"{"files":[{"path":"a.rs","chunks":[{"lines":[{"type":"add","content":"x","newLineNumber":4}]}]}]}"#.to_vec());
    rig.write(|doc| {
        for (id, file) in [("in", "a.rs"), ("out", "z.rs")] {
            let mut thread = finding(id, vec![message(&format!("{id}-m"), AuthorRole::Human, "f")]);
            thread.anchor.kind = AnchorKind::File;
            thread.anchor.start = Some(None);
            thread.anchor.end = Some(None);
            thread.anchor.file = Some(Some(file.into()));
            doc.threads.push(thread);
        }
    });
    rig.step();
    let held = rig.difit.threads();
    assert_eq!(held.len(), 1);
    assert_eq!(held[0]["position"], json!({"side": "new", "line": 4}));
    rig.step();
    assert!(rig.live.read(|live| live.unplaced.contains("out")));
}
```

- [ ] **Step 2: Run them and watch them fail**

Run: `cd apps/difit-wrapper && cargo test bridge:: git_watcher::`

Expected: FAIL to compile with `cannot find type `SignatureSource``, `BridgeLive`, `CanonicalCache`, `PlacementCache`, `BridgeSync`, `BridgeConfig`, and `cannot find trait `DifitComments``.

- [ ] **Step 3: Add the signature source and the shared live state**

In `apps/difit-wrapper/src/git_watcher.rs`, add:

```rust
/// A cloneable handle to the latest diff signature, for readers on other
/// threads (the bridge caches anchor placement per signature).
#[derive(Debug, Clone, Default)]
pub struct SignatureSource(Arc<Mutex<Option<String>>>);

impl SignatureSource {
    /// A source that always reports `signature` (tests, disabled watchers).
    #[must_use]
    pub fn fixed(signature: Option<String>) -> Self {
        Self(Arc::new(Mutex::new(signature)))
    }

    /// The latest signature.
    #[must_use]
    pub fn current(&self) -> Option<String> {
        self.0.lock().ok().and_then(|guard| guard.clone())
    }
}
```

and inside `impl GitWatcher`:

```rust
    /// A handle that follows this watcher's signature.
    #[must_use]
    pub fn signature_source(&self) -> SignatureSource {
        SignatureSource(Arc::clone(&self.current))
    }
```

Add above the test in `live.rs`:

```rust
//! State the bridge shares with the web shell and the TUI: log lines for the
//! difit pane, the threads.json notice, the latest canonical document (the
//! dispatch source), the threads that cannot be placed in the current diff,
//! and the `/api/diff` query difit last made through the shell.

use std::collections::HashSet;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use crate::protocol::threads::ThreadsDoc;

/// Everything shared.
#[derive(Debug, Default)]
pub struct LiveState {
    /// Lines for the difit pane, oldest first.
    pub logs: Vec<String>,
    /// Why threads.json is read-only, when it is.
    pub threads_notice: Option<String>,
    /// The latest writable canonical document; `None` while read-only or disabled.
    pub canonical: Option<ThreadsDoc>,
    /// Open file and diff threads the current diff cannot show.
    pub unplaced: HashSet<String>,
    /// The query string of difit's last `/api/diff` request.
    pub diff_query: String,
}

/// A cloneable handle to [`LiveState`].
#[derive(Debug, Clone, Default)]
pub struct BridgeLive(Arc<Mutex<LiveState>>);

impl BridgeLive {
    /// Read under the lock.
    pub fn read<T>(&self, read: impl FnOnce(&LiveState) -> T) -> T {
        read(&self.lock())
    }

    /// Change under the lock.
    pub fn update<T>(&self, change: impl FnOnce(&mut LiveState) -> T) -> T {
        change(&mut self.lock())
    }

    /// Queue a line for the difit pane.
    pub fn log(&self, line: impl Into<String>) {
        self.lock().logs.push(line.into());
    }

    /// Take every queued line.
    #[must_use]
    pub fn take_logs(&self) -> Vec<String> {
        std::mem::take(&mut self.lock().logs)
    }

    fn lock(&self) -> MutexGuard<'_, LiveState> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}
```

- [ ] **Step 4: Implement the difit port, the canonical cache, and placement**

Create `apps/difit-wrapper/src/bridge/difit_api.rs`:

```rust
//! The difit comment endpoints the bridge uses, behind a trait so the driver
//! is tested against a fake with difit's real merge semantics.

use std::time::Duration;

use anyhow::{Result, anyhow};
use serde_json::{Value, json};

use super::difit_shape::DifitSnapshot;

/// difit's comment session and diff.
pub trait DifitComments: Send {
    /// `GET /api/comments-json`, or `None` when difit is unreachable.
    fn fetch(&self) -> Option<DifitSnapshot>;
    /// `POST /api/comments` with `{ threads, baseVersion }`.
    fn save(&self, threads: &[Value], base_version: i64) -> Result<()>;
    /// `GET /api/diff?<query>` bytes.
    fn diff(&self, query: &str) -> Option<Vec<u8>>;
}

/// [`DifitComments`] over HTTP on `port`.
pub struct DifitHttp {
    /// The difit port.
    pub port: u16,
}

impl DifitComments for DifitHttp {
    fn fetch(&self) -> Option<DifitSnapshot> {
        ureq::get(&format!("http://localhost:{}/api/comments-json", self.port))
            .config()
            .timeout_global(Some(Duration::from_millis(800)))
            .build()
            .call()
            .ok()?
            .body_mut()
            .read_json()
            .ok()
    }

    fn save(&self, threads: &[Value], base_version: i64) -> Result<()> {
        ureq::post(&format!("http://localhost:{}/api/comments", self.port))
            .config()
            .timeout_global(Some(Duration::from_secs(2)))
            .build()
            .send_json(json!({ "threads": threads, "baseVersion": base_version }))
            .map(|_| ())
            .map_err(|error| anyhow!("saving difit's comments: {error}"))
    }

    fn diff(&self, query: &str) -> Option<Vec<u8>> {
        let path = if query.is_empty() { "/api/diff".to_owned() } else { format!("/api/diff?{query}") };
        crate::web::proxy::get(self.port, &path).ok().map(|upstream| upstream.body)
    }
}
```

Add above the tests in `canonical.rs`:

```rust
//! The bridge's view of `threads.json`: stat each tick, read only when the
//! stamp moved, recognize the app's own write by its bytes, and drop to
//! read-only mode for a corrupt or newer file (never written, never pushed).

use std::path::PathBuf;

use crate::protocol::store::{self, FileStamp, ReadOutcome};
use crate::protocol::threads::ThreadsDoc;

/// What the bridge may do with `threads.json`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum CanonicalState {
    /// Storage is disabled for the session.
    Disabled,
    /// A valid document (empty when the file is missing).
    Writable(ThreadsDoc),
    /// Corrupt or newer: the reason.
    ReadOnly(String),
}

/// The stat-gated cache.
#[derive(Debug)]
pub struct CanonicalCache {
    path: Option<PathBuf>,
    stamp: Option<FileStamp>,
    read_once: bool,
    own_bytes: Option<Vec<u8>>,
    state: CanonicalState,
}

impl CanonicalCache {
    /// A cache for `path` (`None` when storage is disabled).
    #[must_use]
    pub fn new(path: Option<PathBuf>) -> Self {
        let state = if path.is_some() {
            CanonicalState::Writable(ThreadsDoc::empty())
        } else {
            CanonicalState::Disabled
        };
        Self { path, stamp: None, read_once: false, own_bytes: None, state }
    }

    /// Re-read when the stamp moved since the last read.
    pub fn refresh(&mut self) {
        let Some(path) = self.path.clone() else {
            return;
        };
        let stamp = store::stamp(&path);
        if self.read_once && stamp == self.stamp {
            return;
        }
        self.read_once = true;
        self.stamp = stamp;
        let outcome = store::read_doc::<ThreadsDoc>(&path);
        if let ReadOutcome::Valid { bytes, .. } = &outcome
            && self.own_bytes.as_deref() == Some(bytes.as_slice())
        {
            return;
        }
        self.state = match outcome {
            ReadOutcome::Missing => CanonicalState::Writable(ThreadsDoc::empty()),
            ReadOutcome::Valid { doc, .. } => CanonicalState::Writable(doc),
            ReadOutcome::Corrupt(reason) => {
                CanonicalState::ReadOnly(format!("{} is corrupt: {reason}", path.display()))
            }
            ReadOutcome::Newer(reason) => {
                CanonicalState::ReadOnly(format!("{} needs a newer dif: {reason}", path.display()))
            }
        };
    }

    /// Record the app's own write.
    pub fn note_written(&mut self, doc: ThreadsDoc, bytes: Vec<u8>) {
        self.own_bytes = Some(bytes);
        self.state = CanonicalState::Writable(doc);
    }

    /// Enter read-only mode (a write found the file corrupt or newer).
    pub fn note_read_only(&mut self, reason: String) {
        self.state = CanonicalState::ReadOnly(reason);
    }

    /// The current state.
    #[must_use]
    pub const fn state(&self) -> &CanonicalState {
        &self.state
    }

    /// The document when writable.
    #[must_use]
    pub const fn writable(&self) -> Option<&ThreadsDoc> {
        match &self.state {
            CanonicalState::Writable(doc) => Some(doc),
            _ => None,
        }
    }
}
```

Add above the tests in `placement.rs`:

```rust
//! File and diff anchor placement, cached per difit diff signature (the
//! repository diff signature plus difit's `/api/diff` query). The diff is
//! fetched only when an open file or diff thread needs placing.

use std::collections::{BTreeMap, HashSet};

use super::anchors::{DiffIndex, Placement};
use crate::protocol::threads::{AnchorKind, ThreadsDoc};

/// Where each open file or diff thread renders, and which cannot.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Placements {
    /// Placed threads by id.
    pub by_thread: BTreeMap<String, Placement>,
    /// Open file or diff threads the current diff cannot show.
    pub unplaced: HashSet<String>,
}

/// The cached diff index and the key it was built for.
#[derive(Debug, Default)]
pub struct PlacementCache {
    key: Option<String>,
    index: Option<DiffIndex>,
}

impl PlacementCache {
    /// Place every open file and diff thread in `doc`. `guide_paths` and
    /// `fetch` run only when such a thread exists; `fetch` runs again only
    /// when `key` changed or the last fetch failed.
    pub fn placements(
        &mut self,
        doc: &ThreadsDoc,
        key: &str,
        guide_paths: impl FnOnce() -> Vec<String>,
        fetch: impl FnOnce() -> Option<Vec<u8>>,
    ) -> Placements {
        let wanted: Vec<_> = doc
            .threads
            .iter()
            .filter(|thread| thread.is_open() && matches!(thread.anchor.kind, AnchorKind::File | AnchorKind::Diff))
            .collect();
        if wanted.is_empty() {
            return Placements::default();
        }
        if self.key.as_deref() != Some(key) || self.index.is_none() {
            self.index = fetch().and_then(|bytes| DiffIndex::from_diff_json(&bytes));
            self.key = self.index.is_some().then(|| key.to_owned());
        }
        let guide_paths = guide_paths();
        let mut placements = Placements::default();
        for thread in wanted {
            match self.index.as_ref().and_then(|index| index.place(&thread.anchor, &guide_paths)) {
                Some(placement) => {
                    placements.by_thread.insert(thread.id.clone(), placement);
                }
                None => {
                    placements.unplaced.insert(thread.id.clone());
                }
            }
        }
        placements
    }
}
```

- [ ] **Step 5: Implement the driver**

Replace `apps/difit-wrapper/src/bridge/sync.rs` with:

```rust
//! The per-tick bridge driver. The poller seeds a new difit comment session
//! ([`BridgeSync::needs_seed`], [`BridgeSync::seed`]) and otherwise runs
//! [`BridgeSync::tick`] after the GitHub pass: read `threads.json` when its
//! stamp moved, plan the three-way reconcile, apply canonical changes in one
//! locked write, push one `POST /api/comments`, and advance the base only on
//! agreement. No HTTP or git call runs while the lock is held.

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};

use super::adopt::{AdoptContext, agent_names};
use super::apply::find_invalid_changes;
use super::base::advance_base;
use super::canonical::{CanonicalCache, CanonicalState};
use super::difit_api::DifitComments;
use super::difit_shape::DifitSnapshot;
use super::live::BridgeLive;
use super::placement::{PlacementCache, Placements};
use super::projection::{project_all, projection_map};
use super::reconcile::{CanonicalChange, Plan, ReconcileInput, plan};
use super::seed::{is_new_session, seed_threads};
use super::view::{View, canonical_view, difit_view};
use super::write::apply_under_lock;
use crate::difit::editor::{DifitEdit, apply_edits};
use crate::git_watcher::SignatureSource;
use crate::github::content::PrContent;
use crate::protocol::guide::GuideDoc;
use crate::protocol::lock::{LockError, LockOptions, lock_path_for};
use crate::protocol::store::{ReadOutcome, StoreError, read_doc};
use crate::protocol::threads::ThreadsDoc;
use crate::protocol::timestamp;

/// Consecutive lock timeouts before one log line names the lock and holder.
const LOCK_TIMEOUT_REPORT_AFTER: u32 = 5;

/// What the driver needs besides difit.
pub struct BridgeConfig {
    /// `threads.json`, or `None` when storage is disabled.
    pub threads_path: Option<PathBuf>,
    /// `guide.json`, for diff anchor placement.
    pub guide_path: PathBuf,
    /// The reviewer handle difit's `User` maps to.
    pub reviewer: String,
    /// Lock timing.
    pub lock: LockOptions,
    /// The commit an adopted thread records (`None` for worktree scopes).
    pub commit: Box<dyn Fn() -> Option<String> + Send>,
    /// The repository diff signature (placement cache key).
    pub signature: SignatureSource,
    /// State shared with the shell and the TUI.
    pub live: BridgeLive,
}

/// The driver.
pub struct BridgeSync {
    config: BridgeConfig,
    difit: Box<dyn DifitComments>,
    canonical: CanonicalCache,
    placements: PlacementCache,
    base: View,
    tombstones: HashSet<String>,
    seeded: bool,
    last_version: Option<i64>,
    lock_timeouts: u32,
    rejected: HashMap<String, String>,
}

impl BridgeSync {
    /// A driver that has not seeded difit yet.
    #[must_use]
    pub fn new(config: BridgeConfig, difit: Box<dyn DifitComments>) -> Self {
        let canonical = CanonicalCache::new(config.threads_path.clone());
        Self {
            config,
            difit,
            canonical,
            placements: PlacementCache::default(),
            base: View::new(),
            tombstones: HashSet::new(),
            seeded: false,
            last_version: None,
            lock_timeouts: 0,
            rejected: HashMap::new(),
        }
    }

    /// Whether `snapshot` must be seeded instead of reconciled: the first
    /// fetch, or a new comment session.
    #[must_use]
    pub const fn needs_seed(&self, snapshot: &DifitSnapshot) -> bool {
        !self.seeded || is_new_session(snapshot.version, snapshot.threads.is_empty(), self.last_version)
    }

    /// Seed difit with the full projection merged with what it holds. A
    /// read-only or disabled `threads.json` seeds PR content only. The base
    /// resets and re-forms as difit confirms the seed.
    pub fn seed(&mut self, snapshot: &DifitSnapshot, content: &PrContent) {
        self.last_version = Some(snapshot.version);
        self.refresh();
        let doc = self.canonical.writable().cloned().unwrap_or_else(ThreadsDoc::empty);
        let placements = self.placements_for(&doc);
        let projection = project_all(&doc, &placements.by_thread, &self.config.reviewer, content);
        let threads = seed_threads(&snapshot.threads, &projection);
        let saved = threads.len() == snapshot.threads.len()
            || self.difit.save(&threads, snapshot.version).is_ok();
        if saved {
            self.seeded = true;
            self.base.clear();
        }
        self.publish(&placements);
    }

    /// One reconcile pass. Does nothing while `threads.json` is read-only or
    /// storage is disabled.
    pub fn tick(&mut self, snapshot: &DifitSnapshot, hidden: &dyn Fn(&str) -> bool, content: &PrContent) {
        self.last_version = Some(snapshot.version);
        self.refresh();
        let Some(doc) = self.canonical.writable().cloned() else {
            return;
        };
        let placements = self.placements_for(&doc);
        let difit = difit_view(&snapshot.threads, hidden, &placements.unplaced);
        let canonical = canonical_view(&doc, &placements.unplaced);
        let projection = projection_map(&doc, &placements.by_thread, &self.config.reviewer, content);
        let ctx = self.adopt_context(&doc, &difit);
        let input = ReconcileInput {
            base: &self.base,
            difit: &difit,
            canonical: &canonical,
            doc: &doc,
            difit_threads: &snapshot.threads,
            projection: &projection,
            tombstones: &self.tombstones,
            hidden,
        };
        let planned = self.without_rejected(plan(&input, &ctx));
        let written = self.write(&doc, &planned.canonical);
        self.tombstones.extend(planned.tombstones);
        self.push(snapshot, &planned.difit);
        self.base = advance_base(&self.base, &difit, &canonical_view(&written, &placements.unplaced));
        self.publish(&placements);
    }

    fn refresh(&mut self) {
        let was_read_only = matches!(self.canonical.state(), CanonicalState::ReadOnly(_));
        self.canonical.refresh();
        match self.canonical.state().clone() {
            CanonicalState::ReadOnly(reason) if !was_read_only => self.enter_read_only(&reason),
            CanonicalState::Writable(_) if was_read_only => {
                self.base.clear();
                self.config.live.update(|live| live.threads_notice = None);
                self.config.live.log("[dif] threads.json is readable again. Review comments sync again.");
            }
            _ => {}
        }
    }

    fn enter_read_only(&self, reason: &str) {
        let notice = format!(
            "threads.json is read-only for this session ({reason}). Fix the file or upgrade dif: until then browser comments stay in the browser and nothing is sent to the LLM."
        );
        self.config.live.log(format!("[dif] {notice}"));
        self.config.live.update(|live| {
            live.threads_notice = Some(notice);
            live.canonical = None;
        });
    }

    fn placements_for(&mut self, doc: &ThreadsDoc) -> Placements {
        let query = self.config.live.read(|live| live.diff_query.clone());
        let key = format!("{}?{query}", self.config.signature.current().unwrap_or_default());
        let guide_path = self.config.guide_path.clone();
        let guide_paths = move || match read_doc::<GuideDoc>(&guide_path) {
            ReadOutcome::Valid { doc, .. } => doc.paths(),
            _ => Vec::new(),
        };
        let difit = &self.difit;
        self.placements.placements(doc, &key, guide_paths, || difit.diff(&query))
    }

    fn adopt_context(&self, doc: &ThreadsDoc, difit: &View) -> AdoptContext {
        let adopting = difit.keys().any(|id| doc.thread(id).is_none());
        AdoptContext {
            reviewer: self.config.reviewer.clone(),
            commit: if adopting { (self.config.commit)() } else { None },
            agent_names: agent_names(doc),
            now: timestamp::utc_now(),
        }
    }

    fn without_rejected(&self, mut planned: Plan) -> Plan {
        planned.canonical.retain(|change| {
            let (key, fingerprint) = rejection_key(change);
            self.rejected.get(&key) != Some(&fingerprint)
        });
        planned
    }

    fn write(&mut self, doc: &ThreadsDoc, changes: &[CanonicalChange]) -> ThreadsDoc {
        let Some(path) = self.config.threads_path.clone().filter(|_| !changes.is_empty()) else {
            return doc.clone();
        };
        match apply_under_lock(&path, &self.config.lock, changes) {
            Ok((after, bytes)) => {
                self.lock_timeouts = 0;
                self.canonical.note_written(after.clone(), bytes);
                after
            }
            Err(error) => {
                self.note_write_error(&path, doc, changes, error);
                doc.clone()
            }
        }
    }

    fn note_write_error(&mut self, path: &Path, doc: &ThreadsDoc, changes: &[CanonicalChange], error: StoreError) {
        match error {
            StoreError::Lock(LockError::Timeout { holder, .. }) => {
                self.lock_timeouts += 1;
                if self.lock_timeouts == LOCK_TIMEOUT_REPORT_AFTER {
                    self.config.live.log(format!(
                        "[dif] {} stayed locked for {LOCK_TIMEOUT_REPORT_AFTER} ticks in a row (held by {holder}). Browser changes are saved once it is free.",
                        lock_path_for(path).display()
                    ));
                }
            }
            StoreError::Invalid(errors) => self.reject(doc, changes, &errors),
            StoreError::Corrupt(reason) | StoreError::Newer(reason) => {
                self.canonical.note_read_only(reason.clone());
                self.enter_read_only(&reason);
            }
            other => self.config.live.log(format!("[dif] Could not save threads.json: {other}")),
        }
    }

    fn reject(&mut self, doc: &ThreadsDoc, changes: &[CanonicalChange], errors: &[String]) {
        for index in find_invalid_changes(doc, changes) {
            self.config.live.log(format!(
                "[dif] A browser comment change was not saved to threads.json and stays in the browser only: {}",
                errors.join("; ")
            ));
            let (key, fingerprint) = rejection_key(&changes[index]);
            self.rejected.insert(key, fingerprint);
        }
    }

    fn push(&self, snapshot: &DifitSnapshot, edits: &[DifitEdit]) {
        if edits.is_empty() {
            return;
        }
        let mut threads = snapshot.threads.clone();
        apply_edits(&mut threads, edits);
        // A failed or merged push leaves the base where it was; the next tick plans again.
        let _ = self.difit.save(&threads, snapshot.version);
    }

    fn publish(&self, placements: &Placements) {
        let canonical = self.canonical.writable().cloned();
        let read_only = matches!(self.canonical.state(), CanonicalState::ReadOnly(_));
        self.config.live.update(|live| {
            live.canonical = canonical;
            live.unplaced.clone_from(&placements.unplaced);
            if !read_only {
                live.threads_notice = None;
            }
        });
    }
}

/// The id and content a rejected change is remembered by, so it is retried
/// only once difit holds something different.
fn rejection_key(change: &CanonicalChange) -> (String, String) {
    match change {
        CanonicalChange::AdoptThread(thread) => (thread.id.clone(), serde_json::to_string(thread).unwrap_or_default()),
        CanonicalChange::AppendMessage { message, .. } => (message.id.clone(), message.body.clone()),
        CanonicalChange::SetBody { message_id, body, .. } => (message_id.clone(), body.clone()),
        CanonicalChange::Resolve { thread_id } => (thread_id.clone(), "resolve".to_owned()),
        CanonicalChange::RemoveMessage { message_id } => (message_id.clone(), "remove".to_owned()),
    }
}

#[cfg(test)]
#[path = "sync_tests.rs"]
mod tests;
```

Make `apply_edits` usable here: it is already `pub` in `src/difit/editor.rs`. If the compiler rejects `const` on `BridgeSync::needs_seed`, drop it.

- [ ] **Step 6: Run the tests and watch them pass**

Run: `cd apps/difit-wrapper && cargo test bridge:: git_watcher::`

Expected: every `bridge::` test passes, including `bridge::sync::tests` (`13 passed`), plus the `git_watcher` test. `a_lock_held_for_five_ticks_logs_once_then_the_change_lands` takes about a second.

- [ ] **Step 7: Lint, full suite, commit**

Run: `cd apps/difit-wrapper && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test`

```bash
git add apps/difit-wrapper/src/bridge apps/difit-wrapper/src/git_watcher.rs
git commit -m "feat(difit-wrapper): add the per-tick threads bridge driver"
```

---
### Task 14: The cutover to canonical storage and the live bridge

help-me-pick: implement L4 (hours=4 cause=known material=familiar stakes=high verified=yes)

**Files:**
- Create: `apps/difit-wrapper/src/ports.rs`, `apps/difit-wrapper/tests/support/mod.rs`, `apps/difit-wrapper/tests/difit_bridge_live.rs`, `apps/difit-wrapper/tests/launch_files.rs`
- Delete: `apps/difit-wrapper/src/paths.rs`, `src/slug.rs`, `src/difit/transcript.rs`, `src/difit/importer.rs`, `src/tui/control.rs`, `src/tui/session_meta.rs`, `apps/difit-wrapper/tests/difit_roundtrip.rs`
- Modify: `src/lib.rs`, `src/config.rs`, `src/comparison.rs`, `src/git.rs`, `src/difit/mod.rs`, `src/difit/imports.rs`, `src/difit/server.rs`, `src/difit/poller.rs`, `src/web/mod.rs`, `src/web/server.rs`, `src/web/shell_routes.rs`, `src/web/groups.rs`, `src/tui/mod.rs`, `src/tui/app/mod.rs`, `src/tui/app/llm.rs`, `src/tui/app/review_surface.rs`, `src/tui/start_review/control.rs`, `src/tui/startup/mod.rs`, `src/tui/startup/surface.rs`, `src/tui/startup/llm_command.rs`, `tests/web_shell.rs`, `tests/web_shell_live.rs`
- Docs: `apps/difit-wrapper/AGENTS.md`, `docs/architecture.md`, `docs/data-model.md`, `docs/integrations.md`
- Test: `src/ports.rs`, `src/difit/poller.rs`, `src/difit/server.rs`, `src/tui/startup/mod.rs`, `src/web/groups.rs` unit tests; `tests/difit_bridge_live.rs`; `tests/launch_files.rs`

This task lands as one green commit so no intermediate state loses comments: the transcript, its importer, the session file, and the comparison control endpoint go away in the same change that makes `threads.json`, the private `github.json` content, and the bridge carry every comment. Prompts still name the legacy skill until Task 16; that is intentional and green. High risk (persistence, sync, migration): run the whole-task review after the unit reviews.

- [ ] **Step 1: Write the failing unit tests**

Create `apps/difit-wrapper/src/ports.rs` with only its tests, and add `pub mod ports;` to `src/lib.rs`:

```rust
//! Review ports.

#[cfg(test)]
mod tests {
    use std::path::Path;

    use super::*;
    use crate::protocol::addressing::{AddressInputs, create_review_paths_from_inputs};

    #[test]
    fn ports_hash_the_repo_branch_and_scope_keys() {
        let paths = create_review_paths_from_inputs(&AddressInputs {
            xdg_state_home: Some("/x/state"),
            home: Path::new("/home/u"),
            origin_url: Some("git@github.com:AvandarLabs/avandar.git"),
            common_git_dir: Path::new("/work/avandar/.git"),
            branch: "feat/share",
            comparison: "develop",
        })
        .unwrap();
        assert_eq!(port_for(&paths, ""), 4925);
        assert_eq!(port_for(&paths, "-shell"), 4630);
    }
}
```

In `apps/difit-wrapper/src/difit/server.rs` tests, delete `comment_arg_present_when_transcript_supplied` and add:

```rust
    #[test]
    fn the_command_never_seeds_comments() {
        let cmd = build_command(Path::new("/r"), &ComparisonKey::Uncommitted, 4600, "127.0.0.1", false);
        assert!(!cmd.contains("--comment"), "{cmd}");
    }
```

and drop the `None` transcript argument from every other `build_command` call in those tests.

In `apps/difit-wrapper/src/tui/startup/mod.rs` tests, replace `review_files_ready_waits_for_transcript_and_guides` with:

```rust
    #[test]
    fn a_review_is_ready_with_a_valid_v1_guide_and_its_markdown() {
        let tmp = tempfile::tempdir().unwrap();
        let state = tmp.path().display().to_string();
        let paths = crate::protocol::addressing::create_review_paths_from_inputs(
            &crate::protocol::addressing::AddressInputs {
                xdg_state_home: Some(&state),
                home: tmp.path(),
                origin_url: None,
                common_git_dir: tmp.path(),
                branch: "b",
                comparison: "develop",
            },
        )
        .unwrap();
        fs::create_dir_all(&paths.review_dir).unwrap();
        assert!(!review_ready(&paths));
        fs::write(paths.guide_md(), "# guide").unwrap();
        fs::write(paths.guide_json(), "[]").unwrap();
        assert!(!review_ready(&paths), "a legacy bare-array guide is not ready");
        fs::write(
            paths.guide_json(),
            "{\"version\": 1, \"comparison\": \"develop\", \"generatedAt\": \"2026-12-07T00:00:00Z\", \"groups\": []}\n",
        )
        .unwrap();
        assert!(review_ready(&paths));
        fs::remove_file(paths.guide_md()).unwrap();
        assert!(!review_ready(&paths), "the markdown guide is required too");
        assert!(!paths.threads_json().exists(), "readiness never creates threads.json");
    }
```

Add to the tests in `apps/difit-wrapper/src/difit/poller.rs` (replace the file's existing test module, which covered the transcript mirror):

```rust
#[cfg(test)]
mod tests {
    use std::sync::Arc;
    use std::sync::atomic::{AtomicUsize, Ordering};

    use serde_json::json;

    use super::*;
    use crate::bridge::difit_api::DifitComments;
    use crate::bridge::difit_shape::DifitSnapshot;
    use crate::bridge::live::BridgeLive;
    use crate::bridge::sync::{BridgeConfig, BridgeSync};
    use crate::git_watcher::SignatureSource;
    use crate::github::registry::SharedRegistry;
    use crate::protocol::lock::LockOptions;

    struct CountingPass(Arc<AtomicUsize>);

    impl GithubPass for CountingPass {
        fn tick(&mut self, _snapshot: &Snapshot) {
            self.0.fetch_add(1, Ordering::SeqCst);
        }
    }

    struct NullDifit;

    impl DifitComments for NullDifit {
        fn fetch(&self) -> Option<DifitSnapshot> {
            None
        }
        fn save(&self, _threads: &[serde_json::Value], _base_version: i64) -> anyhow::Result<()> {
            Ok(())
        }
        fn diff(&self, _query: &str) -> Option<Vec<u8>> {
            None
        }
    }

    fn parts(passes: &Arc<AtomicUsize>, registry: SharedRegistry) -> PollerParts {
        let config = BridgeConfig {
            threads_path: None,
            guide_path: "/no/guide.json".into(),
            reviewer: "jp".into(),
            lock: LockOptions::default(),
            commit: Box::new(|| None),
            signature: SignatureSource::default(),
            live: BridgeLive::default(),
        };
        PollerParts {
            github: Some(Box::new(CountingPass(Arc::clone(passes)))),
            registry,
            bridge: BridgeSync::new(config, Box::new(NullDifit)),
        }
    }

    #[test]
    fn a_seed_tick_skips_the_github_pass() {
        let passes = Arc::new(AtomicUsize::new(0));
        let mut parts = parts(&passes, SharedRegistry::in_memory());
        let empty = json!({"version": 0, "threads": []});
        tick(&mut parts, &empty);
        assert_eq!(passes.load(Ordering::SeqCst), 0, "the first fetch seeds");
        tick(&mut parts, &empty);
        assert_eq!(passes.load(Ordering::SeqCst), 1);
        tick(&mut parts, &json!({"version": 4, "threads": []}));
        assert_eq!(passes.load(Ordering::SeqCst), 2);
        tick(&mut parts, &empty);
        assert_eq!(passes.load(Ordering::SeqCst), 2, "a restarted session seeds again");
    }

    #[test]
    fn a_normal_tick_keeps_pr_content_privately() {
        let passes = Arc::new(AtomicUsize::new(0));
        let registry = SharedRegistry::in_memory();
        registry.mark_pending(&["gh-1".to_owned()]);
        let mut parts = parts(&passes, registry.clone());
        let snapshot = json!({"version": 2, "threads": [
            {"id": "gh-1", "filePath": "a.rs", "position": {"side": "new", "line": 1},
             "messages": [{"id": "gh-1", "body": "pr", "author": "User"}]}]});
        tick(&mut parts, &snapshot);
        tick(&mut parts, &snapshot);
        assert_eq!(registry.snapshot().content.threads.len(), 1);
    }
}
```

In `apps/difit-wrapper/src/web/groups.rs`, replace the test module with v1 cases:

```rust
#[cfg(test)]
mod tests {
    use super::*;

    const GUIDE: &str = r#"{"version": 1, "comparison": "develop", "generatedAt": "2026-12-07T00:00:00Z",
      "groups": [
        {"n": 1, "kind": "bug", "ticket": "PP-39", "name": "ordering", "orient": "x",
         "files": [{"path": "src/a.ts", "tag": "t"}, {"path": "src/b.ts", "tag": ""}]},
        {"n": 3, "kind": "enhancement", "name": "pill", "orient": "", "files": [{"path": "src/c.ts", "tag": ""}]}]}"#;

    fn write(text: &str) -> tempfile::NamedTempFile {
        let file = tempfile::NamedTempFile::new().unwrap();
        std::fs::write(file.path(), text).unwrap();
        file
    }

    #[test]
    fn a_v1_guide_yields_group_file_sets() {
        let file = write(GUIDE);
        let groups = Groups::load(file.path());
        assert_eq!(groups.allowed(1), HashSet::from(["src/a.ts".to_owned(), "src/b.ts".to_owned()]));
        assert!(groups.allowed(99).is_empty());
        assert_eq!(groups.all_files().len(), 3);
    }

    #[test]
    fn a_missing_invalid_or_legacy_guide_offers_no_groups() {
        assert!(Groups::load(Path::new("/no/such/guide.json")).groups.is_empty());
        for text in ["not json", "[{\"n\": 1, \"files\": [{\"path\": \"a\"}]}]", "{\"version\": 2}"] {
            assert!(Groups::load(write(text).path()).groups.is_empty(), "{text}");
        }
        assert_eq!(read_roster(Path::new("/no/such/guide.json")), b"[]");
    }
}
```

- [ ] **Step 2: Write the failing integration tests**

Create `apps/difit-wrapper/tests/support/mod.rs`:

```rust
//! Helpers shared by the integration test binaries; each binary uses a subset.
#![allow(dead_code)]

use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Arc;

use dif::bridge::live::BridgeLive;
use dif::github::registry::SharedRegistry;
use dif::inject::mode::DispatchControl;
use dif::protocol::addressing::{AddressInputs, ReviewPaths, create_review_paths_from_inputs};
use dif::web::{CommentChannels, ShellConfig};

/// A port the OS reports free right now.
pub fn free_port() -> u16 {
    std::net::TcpListener::bind("127.0.0.1:0")
        .unwrap()
        .local_addr()
        .unwrap()
        .port()
}

/// Whether `bin arg` runs successfully.
pub fn have(bin: &str, arg: &str) -> bool {
    Command::new(bin)
        .arg(arg)
        .output()
        .is_ok_and(|output| output.status.success())
}

/// Review paths for `feat/web-shell` against `develop` under `state_root`.
pub fn review_paths(state_root: &Path) -> ReviewPaths {
    let state = state_root.display().to_string();
    create_review_paths_from_inputs(&AddressInputs {
        xdg_state_home: Some(&state),
        home: Path::new("/nonexistent-home"),
        origin_url: Some("git@github.com:o/r.git"),
        common_git_dir: Path::new("/w/r/.git"),
        branch: "feat/web-shell",
        comparison: "develop",
    })
    .unwrap()
}

/// A shell config for `review`.
pub fn shell_config(difit_port: u16, shell_port: u16, review: ReviewPaths, repo_root: PathBuf) -> ShellConfig {
    ShellConfig {
        difit_port,
        shell_port,
        branch: review.branch.clone(),
        worktree: "web-shell".to_owned(),
        review,
        repo_root,
        storage_ready: true,
    }
}

/// Comment channels around `github`.
pub fn channels(github: SharedRegistry) -> CommentChannels {
    CommentChannels {
        dispatch: Arc::new(DispatchControl::new()),
        github,
        live: BridgeLive::default(),
    }
}
```

Create `apps/difit-wrapper/tests/launch_files.rs`:

```rust
//! What a launch writes: canonical files and owner-only private files under
//! the review state root, and nothing under the repository's `.difit/`.

mod support;

use std::os::unix::fs::PermissionsExt;
use std::path::Path;

use dif::bridge::difit_api::DifitComments;
use dif::bridge::difit_shape::DifitSnapshot;
use dif::bridge::live::BridgeLive;
use dif::bridge::sync::{BridgeConfig, BridgeSync};
use dif::git_watcher::SignatureSource;
use dif::github::content::PrContent;
use dif::github::registry::SharedRegistry;
use dif::protocol::git_inputs::{StateEnv, git_command, resolve_review_paths_from_git};
use dif::protocol::lock::LockOptions;
use dif::viewer_state::held::HeldComments;
use dif::viewer_state::llm_session::write_session_id;
use dif::viewer_state::runtime::{self, RuntimeMeta};
use dif::viewer_state::storage::ReviewStorage;
use dif::web::WebShell;
use serde_json::{Value, json};

struct OneBrowserComment;

impl DifitComments for OneBrowserComment {
    fn fetch(&self) -> Option<DifitSnapshot> {
        None
    }
    fn save(&self, _threads: &[Value], _base_version: i64) -> anyhow::Result<()> {
        Ok(())
    }
    fn diff(&self, _query: &str) -> Option<Vec<u8>> {
        None
    }
}

fn mode(path: &Path) -> u32 {
    std::fs::metadata(path).unwrap().permissions().mode() & 0o777
}

fn git(dir: &Path, args: &[&str]) {
    assert!(git_command(dir).args(args).status().unwrap().success(), "git {args:?}");
}

#[test]
fn a_launch_writes_owner_only_review_state_and_nothing_under_dot_difit() {
    if !support::have("git", "--version") {
        eprintln!("SKIP: git not available");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    let repo = tmp.path().join("repo");
    std::fs::create_dir(&repo).unwrap();
    git(&repo, &["init", "-q", "-b", "feat/x"]);
    git(&repo, &["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "init"]);
    let env = StateEnv { xdg_state_home: Some(tmp.path().join("state").display().to_string()), home: tmp.path().join("home") };
    let storage = ReviewStorage::prepare(resolve_review_paths_from_git(&repo, "develop", &env).unwrap());
    assert!(storage.is_ready());

    let viewer = &storage.viewer;
    runtime::write(&viewer.session, &RuntimeMeta {
        pid: 1, difit_port: 4600, shell_port: 4601, shell_url: "http://127.0.0.1:4601/".into(),
        comparison: "develop".into(), started_at: "2026-12-07T00:00:00Z".into(),
    }).unwrap();
    SharedRegistry::load(viewer.github.clone()).mark_pending(&["pr-1".to_owned()]);
    HeldComments::load(storage.when_ready(&viewer.held)).save(&["m2".to_owned()]);
    write_session_id(&viewer.claude_session, "session-id").unwrap();

    let mut bridge = BridgeSync::new(BridgeConfig {
        threads_path: storage.when_ready(&storage.paths.threads_json()),
        guide_path: storage.paths.guide_json(),
        reviewer: "jp".into(),
        lock: LockOptions::default(),
        commit: Box::new(|| None),
        signature: SignatureSource::default(),
        live: BridgeLive::default(),
    }, Box::new(OneBrowserComment));
    let browser = DifitSnapshot { version: 1, threads: vec![json!({"id": "b1", "filePath": "a.rs",
        "position": {"side": "new", "line": 1},
        "messages": [{"id": "b1", "body": "hi", "author": "User",
                      "createdAt": "2026-12-07T00:00:00Z", "updatedAt": "2026-12-07T00:00:00Z"}]})] };
    bridge.seed(&DifitSnapshot::default(), &PrContent::default());
    bridge.tick(&browser, &|_: &str| false, &PrContent::default());

    let shell_port = support::free_port();
    let config = support::shell_config(support::free_port(), shell_port, storage.paths.clone(), repo.clone());
    let shell = WebShell::start(config, support::channels(SharedRegistry::in_memory())).unwrap();
    drop(shell);

    assert!(!repo.join(".difit").exists(), "nothing is written under .difit/");
    for dir in [&storage.paths.review_dir, &viewer.dir] {
        assert_eq!(mode(dir), 0o700, "{}", dir.display());
    }
    for file in [&storage.paths.threads_json(), &viewer.github, &viewer.held, &viewer.session, &viewer.claude_session] {
        assert_eq!(mode(file), 0o600, "{}", file.display());
    }
    let threads = std::fs::read_to_string(storage.paths.threads_json()).unwrap();
    assert!(threads.contains("\"b1\"") && !threads.contains("pr-1"));
}

#[test]
fn the_config_command_is_the_only_dot_difit_writer() {
    let tmp = tempfile::tempdir().unwrap();
    dif::config::set(tmp.path(), "claude_cmd", "claude --model opus").unwrap();
    let entries: Vec<_> = std::fs::read_dir(tmp.path().join(".difit")).unwrap().flatten()
        .map(|entry| entry.file_name().to_string_lossy().into_owned()).collect();
    assert_eq!(entries, ["dif.config.json"]);
}
```

Create `apps/difit-wrapper/tests/difit_bridge_live.rs`:

```rust
//! The threads bridge against a real difit 5.0.8: seeding, external writes,
//! browser saves with baseVersion, Resolve, reseeding a restarted difit, and
//! a stale push. Skips when git or difit is absent.

mod support;

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::process::Command;

use dif::bridge::difit_api::{DifitComments, DifitHttp};
use dif::bridge::live::BridgeLive;
use dif::bridge::sync::{BridgeConfig, BridgeSync};
use dif::comparison::ComparisonKey;
use dif::difit::server;
use dif::git_watcher::SignatureSource;
use dif::github::content::PrContent;
use dif::protocol::fs_secure::write_atomic;
use dif::protocol::lock::LockOptions;
use dif::protocol::store::{ReadOutcome, read_doc, update_doc};
use dif::protocol::threads::{Category, Severity, ThreadState, ThreadsDoc};
use dif::pty_pane::PtyPane;
use serde_json::{Value, json};

const SHA: &str = "194f6de1e0a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6";

fn git(repo: &Path, args: &[&str]) {
    assert!(Command::new("git").args(args).current_dir(repo).status().unwrap().success(), "git {args:?}");
}

struct Live {
    _tmp: tempfile::TempDir,
    repo: PathBuf,
    threads: PathBuf,
    port: u16,
    difit: PtyPane,
    sync: BridgeSync,
}

fn seed_doc() -> Value {
    json!({"version": 1, "threads": [{
        "id": "thr-1",
        "anchor": {"kind": "line", "file": "file.txt", "side": "RIGHT", "start": 2, "end": 2, "commit": SHA, "snapshot": null},
        "state": "open", "outdated": false, "category": "finding", "severity": "high",
        "messages": [
            {"id": "msg-1", "author": "jp", "authorRole": "human", "body": "why?",
             "createdAt": "2026-12-07T00:00:00Z", "updatedAt": "2026-12-07T00:00:00Z"},
            {"id": "msg-2", "author": "claude", "authorRole": "agent", "body": "because",
             "createdAt": "2026-12-07T00:01:00Z", "updatedAt": "2026-12-07T00:01:00Z"}]}]})
}

fn start() -> Option<Live> {
    if !support::have("git", "--version") || !support::have("difit", "--version") {
        eprintln!("SKIP: git or difit not available");
        return None;
    }
    let tmp = tempfile::tempdir().unwrap();
    let repo = tmp.path().join("repo");
    std::fs::create_dir(&repo).unwrap();
    git(&repo, &["init", "-q"]);
    git(&repo, &["config", "user.email", "t@t.test"]);
    git(&repo, &["config", "user.name", "Test"]);
    std::fs::write(repo.join("file.txt"), "line one\n").unwrap();
    git(&repo, &["add", "."]);
    git(&repo, &["commit", "-q", "-m", "init"]);
    std::fs::write(repo.join("file.txt"), "line one\nline two\n").unwrap();
    let threads = tmp.path().join("threads.json");
    std::fs::write(&threads, serde_json::to_vec_pretty(&seed_doc()).unwrap()).unwrap();
    let port = server::pick_port(support::free_port());
    let difit = server::spawn(&repo, &ComparisonKey::Uncommitted, port, "127.0.0.1", false, 24, 80).unwrap();
    assert!(server::wait_until_ready(port, 75), "difit never became ready");
    let sync = bridge(&threads, port);
    Some(Live { _tmp: tmp, repo, threads, port, difit, sync })
}

fn bridge(threads: &Path, port: u16) -> BridgeSync {
    BridgeSync::new(BridgeConfig {
        threads_path: Some(threads.to_path_buf()),
        guide_path: threads.with_file_name("guide.json"),
        reviewer: "jp".into(),
        lock: LockOptions::default(),
        commit: Box::new(|| None),
        signature: SignatureSource::fixed(Some("live".into())),
        live: BridgeLive::default(),
    }, Box::new(DifitHttp { port }))
}

impl Live {
    fn http(&self) -> DifitHttp {
        DifitHttp { port: self.port }
    }

    fn step(&mut self) {
        let snapshot = self.http().fetch().expect("difit answers");
        if self.sync.needs_seed(&snapshot) {
            self.sync.seed(&snapshot, &PrContent::default());
        } else {
            self.sync.tick(&snapshot, &|_: &str| false, &PrContent::default());
        }
    }

    fn settle(&mut self) {
        for _ in 0..3 {
            self.step();
        }
    }

    fn browser_save(&self, change: impl FnOnce(&mut Vec<Value>)) {
        let snapshot = self.http().fetch().unwrap();
        let mut threads = snapshot.threads;
        change(&mut threads);
        self.http().save(&threads, snapshot.version).unwrap();
    }

    fn difit_threads(&self) -> Vec<Value> {
        self.http().fetch().unwrap().threads
    }

    fn canonical(&self) -> ThreadsDoc {
        let ReadOutcome::Valid { doc, .. } = read_doc::<ThreadsDoc>(&self.threads) else { panic!("threads.json unreadable") };
        doc
    }
}

fn message_ids(thread: &Value) -> Vec<String> {
    thread["messages"].as_array().unwrap().iter().map(|m| m["id"].as_str().unwrap().to_owned()).collect()
}

fn browser_message(id: &str, body: &str) -> Value {
    json!({"id": id, "body": body, "author": "User", "createdAt": "2026-12-07T05:00:00.000Z", "updatedAt": "2026-12-07T05:00:00.000Z"})
}

#[test]
fn seeding_keeps_distinct_thread_and_message_ids() {
    let Some(mut live) = start() else { return };
    live.settle();
    let held = live.difit_threads();
    assert_eq!(held[0]["id"], "thr-1");
    assert_eq!(message_ids(&held[0]), ["msg-1", "msg-2"]);
    assert_eq!(held[0]["messages"][0]["author"], "User");
}

#[test]
fn an_external_write_reaches_difit_while_a_browser_save_is_kept() {
    let Some(mut live) = start() else { return };
    live.settle();
    update_doc::<ThreadsDoc, ()>(&live.threads, &LockOptions::default(), |doc| {
        let mut reply = doc.threads[0].messages[1].clone();
        reply.id = "msg-3".into();
        reply.body = "via the store".into();
        doc.threads[0].messages.push(reply);
    }).unwrap();
    live.browser_save(|threads| threads.push(json!({"id": "b1", "filePath": "file.txt",
        "position": {"side": "new", "line": 1}, "messages": [browser_message("b1", "browser thread")]})));
    live.settle();
    let mut raw = live.canonical();
    let mut extra = raw.threads[0].clone();
    extra.id = "thr-raw".into();
    extra.messages.truncate(1);
    extra.messages[0].id = "msg-raw".into();
    raw.threads.push(extra);
    write_atomic(&live.threads, &dif::protocol::json_format::to_pretty_bytes(&raw).unwrap()).unwrap();
    live.settle();
    let held = live.difit_threads();
    let ids: HashSet<_> = held.iter().map(|thread| thread["id"].as_str().unwrap().to_owned()).collect();
    assert!(ids.contains("b1") && ids.contains("thr-raw"), "{ids:?}");
    assert!(message_ids(&held[0]).contains(&"msg-3".to_owned()));
    assert!(live.canonical().thread("b1").is_some(), "the browser save landed in threads.json");
}

#[test]
fn a_browser_save_lands_with_metadata_and_ids_preserved() {
    let Some(mut live) = start() else { return };
    live.settle();
    live.browser_save(|threads| threads[0]["messages"].as_array_mut().unwrap().push(browser_message("msg-b", "follow-up")));
    live.settle();
    let thread = live.canonical().thread("thr-1").cloned().unwrap();
    assert_eq!((thread.category, thread.severity), (Category::Finding, Some(Some(Severity::High))));
    assert_eq!(thread.anchor.commit, Some(Some(SHA.to_owned())));
    assert_eq!(thread.messages.last().unwrap().id, "msg-b");
    assert_eq!(thread.messages.last().unwrap().author, "jp");
}

#[test]
fn a_browser_resolve_sets_resolved() {
    let Some(mut live) = start() else { return };
    live.settle();
    live.browser_save(Vec::clear);
    live.settle();
    assert_eq!(live.canonical().threads[0].state, ThreadState::Resolved);
    assert!(live.difit_threads().is_empty(), "never reopened");
}

#[test]
fn a_restarted_difit_is_reseeded_from_threads_json() {
    let Some(mut live) = start() else { return };
    live.settle();
    live.difit.kill_child();
    assert!(server::wait_until_port_free(live.port, 100));
    let command = server::build_command(&live.repo, &ComparisonKey::Uncommitted, live.port, "127.0.0.1", false);
    live.difit.respawn_shell_command_with_env(&command, &[], &live.repo).unwrap();
    assert!(server::wait_until_ready(live.port, 75));
    live.settle();
    assert_eq!(live.difit_threads()[0]["id"], "thr-1");
    assert_eq!(live.canonical().threads[0].state, ThreadState::Open);
}

#[test]
fn a_stale_push_keeps_the_browser_save_and_retries_the_removal() {
    let Some(mut live) = start() else { return };
    live.settle();
    update_doc::<ThreadsDoc, ()>(&live.threads, &LockOptions::default(), |doc| {
        doc.threads[0].messages.pop();
    }).unwrap();
    let stale = live.http().fetch().unwrap();
    live.browser_save(|threads| threads[0]["messages"].as_array_mut().unwrap().push(browser_message("msg-late", "late")));
    live.sync.tick(&stale, &|_: &str| false, &PrContent::default());
    assert!(message_ids(&live.difit_threads()[0]).contains(&"msg-2".to_owned()), "difit merged the stale push");
    live.settle();
    let ids = message_ids(&live.difit_threads()[0]);
    assert!(!ids.contains(&"msg-2".to_owned()) && ids.contains(&"msg-late".to_owned()), "{ids:?}");
    assert!(live.canonical().threads[0].messages.iter().any(|m| m.id == "msg-late"));
}
```

- [ ] **Step 3: Run the new tests and watch them fail**

Run: `cd apps/difit-wrapper && cargo test --test launch_files --test difit_bridge_live`

Expected: FAIL to compile with `unresolved import `dif::web::ShellConfig``, `no field `live` on type `CommentChannels``, and `this function takes 6 arguments but 5 were supplied` for `server::build_command`.

- [ ] **Step 4: Remove the legacy modules**

```bash
cd apps/difit-wrapper
git rm -q src/paths.rs src/slug.rs src/difit/transcript.rs src/difit/importer.rs src/tui/control.rs src/tui/session_meta.rs tests/difit_roundtrip.rs
```

- `src/lib.rs`: remove `pub mod paths;` and `pub mod slug;`; keep the list alphabetical; drop the `slug` line from the crate doc and add `//!   - [`ports`]: deterministic difit and shell ports.`
- `src/difit/mod.rs`: remove `pub mod importer;` and `pub mod transcript;`; the doc becomes "The difit integration: comment snapshot types, spawning the server, the in-place comment editor, and the background poller."
- `src/tui/mod.rs`: remove `pub mod control;` and `pub mod session_meta;`.
- `src/difit/imports.rs`: delete `thread_type`, `ImportEntry`, `DIFIT_DEFAULT_AUTHOR`, `author_for`, `thread_to_imports`, `snapshot_to_imports`, `nonempty`, and every test that used them. Keep `Snapshot`, `ServerThread`, `ServerMessage`, and `reviewer_name`. The module doc becomes: "difit's `GET /api/comments-json` snapshot types and the reviewer handle."
- `src/comparison.rs`: delete `scope_slug` and the two `scope_slug_*` tests, and drop the "transcript scope slug" bullet from the module doc (the review directory comes from `protocol::addressing`).
- `src/git.rs`: delete `current_branch` (the branch comes from `protocol::git_inputs::resolve_current_branch`).
- `src/config.rs`: replace the body of `config_path` with `repo_root.join(".difit").join("dif.config.json")`, remove `use crate::paths;`, and add to its doc: "Configuration, not review state: it stays in the repository's `.difit/`."

- [ ] **Step 5: Add ports and drop difit's comment seeding**

Add above the tests in `src/ports.rs`:

```rust
//! Deterministic ports for one review: 32-bit FNV-1a over
//! `<repo-key>/<branch-key>/<scope-key>` plus a role suffix (`""` for difit,
//! `-shell` for the web shell) into `4500..5000`. [`crate::difit::server::pick_port`]
//! still falls back to a free port when the preferred one is taken.

use crate::protocol::addressing::{ReviewPaths, fnv1a_32};

const PORT_BASE: u16 = 4500;
const PORT_SPAN: u32 = 500;

/// The preferred port for `role_suffix` in this review.
#[must_use]
pub fn port_for(paths: &ReviewPaths, role_suffix: &str) -> u16 {
    let key = format!("{}/{}/{}{role_suffix}", paths.repo_key, paths.branch_key, paths.scope_key);
    let offset = u16::try_from(fnv1a_32(key.as_bytes()) % PORT_SPAN).unwrap_or_default();
    PORT_BASE + offset
}
```

In `src/difit/server.rs`, remove the `transcript_raw` parameter from `build_command` and `spawn` and the `--comment` branch; update the module doc (no seeding: the bridge seeds comments over HTTP) and the `build_command` doc's shape line to end at `[--no-open]`.

- [ ] **Step 6: Rewrite the poller around the bridge**

Replace `apps/difit-wrapper/src/difit/poller.rs` above its test module with:

```rust
//! Background poller. Each tick fetches difit's comments once, then either
//! seeds a new comment session (skipping the GitHub pass and the reconcile,
//! so neither reads an empty session as mass deletion) or runs the GitHub
//! pass, refreshes the private PR content, and runs the threads bridge. The
//! latest snapshot is published for the TUI.

use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use serde_json::Value;

use super::imports::Snapshot;
use crate::bridge::difit_shape::DifitSnapshot;
use crate::bridge::sync::BridgeSync;
use crate::github::content::content_from_snapshot;
use crate::github::registry::SharedRegistry;
use crate::github::sync::GithubSync;

/// The GitHub sync pass, behind a trait so the seed-tick rule is testable.
pub trait GithubPass: Send {
    /// Run one pass against `snapshot`.
    fn tick(&mut self, snapshot: &Snapshot);
}

impl GithubPass for GithubSync {
    fn tick(&mut self, snapshot: &Snapshot) {
        Self::tick(self, snapshot);
    }
}

/// Everything a tick drives.
pub struct PollerParts {
    /// The GitHub pass (`None` in tests that do not need it).
    pub github: Option<Box<dyn GithubPass>>,
    /// The private registry and PR content.
    pub registry: SharedRegistry,
    /// The threads bridge.
    pub bridge: BridgeSync,
}

/// Handle to the running poller thread and the latest snapshot it has seen.
pub struct Poller {
    latest: Arc<Mutex<Option<Snapshot>>>,
    stop: Arc<AtomicBool>,
    handle: Option<JoinHandle<()>>,
}

impl Poller {
    /// Poll difit on `port` every `interval` until [`Poller::stop`] or drop.
    #[must_use]
    pub fn start(port: u16, interval: Duration, mut parts: PollerParts) -> Self {
        let latest = Arc::new(Mutex::new(None));
        let stop = Arc::new(AtomicBool::new(false));
        let handle = {
            let latest = Arc::clone(&latest);
            let stop = Arc::clone(&stop);
            thread::spawn(move || run(port, interval, &latest, &stop, &mut parts))
        };
        Self { latest, stop, handle: Some(handle) }
    }

    /// A clone of the most recent snapshot, if any has been fetched.
    #[must_use]
    pub fn latest(&self) -> Option<Snapshot> {
        self.latest.lock().ok().and_then(|guard| guard.clone())
    }

    /// Signal the thread to stop and join it.
    pub fn stop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
        if let Some(handle) = self.handle.take() {
            let _ = handle.join();
        }
    }
}

impl Drop for Poller {
    fn drop(&mut self) {
        self.stop();
    }
}

fn run(port: u16, interval: Duration, latest: &Arc<Mutex<Option<Snapshot>>>, stop: &Arc<AtomicBool>, parts: &mut PollerParts) {
    let url = format!("http://localhost:{port}/api/comments-json");
    while !stop.load(Ordering::Relaxed) {
        if let Some(snapshot) = fetch(&url).and_then(|raw| tick(parts, &raw))
            && let Ok(mut slot) = latest.lock()
        {
            *slot = Some(snapshot);
        }
        sleep_interruptible(interval, stop);
    }
}

/// One tick against difit's raw `/api/comments-json` answer.
fn tick(parts: &mut PollerParts, raw: &Value) -> Option<Snapshot> {
    let difit: DifitSnapshot = serde_json::from_value(raw.clone()).ok()?;
    let snapshot: Snapshot = serde_json::from_value(raw.clone()).ok()?;
    if parts.bridge.needs_seed(&difit) {
        let content = parts.registry.snapshot().content;
        parts.bridge.seed(&difit, &content);
        return Some(snapshot);
    }
    if let Some(github) = parts.github.as_mut() {
        github.tick(&snapshot);
    }
    let pr_ids: HashSet<String> = parts.registry.read(|state| state.registry.comments.keys().cloned().collect());
    parts.registry.set_content(content_from_snapshot(&difit.threads, |id| pr_ids.contains(id)));
    let hidden = parts.registry.github_ids();
    let content = parts.registry.snapshot().content;
    parts.bridge.tick(&difit, &|id: &str| hidden.contains(id), &content);
    Some(snapshot)
}

fn fetch(url: &str) -> Option<Value> {
    ureq::get(url)
        .config()
        .timeout_global(Some(Duration::from_millis(800)))
        .build()
        .call()
        .ok()?
        .body_mut()
        .read_json::<Value>()
        .ok()
}

/// Sleep `interval`, waking every 100 ms to notice the stop flag.
fn sleep_interruptible(interval: Duration, stop: &Arc<AtomicBool>) {
    let tick = Duration::from_millis(100);
    let mut elapsed = Duration::ZERO;
    while elapsed < interval && !stop.load(Ordering::Relaxed) {
        thread::sleep(tick);
        elapsed += tick;
    }
}
```

- [ ] **Step 7: Point the web shell at canonical files**

In `src/web/mod.rs`:

- Add `live: crate::bridge::live::BridgeLive` to `CommentChannels` (doc: "Bridge state: log lines, notices, the canonical document, unplaced threads, and difit's diff query.").
- Add the config type and change `start`:

```rust
/// Everything the shell serves besides the comment channels.
#[derive(Debug, Clone)]
pub struct ShellConfig {
    /// The difit server to proxy.
    pub difit_port: u16,
    /// The port to bind.
    pub shell_port: u16,
    /// This review's canonical paths.
    pub review: crate::protocol::addressing::ReviewPaths,
    /// The branch under review (header title).
    pub branch: String,
    /// The checkout directory name (header pill when it differs).
    pub worktree: String,
    /// The repository root (viewed hashing reads files here).
    pub repo_root: PathBuf,
    /// Whether review state may be written.
    pub storage_ready: bool,
}
```

```rust
    /// Bind the shell on `config.shell_port` and start serving.
    pub fn start(config: ShellConfig, channels: CommentChannels) -> Result<Self> {
        let shell_port = config.shell_port;
        let server = Server::http(("127.0.0.1", shell_port))
            .map_err(|e| anyhow!("web shell failed to bind port {shell_port}: {e}"))?;
        let server = Arc::new(server);
        let regen = Arc::new(AtomicBool::new(false));
        let difit_restarts = Arc::new(AtomicU64::new(0));
        let ctx = Arc::new(Ctx {
            difit_port: config.difit_port,
            review: config.review,
            branch: config.branch,
            worktree: config.worktree,
            repo_root: config.repo_root,
            storage_ready: config.storage_ready,
            regen: Arc::clone(&regen),
            difit_restarts: Arc::clone(&difit_restarts),
            asset_version: asset_version(),
            dispatch: channels.dispatch,
            github: channels.github,
            live: channels.live,
        });
        let srv = Arc::clone(&server);
        let handle = std::thread::spawn(move || server::serve(&srv, &ctx));
        Ok(Self { port: shell_port, server, handle: Some(handle), regen, difit_restarts })
    }
```

In `src/web/server.rs`, replace the `guide_json_path`, `diff_summary_path`, and `test_plan_path` fields of `Ctx` with `review: ReviewPaths`, `repo_root: PathBuf`, `storage_ready: bool`, and `live: BridgeLive` (each with a one-line doc), use `ctx.review.guide_json()` in `serve_api_diff`, and record difit's own query at the top of `serve_api_diff`:

```rust
    if !query.is_empty() {
        ctx.live.update(|live| query.clone_into(&mut live.diff_query));
    }
```

(The shell's own unfiltered `fetchDiff` sends no query, so only difit's requests set it.)

In `src/web/shell_routes.rs`, serve `Route::Groups` with `groups::read_roster(&ctx.review.guide_json())`, `Route::DiffSummary` with `ctx.review.summary_md()`, and `Route::TestPlan` with `ctx.review.test_plan_md()`.

Replace the body of `src/web/groups.rs` above its tests with a strict v1 reader:

```rust
//! The guide roster from strict v1 `guide.json`: the per-group file sets the
//! `/api/diff` filter needs. Everything fails soft: a missing, invalid, or
//! newer guide yields no groups, so the shell still serves the full view.

use std::collections::HashSet;
use std::path::Path;

use crate::protocol::guide::{GuideDoc, GuideGroup};
use crate::protocol::store::{ReadOutcome, read_doc};

/// The guide's groups, or none.
#[derive(Debug, Clone, Default)]
pub struct Groups {
    /// Groups in guide order.
    pub groups: Vec<GuideGroup>,
}

impl Groups {
    /// Read the groups from a valid v1 `guide.json`, else none.
    #[must_use]
    pub fn load(path: &Path) -> Self {
        match read_doc::<GuideDoc>(path) {
            ReadOutcome::Valid { doc, .. } => Self { groups: doc.groups },
            _ => Self::default(),
        }
    }

    /// The paths in group `n` (empty when `n` is unknown).
    #[must_use]
    pub fn allowed(&self, n: u32) -> HashSet<String> {
        self.groups
            .iter()
            .filter(|group| group.n == n)
            .flat_map(|group| group.files.iter().map(|file| file.path.clone()))
            .collect()
    }

    /// Every guide path, for the "new files not in guide" complement.
    #[must_use]
    pub fn all_files(&self) -> HashSet<String> {
        self.groups
            .iter()
            .flat_map(|group| group.files.iter().map(|file| file.path.clone()))
            .collect()
    }
}

/// The groups array served at `/__wrap/groups.json` (`[]` without a valid guide).
#[must_use]
pub fn read_roster(path: &Path) -> Vec<u8> {
    serde_json::to_vec(&Groups::load(path).groups).unwrap_or_else(|_| b"[]".to_vec())
}
```

Update `tests/web_shell.rs` and `tests/web_shell_live.rs`: add `mod support;`, delete their local `free_port`, build every shell with `WebShell::start(support::shell_config(difit_port, shell_port, review, repo_root), support::channels(registry))` where `review` is `support::review_paths(<temp or /no/such/state>)`, and replace each `CommentChannels { .. }` literal with `support::channels(SharedRegistry::load(..))` or `support::channels(SharedRegistry::in_memory())`. In `web_shell_live.rs`, write the guide as v1 into the review directory instead of the bare array:

```rust
    let state = tempfile::tempdir().unwrap();
    let review = support::review_paths(state.path());
    std::fs::create_dir_all(&review.review_dir).unwrap();
    std::fs::write(
        review.guide_json(),
        r#"{"version": 1, "comparison": "develop", "generatedAt": "2026-12-07T00:00:00Z",
            "groups": [{"n": 1, "kind": "bug", "name": "g1", "orient": "", "files": [{"path": "a.ts", "tag": ""}]}]}"#,
    )
    .unwrap();
```

- [ ] **Step 8: Rewire startup on `ReviewStorage`**

In `src/tui/startup/mod.rs`, replace `ReviewPaths` (the local struct), `LaunchTarget`, `launch`, `resolve_launch_target`, `create_app`, `review_paths`, and `review_files_ready` with:

```rust
/// Everything a launch resolves before starting anything.
pub(crate) struct LaunchTarget {
    pub(crate) repo_root: PathBuf,
    agent_kind: AgentKind,
    llm_cmd: String,
    pub(crate) host: String,
    worktree: String,
    pub(crate) comparison: ComparisonKey,
    pub(crate) storage: ReviewStorage,
    pub(crate) port: u16,
    pub(crate) shell_port: u16,
    pub(crate) reviewer: String,
}

/// Launch the LLM pane, difit, the poller, and the browser shell.
pub fn launch(cli: &Cli) -> Result<App> {
    let target = resolve_launch_target(cli)?;
    let git_watcher = GitWatcher::start(target.repo_root.clone(), Duration::from_secs(1));
    let channels = comment_channels(&target);
    let surface = start_launch_surface(&target, &channels, git_watcher.signature_source())?;
    // `dif` never starts a review by itself. The LLM pane opens idle; when no
    // review is prepared, the modal below asks, and only an explicit answer
    // injects anything.
    let start_review = (!review_ready(&target.storage.paths)).then(|| {
        StartReviewModal::new(
            prepare_review_prompt(cli.comparison_key.as_deref()),
            comparison_label(&target.comparison),
        )
    });
    let app = create_app(target, surface, channels, git_watcher, start_review);
    app.log_launch_notices();
    app.write_runtime_meta();
    if !app.guide_ready {
        app.difit.write_to_screen(&preparing_notice(&app.comparison_label));
    }
    Ok(app)
}

/// Resolve the repository, LLM, comparison, review storage, and ports.
fn resolve_launch_target(cli: &Cli) -> Result<LaunchTarget> {
    let repo_root = git::repo_root()?;
    let config = DifConfig::load(&repo_root);
    let (agent_kind, llm_cmd) = selected_agent(cli, config);
    let comparison = git::resolve_comparison_key(cli.comparison_key.as_deref(), &Git(&repo_root));
    let paths = git_inputs::resolve_review_paths_from_git(&repo_root, &comparison.key(), &StateEnv::from_process())?;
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

/// The comment channels: the private GitHub record (in memory when storage
/// is disabled), dispatch control, and the bridge's shared state.
fn comment_channels(target: &LaunchTarget) -> web::CommentChannels {
    let github = target
        .storage
        .when_ready(&target.storage.viewer.github)
        .map_or_else(SharedRegistry::in_memory, SharedRegistry::load);
    web::CommentChannels {
        dispatch: Arc::new(DispatchControl::new()),
        github,
        live: BridgeLive::default(),
    }
}

/// Whether a review is prepared: a valid v1 `guide.json` and `guide.md`.
pub(crate) fn review_ready(paths: &ReviewPaths) -> bool {
    matches!(read_doc::<GuideDoc>(&paths.guide_json()), ReadOutcome::Valid { .. })
        && paths.guide_md().is_file()
}
```

and rewrite `create_app` to fill the new `App` fields (Step 9): `storage: target.storage`, `session_id_path: target.storage.when_ready(target.storage.viewer.llm_session(target.agent_kind))`, `guide: Guide::new(paths.guide_md())`, `test_plan: Guide::new(paths.test_plan_md())`, `held_comments: HeldComments::load(storage.when_ready(&storage.viewer.held))`, `git_watcher` passed in, `guide_ready: start_review.is_none()`, and the existing fields that remain. Keep `create_app` under 45 lines by building `HeldComments`, the LLM pane, and the guides in a small helper if needed.

Update imports (`ReviewPaths` from `crate::protocol::addressing`, `git_inputs::{self, StateEnv}`, `ReviewStorage`, `BridgeLive`, `GuideDoc`, `read_doc`, `ReadOutcome`, `reviewer_name` from `crate::difit::imports`, `ports`), remove `use crate::paths;`, `use crate::slug;`, `use super::control::ReviewControl;`, and the `fs::create_dir_all(paths::difit_dir(..))` call. Update the module doc's resume sentence to name the private `claude-session` file.

Replace `src/tui/startup/surface.rs` below its imports with:

```rust
/// Start difit, the poller, and the browser shell, and open the review.
pub(super) fn start_launch_surface(
    target: &LaunchTarget,
    channels: &web::CommentChannels,
    signature: SignatureSource,
) -> Result<LaunchSurface> {
    let difit = server::spawn(&target.repo_root, &target.comparison, target.port, &target.host, false, INITIAL_ROWS, INITIAL_COLS)?;
    let web_shell = web::WebShell::start(shell_config(target), channels.clone()).ok();
    let open_url = web_shell
        .as_ref()
        .map_or_else(|| format!("http://localhost:{}/", target.port), web::WebShell::url);
    open_target::open_url(&open_url);
    Ok(LaunchSurface { difit, poller: start_poller(target, channels, signature), web_shell, open_url })
}

fn shell_config(target: &LaunchTarget) -> web::ShellConfig {
    web::ShellConfig {
        difit_port: target.port,
        shell_port: target.shell_port,
        review: target.storage.paths.clone(),
        branch: target.storage.paths.branch.clone(),
        worktree: target.worktree.clone(),
        repo_root: target.repo_root.clone(),
        storage_ready: target.storage.is_ready(),
    }
}

/// The poller: the GitHub pass, the private PR content, and the bridge.
fn start_poller(target: &LaunchTarget, channels: &web::CommentChannels, signature: SignatureSource) -> Poller {
    let ports = SyncPorts {
        api: Box::new(GhCli::new(target.repo_root.clone())),
        checkout: Box::new(GitCheckout::new(target.repo_root.clone())),
        editor: Box::new(DifitHttp { port: target.port }),
    };
    let github = GithubSync::new(channels.github.clone(), target.comparison.clone(), ports);
    let bridge = BridgeSync::new(
        bridge_config(target, channels, signature),
        Box::new(crate::bridge::difit_api::DifitHttp { port: target.port }),
    );
    let parts = PollerParts { github: Some(Box::new(github)), registry: channels.github.clone(), bridge };
    Poller::start(target.port, Duration::from_secs(1), parts)
}

fn bridge_config(target: &LaunchTarget, channels: &web::CommentChannels, signature: SignatureSource) -> BridgeConfig {
    let repo_root = target.repo_root.clone();
    let records_commit = matches!(target.comparison, ComparisonKey::Branch(_));
    BridgeConfig {
        threads_path: target.storage.when_ready(&target.storage.paths.threads_json()),
        guide_path: target.storage.paths.guide_json(),
        reviewer: target.reviewer.clone(),
        lock: LockOptions::default(),
        commit: Box::new(move || if records_commit { git_inputs::head_commit(&repo_root) } else { None }),
        signature,
        live: channels.live.clone(),
    }
}
```

In `src/tui/startup/llm_command.rs`, change every `session_id_path: &Path` parameter (`spawn_llm`, `launch_llm_command`, `fresh_llm_command`, `fresh_llm_command_with_prompt`, `resume_candidate`) to `session_id_path: Option<&Path>`. Persist with `viewer_state::llm_session::write_session_id` when a path is present and the agent supports chosen ids, and read with `viewer_state::llm_session::read_session_id` (no path means nothing to resume). Update its tests to pass `Some(&session_id_path)` and add:

```rust
    #[test]
    fn without_a_private_path_nothing_is_persisted_or_resumed() {
        let dir = tempfile::tempdir().unwrap();
        let command = fresh_llm_command(dir.path(), None, AgentKind::Claude, "claude");
        assert!(command.contains("--session-id"));
        assert_eq!(resume_candidate(dir.path(), None, AgentKind::Claude), None);
    }
```

- [ ] **Step 9: Update the app state, review surface, and exit path**

In `src/tui/app/mod.rs`, remove the fields `transcript_path`, `review_control`, `session_meta`, `control_port`, `guide_json_path`, `diff_summary_path`, `test_plan_path`, and `branch` (with their docs and imports), change `session_id_path` to `Option<PathBuf>` ("where the LLM session id is persisted; `None` when storage is disabled"), and add:

```rust
    /// This review's canonical and private paths, and whether they are usable.
    pub storage: crate::viewer_state::storage::ReviewStorage,
```

Update the `guide_ready` doc to "Whether a valid v1 `guide.json` and `guide.md` exist." and the `poller` doc to "The background comments poller."

In `src/tui/app/review_surface.rs`, delete `apply_pending_comparison_update`, `has_comments`, `retarget_pending_review`, `relaunch_review_surface`, and `reopen_web_shell`; remove the `apply_pending_comparison_update` call from `poll_web_shell_requests`; in `restart_difit`, drop the transcript read and call `server::build_command(&self.repo_root, &self.comparison, self.port, &self.difit_host, false)`; and pass `self.session_id_path.as_deref()` to `fresh_llm_command`. Update the module doc (no comparison retarget). In `src/tui/start_review/control.rs`, pass `self.session_id_path.as_deref()`.

In `src/tui/app/llm.rs`, replace `note_guide_ready`, `write_session_meta`, and `session_meta_for` with:

```rust
    fn note_guide_ready(&mut self) {
        if self.guide_ready || !review_ready(&self.storage.paths) {
            return;
        }
        self.guide_ready = true;
        self.difit.write_to_screen(
            "\r\n\x1b[36m[dif] Diff guide ready. The browser sidebar is filling in.\x1b[0m\r\n",
        );
    }

    /// Record this launch in the private `session.json` (skipped when storage is disabled).
    pub(crate) fn write_runtime_meta(&self) {
        let Some(path) = self.storage.when_ready(&self.storage.viewer.session) else {
            return;
        };
        let meta = RuntimeMeta {
            pid: std::process::id(),
            difit_port: self.port,
            shell_port: self.shell_port,
            shell_url: self.open_url.clone().unwrap_or_else(|| format!("http://localhost:{}/", self.port)),
            comparison: self.storage.paths.comparison.clone(),
            started_at: timestamp::utc_now(),
        };
        if let Err(error) = runtime::write(&path, &meta) {
            self.difit.write_to_screen(&format!("\r\n\x1b[31m[dif] Could not write {}: {error}\x1b[0m\r\n", path.display()));
        }
    }

    /// Launch-time notices: disabled storage, a legacy `.difit` transcript,
    /// and an unreadable private GitHub record.
    pub(crate) fn log_launch_notices(&self) {
        if let StorageStatus::Disabled(reason) = &self.storage.status {
            self.difit.write_to_screen(&format!(
                "\r\n\x1b[31m[dif] Review state is disabled for this session ({reason}). Comments, viewed files, and private files are not saved, and comments are not sent to the LLM.\x1b[0m\r\n"
            ));
        }
        let legacy = legacy_notice(&self.repo_root, &self.storage.paths.branch, &self.comparison);
        let registry = self.comment_channels.github.take_load_notice();
        for line in legacy.into_iter().chain(registry) {
            self.difit.write_to_screen(&format!("\r\n\x1b[33m{line}\x1b[0m\r\n"));
        }
    }
```

and at the top of `update_difit_log`, drain the bridge's lines:

```rust
        for line in self.comment_channels.live.take_logs() {
            self.difit.write_to_screen(&format!("\r\n\x1b[36m{line}\x1b[0m\r\n"));
        }
```

Fix the imports (`RuntimeMeta`, `runtime`, `StorageStatus`, `legacy_notice`, `timestamp`, `review_ready`), and remove `session_meta`, `review_files_ready`, and `review_control` uses.

In `src/tui/mod.rs`, replace `session_meta::remove(&app.session_meta);` with:

```rust
    if let Some(path) = app.storage.when_ready(&app.storage.viewer.session) {
        crate::viewer_state::runtime::remove(&path);
    }
```

- [ ] **Step 10: Update the docs for the cutover**

- `apps/difit-wrapper/AGENTS.md`: rewrite "What this project is" paragraph 3 and the whole "Review workflow boundary" section: `dif` reads and writes the review protocol files under `$XDG_STATE_HOME/ava-review/<repo-key>/<branch-key>/<scope-key>/` (`threads.json`, `viewed.json`, `guide.json`, `guide.md`, `summary.md`, `test-plan.md`, the walkthrough); viewer-private state lives in `.difit-wrapper/` inside the review directory; `threads.json` is a two-way channel through the bridge's three-way reconcile (base, difit, canonical) over `POST /api/comments`, never overwriting an external write; the diff never waits (difit starts without seeded comments; the poller seeds over HTTP); a launch never starts a review; legacy `.difit/` review files are never read or written (only `dif.config.json` stays there). Replace the house rule "Never modify a `reviewer`-authored comment" with: "Never alter a human message except to record the reviewer's own browser edit or delete." Update the testing bullet list (fixtures, lock, bridge, live tests replace transcript round trips).
- `docs/architecture.md`: the module map gains `protocol/`, `viewer_state/`, `bridge/`, `ports.rs`, and loses `paths.rs`, `slug.rs`, `difit/transcript.rs`, `difit/importer.rs`, `tui/control.rs`, `tui/session_meta.rs`; replace the data-flow diagram with the spec's (poller: seed or GitHub pass, content refresh, bridge tick; skills write under `threads.lock`).
- `docs/data-model.md`: replace transcript, session file, and slug/port sections with: the review directory and its files, the private layout and `github.json` shape (version, comments, queuedViewed, queuedSubmit, content.threads, content.localReplies), the projection and adoption tables from the spec, addressing rules, and FNV-1a ports over `<repo-key>/<branch-key>/<scope-key>` with the `-shell` suffix.
- `docs/integrations.md`: endpoints used are `GET /api/comments-json`, `POST /api/comments` with `{threads, baseVersion}`, and `GET /api/diff` (for file and diff anchors); `--comment` and `POST /api/comment-imports` are no longer used; seeding on the first fetch and reseeding a new session (version 0 and empty, or a lower version) with the GitHub pass skipped on that tick; the reconcile rows, tombstones, the conflict rule, and the stale-version behavior; the comparison control endpoint and session file are removed.

No doc in the app names the protocol package path or `agent-skills`.

- [ ] **Step 11: Run every test, including the live ones**

Run: `cd apps/difit-wrapper && cargo test && cargo test --test web_shell_live -- --ignored`

Expected: all pass. `difit_bridge_live` runs its 6 tests against the local difit (each spawns difit, a few seconds each); `launch_files` reports `2 passed`. If a live test fails, debug it with `superpowers:systematic-debugging` before changing the bridge; never weaken an assertion to pass.

- [ ] **Step 12: Lint and confirm no legacy writer remains**

Run:

```bash
cd apps/difit-wrapper
cargo fmt --check && cargo clippy --all-targets -- -D warnings
git grep -n "comment-imports\|\.session-\|transcript\|control_port\|comparison_update_url" -- src tests
```

Expected: lint exits 0. The `git grep` prints nothing.

- [ ] **Step 13: Commit**

```bash
git add -A apps/difit-wrapper
git commit -m "feat(difit-wrapper)!: move review state to the protocol store and the live bridge" -m "Comments, viewed state inputs, and runtime metadata move from repo-local .difit files to the review protocol directory and its private .difit-wrapper directory. The transcript, its importer, the session file, and the comparison control endpoint are removed." -m "BREAKING CHANGE: dif no longer reads or writes .difit review files."
```

---
### Task 15: Dispatch from canonical state

help-me-pick: implement L2 (hours=1.5 cause=known material=familiar stakes=published verified=yes)

**Files:**
- Modify: `apps/difit-wrapper/src/inject/dispatch.rs`, `apps/difit-wrapper/src/inject/dispatcher.rs`, `apps/difit-wrapper/src/inject/prompt.rs` (signature only), `apps/difit-wrapper/src/tui/app/llm.rs`
- Test: unit tests in `dispatch.rs` and `dispatcher.rs` (rewritten over `ThreadsDoc`)

A candidate is an open local thread whose last message has `authorRole: "human"`, keyed by that message id. The launch baseline, held restore, Bulk and Eager, Send all, and Send one now keep today's behavior. While `threads.json` is read-only or storage is disabled, the bridge publishes no canonical document, so dispatch pauses.

- [ ] **Step 1: Write the failing tests**

Replace the test module in `apps/difit-wrapper/src/inject/dispatch.rs` with tests over canonical threads (keep the existing reply-watcher helpers' tests for `line_label`/`location_label` on difit positions):

```rust
#[cfg(test)]
mod canonical_tests {
    use std::collections::HashSet;

    use super::*;
    use crate::protocol::threads::{Anchor, AnchorKind, AuthorRole, Category, Message, Side, Thread, ThreadState, ThreadsDoc};

    fn message(id: &str, role: AuthorRole) -> Message {
        Message { id: id.into(), author: "x".into(), author_role: role, body: format!("body {id}"),
                  created_at: "2026-12-07T00:00:00Z".into(), updated_at: "2026-12-07T00:00:00Z".into() }
    }

    fn thread(id: &str, kind: AnchorKind, bounds: (Option<u64>, Option<u64>), messages: Vec<Message>) -> Thread {
        let file = (kind != AnchorKind::Diff).then(|| "src/a.rs".to_owned());
        Thread {
            id: id.into(),
            anchor: Anchor { kind, file: Some(file), side: Side::Right, start: Some(bounds.0), end: Some(bounds.1), commit: None, snapshot: None },
            state: ThreadState::Open, outdated: false, category: Category::Comment, severity: None, messages,
        }
    }

    #[test]
    fn an_open_thread_ending_in_a_human_message_is_a_candidate() {
        let doc = ThreadsDoc { version: 1, threads: vec![
            thread("t1", AnchorKind::Line, (Some(42), Some(42)), vec![message("m1", AuthorRole::Human)]),
            thread("t2", AnchorKind::Range, (Some(7), Some(9)), vec![message("m2", AuthorRole::Human), message("m3", AuthorRole::Agent)]),
            thread("t3", AnchorKind::File, (None, None), vec![message("m4", AuthorRole::Agent), message("m5", AuthorRole::Human)]),
        ]};
        let pending = pending_dispatches(&doc, &HashSet::<String>::new());
        let keys: Vec<_> = pending.iter().map(|c| (c.thread_id.as_str(), c.message_id.as_str(), c.line_label.as_str())).collect();
        assert_eq!(keys, [("t1", "m1", "L42"), ("t3", "m5", "file")]);
    }

    #[test]
    fn resolved_threads_and_dispatched_ids_are_skipped() {
        let mut resolved = thread("t1", AnchorKind::Diff, (None, None), vec![message("m1", AuthorRole::Human)]);
        resolved.state = ThreadState::Resolved;
        let open = thread("t2", AnchorKind::Diff, (None, None), vec![message("m2", AuthorRole::Human)]);
        let doc = ThreadsDoc { version: 1, threads: vec![resolved, open] };
        assert!(pending_dispatches(&doc, &HashSet::from(["m2".to_owned()])).is_empty());
        assert_eq!(human_message_ids(&doc), HashSet::from(["m1".to_owned(), "m2".to_owned()]));
    }

    #[test]
    fn anchors_label_their_location() {
        let range = thread("t", AnchorKind::Range, (Some(10), Some(12)), vec![]);
        assert_eq!(anchor_label(&range.anchor), "L10-12");
        assert_eq!(location_label(Some("src/a.rs"), "file"), "src/a.rs (file)");
        assert_eq!(location_label(None, "diff"), "the diff");
    }
}
```

Replace the tests in `apps/difit-wrapper/src/inject/dispatcher.rs` so every case builds a `ThreadsDoc` and calls `next_dispatch(&doc, delivery)`. Port each existing case (`first_snapshot_seeds_baseline_and_dispatches_nothing`, `comment_added_after_baseline_is_dispatched_once`, `bulk_holds_comments_and_reports_the_queue`, `send_all_flushes_held_comments_as_one_prompt`, `a_send_now_comment_skips_the_bulk_queue_alone`, `a_send_now_id_waits_for_its_comment_to_reach_difit`, `eager_sends_one_prompt_per_comment`, `comments_held_when_dif_last_quit_are_held_again`, `comments_present_at_launch_are_not_dispatched`) to the same assertions over canonical fixtures, delete `github_comments_are_never_queued_or_sent` (PR comments cannot be in `threads.json`), and add:

```rust
    #[test]
    fn a_human_reply_after_an_agent_answer_is_dispatched_again() {
        let mut d = Dispatcher::new();
        let mut doc = doc_with(vec![thread("t1", vec![human("m1"), agent("m2")])]);
        assert!(d.next_dispatch(&doc, Delivery::Eager).prompts.is_empty());
        doc.threads[0].messages.push(human("m3"));
        let prompts = d.next_dispatch(&doc, Delivery::Eager).prompts;
        assert_eq!(prompts.len(), 1);
        assert!(prompts[0].contains("body m3"));
    }
```

(with small `doc_with`, `thread`, `human`, and `agent` fixture helpers at the top of the test module, matching the dispatch tests' shapes).

- [ ] **Step 2: Run them and watch them fail**

Run: `cd apps/difit-wrapper && cargo test inject::`

Expected: FAIL to compile with `no field `thread_id` on type `PendingComment``, `cannot find function `human_message_ids``, `anchor_label`, and a mismatched-types error for `next_dispatch(&doc, ..)`.

- [ ] **Step 3: Implement canonical candidates**

In `apps/difit-wrapper/src/inject/dispatch.rs`, update the module doc to the canonical rule, add `thread_id` to `PendingComment`, delete `REVIEWER`, `is_reviewer`, `pending_dispatches` (snapshot form), `reviewer_message_ids`, and `answered_after`, and keep `AGENT`, `claude_message_ids`, `message_ids`, `line_label` (difit positions), and `location_label` for the reply watcher. Add:

```rust
/// A reviewer comment ready to be typed into the LLM pane.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PendingComment {
    /// The canonical thread id.
    pub thread_id: String,
    /// The last (human) message id, the dedup key.
    pub message_id: String,
    /// The anchored file, if any.
    pub file_path: Option<String>,
    /// `L<start>`, `L<start>-<end>`, `file`, or `diff`.
    pub line_label: String,
    /// The message body.
    pub body: String,
}

/// Open threads whose last message is human, minus `dispatched`.
#[must_use]
pub fn pending_dispatches<S: BuildHasher>(doc: &ThreadsDoc, dispatched: &HashSet<String, S>) -> Vec<PendingComment> {
    doc.threads
        .iter()
        .filter(|thread| thread.is_open())
        .filter_map(|thread| {
            let last = thread.messages.last().filter(|last| last.author_role == AuthorRole::Human)?;
            (!dispatched.contains(&last.id)).then(|| PendingComment {
                thread_id: thread.id.clone(),
                message_id: last.id.clone(),
                file_path: thread.anchor.file.clone().flatten(),
                line_label: anchor_label(&thread.anchor),
                body: last.body.clone(),
            })
        })
        .collect()
}

/// Every human message id, the launch baseline.
#[must_use]
pub fn human_message_ids(doc: &ThreadsDoc) -> HashSet<String> {
    doc.threads
        .iter()
        .flat_map(|thread| thread.messages.iter())
        .filter(|message| message.author_role == AuthorRole::Human)
        .map(|message| message.id.clone())
        .collect()
}

/// The canonical anchor's location label.
#[must_use]
pub fn anchor_label(anchor: &Anchor) -> String {
    let start = anchor.start.flatten().unwrap_or_default();
    match anchor.kind {
        AnchorKind::Line => format!("L{start}"),
        AnchorKind::Range => format!("L{start}-{}", anchor.end.flatten().unwrap_or_default()),
        AnchorKind::File => "file".to_owned(),
        AnchorKind::Diff => "diff".to_owned(),
    }
}
```

and replace `location_label` with:

```rust
/// A location like `src/a.rs:L42`, `src/a.rs (file)`, or `the diff`.
#[must_use]
pub fn location_label(file_path: Option<&str>, line_label: &str) -> String {
    match (file_path, line_label) {
        (None, _) | (_, "diff") => "the diff".to_owned(),
        (Some(path), "" | "file") => format!("{path} (file)"),
        (Some(path), label) => format!("{path}:{label}"),
    }
}
```

Update the reply watcher's expectations only if one asserted a file-only location (`src/a.rs` becomes `src/a.rs (file)`).

- [ ] **Step 4: Dispatch over the canonical document**

In `apps/difit-wrapper/src/inject/dispatcher.rs`, change `next_dispatch` to:

```rust
    /// Dispatch `doc`'s open reviewer comments per `delivery`. The first call
    /// establishes the baseline: only comments restored as held can come out of it.
    pub fn next_dispatch(&mut self, doc: &ThreadsDoc, delivery: Delivery) -> DispatchOutcome {
        if !self.baseline_seeded {
            self.dispatched = human_message_ids(doc)
                .into_iter()
                .filter(|id| !self.restored.contains(id))
                .collect();
            self.baseline_seeded = true;
        }
        let open = pending_dispatches(doc, &self.dispatched);
        let (open, held) = self.split_held(open, delivery);
        for comment in &open {
            self.send_now.remove(&comment.message_id);
            self.dispatched.insert(comment.message_id.clone());
        }
        let prompts = match delivery {
            Delivery::SendAll if !open.is_empty() => vec![build_batch_prompt(&open)],
            _ => open.iter().map(build_prompt).collect(),
        };
        DispatchOutcome { prompts, held }
    }

    fn split_held(&self, open: Vec<PendingComment>, delivery: Delivery) -> (Vec<PendingComment>, Vec<String>) {
        if delivery != Delivery::Hold {
            return (open, Vec::new());
        }
        let (now, held): (Vec<_>, Vec<_>) = open
            .into_iter()
            .partition(|comment| self.send_now.contains(&comment.message_id));
        (now, held.into_iter().map(|comment| comment.message_id).collect())
    }
```

Update the module doc (canonical source; PR comments never enter `threads.json`), the imports, and `prompt.rs`'s test fixtures (add `thread_id`).

In `apps/difit-wrapper/src/tui/app/llm.rs`, change `inject_pending` to read the canonical document the bridge publishes:

```rust
        let Some(doc) = self.comment_channels.live.read(|live| live.canonical.clone()) else {
            return;
        };
        let delivery = self.comment_channels.dispatch.take_delivery();
        self.dispatcher.send_now(self.comment_channels.dispatch.take_send_now());
        let outcome = self.dispatcher.next_dispatch(&doc, delivery);
```

(the `excluded` set and the snapshot read go away; the rest of the function is unchanged). Update its doc: "PR comments never reach `threads.json`, and dispatch pauses while `threads.json` is read-only or storage is disabled."

- [ ] **Step 5: Run, lint, commit**

Run: `cd apps/difit-wrapper && cargo test inject:: && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test`

Expected: all pass.

```bash
git add apps/difit-wrapper/src
git commit -m "feat(difit-wrapper): dispatch reviewer comments from threads.json"
```

---

### Task 16: M3 prompts, the Prepare / Critique / Not now modal, critique palette action, and Ctrl+G

help-me-pick: implement L2 (hours=2 cause=known material=familiar stakes=published verified=yes)

**Files:**
- Modify: `apps/difit-wrapper/src/inject/prompt.rs`, `src/inject/dispatcher.rs`, `src/session.rs`, `src/tui/startup/mod.rs`, `src/tui/startup/llm_command.rs`, `src/tui/app/mod.rs`, `src/tui/app/review_surface.rs`, `src/tui/start_review/{modal,keys,control,draw}.rs`, `src/tui/palette.rs`, `src/tui/shortcuts.rs`, `src/web/frontend/shell/tips.js`, `src/web/frontend/shell/chrome.js`
- Docs: `docs/keybindings.md`, `docs/features.md`, `docs/integrations.md` (prompts section)
- Test: unit tests in `prompt.rs`, `modal.rs`, `keys.rs`, `draw.rs`, `palette.rs`, `startup/mod.rs`, `llm_command.rs`

- [ ] **Step 1: Write the failing prompt tests**

Replace the tests in `apps/difit-wrapper/src/inject/prompt.rs` with:

```rust
#[cfg(test)]
mod tests {
    use super::*;

    fn comment(thread: &str, body: &str) -> PendingComment {
        PendingComment {
            thread_id: thread.to_owned(),
            message_id: format!("{thread}-m"),
            file_path: Some("src/a.rs".to_owned()),
            line_label: "L42".to_owned(),
            body: body.to_owned(),
        }
    }

    fn claude() -> PromptTarget {
        PromptTarget { agent: AgentKind::Claude, comparison: "develop".to_owned() }
    }

    fn codex() -> PromptTarget {
        PromptTarget { agent: AgentKind::Codex, comparison: ".".to_owned() }
    }

    #[test]
    fn actions_use_each_agents_native_skill_syntax() {
        assert_eq!(claude().prepare(), "/review-prep develop");
        assert_eq!(claude().critique(), "/review-critique develop");
        assert_eq!(claude().regenerate_guide(), "/review-prep guide develop");
        assert_eq!(codex().prepare(), "$review-prep .");
        assert_eq!(codex().critique(), "$review-critique .");
        assert_eq!(codex().regenerate_guide(), "$review-prep guide .");
    }

    #[test]
    fn one_comment_names_its_thread_and_quotes_its_body() {
        assert_eq!(
            claude().respond(&[comment("thr-1", "drop this fallback")]),
            "/review-respond Comparison: develop. Handle only thread thr-1.\nNew review comment on src/a.rs:L42:\n\"drop this fallback\""
        );
        assert!(codex().respond(&[comment("thr-1", "x")]).starts_with("$review-respond Comparison: .. Handle only thread thr-1."));
    }

    #[test]
    fn send_all_lists_every_thread_once() {
        let prompt = claude().respond(&[comment("thr-1", "a"), comment("thr-2", "b")]);
        assert!(prompt.starts_with("/review-respond Comparison: develop. Handle only threads thr-1, thr-2.\n2 new review comments:"), "{prompt}");
        assert!(prompt.contains("1. On src/a.rs:L42 (thread thr-1):\n\"a\""), "{prompt}");
        assert!(prompt.contains("2. On src/a.rs:L42 (thread thr-2):\n\"b\""), "{prompt}");
        assert_eq!(prompt.matches("/review-respond").count(), 1);
    }

    #[test]
    fn orientation_names_the_skills_without_invoking_them() {
        let text = orientation_prompt("develop");
        for skill in ["review-prep", "review-critique", "review-respond", "develop"] {
            assert!(text.contains(skill), "{text}");
        }
        assert!(!text.contains("/review-") && !text.contains("$review-"), "{text}");
    }

    #[test]
    fn no_prompt_names_legacy_coordination() {
        let prompts = [
            claude().prepare(),
            claude().critique(),
            claude().regenerate_guide(),
            claude().respond(&[comment("thr-1", "a")]),
            codex().respond(&[comment("thr-1", "a"), comment("thr-2", "b")]),
            orientation_prompt("develop"),
        ];
        for prompt in prompts {
            for banned in ["/diff-review", "session", "POST", "port", "http"] {
                assert!(!prompt.contains(banned), "{banned:?} in {prompt:?}");
            }
        }
    }
}
```

- [ ] **Step 2: Write the failing modal, palette, and startup tests**

Replace the tests in `src/tui/start_review/modal.rs`:

```rust
#[cfg(test)]
mod tests {
    use super::*;
    use crate::inject::prompt::PromptTarget;
    use crate::session::AgentKind;

    fn modal() -> StartReviewModal {
        let target = PromptTarget { agent: AgentKind::Claude, comparison: "develop".to_owned() };
        StartReviewModal::new(&target, "@ develop".to_owned())
    }

    #[test]
    fn it_opens_on_prepare_and_confirming_prepares() {
        assert_eq!(modal().choice(), Choice::Prepare);
        assert_eq!(modal().confirm(), Outcome::Inject("/review-prep develop".to_owned()));
    }

    #[test]
    fn critique_injects_the_critique_and_not_now_injects_nothing() {
        let mut start_review_modal = modal();
        start_review_modal.select_next();
        assert_eq!(start_review_modal.confirm(), Outcome::Inject("/review-critique develop".to_owned()));
        start_review_modal.select_next();
        assert_eq!(start_review_modal.choice(), Choice::NotNow);
        assert_eq!(start_review_modal.confirm(), Outcome::Dismiss);
        start_review_modal.select_next();
        assert_eq!(start_review_modal.choice(), Choice::Prepare, "the selection wraps");
        start_review_modal.select_previous();
        assert_eq!(start_review_modal.choice(), Choice::NotNow);
    }

    #[test]
    fn direct_answers_ignore_the_selection() {
        let start_review_modal = modal();
        assert_eq!(start_review_modal.answer(Choice::Critique), Outcome::Inject("/review-critique develop".to_owned()));
        assert_eq!(start_review_modal.answer(Choice::NotNow), Outcome::Dismiss);
    }
}
```

Replace the tests in `src/tui/start_review/keys.rs` so they assert: `p`/`P` -> `StartReviewKey::Prepare`, `c`/`C` -> `Critique`, `n`/`N`/`Esc`/`Ctrl+C` -> `Dismiss`, `Enter` -> `Confirm`, `Left`/`h`/`BackTab` -> `Previous`, `Right`/`l`/`Tab` -> `Next`, and `y`, `q`, `Ctrl+R`, `Backspace` -> `Ignore`.

Replace the draw tests in `src/tui/start_review/draw.rs`: `exactly_the_selected_button_is_emphasised` iterates `[(Choice::Prepare, "Prepare"), (Choice::Critique, "Critique"), (Choice::NotNow, "Not now")]` and checks the selected label is bold and the other two are not; `every_row_shares_the_same_left_indent` builds the modal with a `PromptTarget`.

In `src/tui/palette.rs` tests, add `assert_eq!(shortcut_for(PaletteAction::CritiqueDiff), None);` and update the numbered-rows expectation to include `("6. Critique the diff".to_owned(), None)`.

In `src/tui/startup/mod.rs` tests, replace `preparing_notice_does_not_claim_a_review_is_running` with:

```rust
    #[test]
    fn the_preparing_notice_points_at_review_prep() {
        let notice = preparing_notice("@ develop");
        assert!(notice.contains("@ develop") && notice.contains("the diff is live"));
        assert!(notice.contains("review-prep"), "{notice}");
        assert!(!notice.contains("/diff-review"), "{notice}");
    }
```

In `src/tui/startup/llm_command.rs` tests, change `fresh_llm_command_persists_claude_id_and_seeds_the_prompt` to pass `"develop"` and assert the command contains `review-respond` and `develop` (the orientation text).

- [ ] **Step 3: Run them and watch them fail**

Run: `cd apps/difit-wrapper && cargo test inject::prompt tui::`

Expected: FAIL to compile with `cannot find type `PromptTarget``, `cannot find function `orientation_prompt``, `no variant `Prepare``, and `no variant `CritiqueDiff``.

- [ ] **Step 4: Implement the prompts**

Replace `apps/difit-wrapper/src/inject/prompt.rs` above its tests with:

```rust
//! The prompts `dif` types into the LLM pane. Every action names an M3 skill
//! with the agent's native syntax (Claude slash commands, Codex `$skill`
//! mentions) and the explicit canonical comparison, so the skill resolves
//! the same review directory as `dif`, even for a bare `dif` launch.

use super::dispatch::{PendingComment, location_label};
use crate::session::AgentKind;

/// The agent and comparison every prompt targets.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PromptTarget {
    /// The LLM frontend.
    pub agent: AgentKind,
    /// The canonical comparison (`.`, `working`, `staged`, or a base ref).
    pub comparison: String,
}

impl PromptTarget {
    fn skill(&self, name: &str) -> String {
        match self.agent {
            AgentKind::Claude => format!("/{name}"),
            AgentKind::Codex => format!("${name}"),
        }
    }

    /// Prepare the review (`review-prep`).
    #[must_use]
    pub fn prepare(&self) -> String {
        format!("{} {}", self.skill("review-prep"), self.comparison)
    }

    /// Critique the diff (`review-critique`).
    #[must_use]
    pub fn critique(&self) -> String {
        format!("{} {}", self.skill("review-critique"), self.comparison)
    }

    /// Regenerate the guide (`review-prep` guide mode).
    #[must_use]
    pub fn regenerate_guide(&self) -> String {
        format!("{} guide {}", self.skill("review-prep"), self.comparison)
    }

    /// Answer `comments` (`review-respond`) with explicit thread ids.
    #[must_use]
    pub fn respond(&self, comments: &[PendingComment]) -> String {
        let invocation = self.skill("review-respond");
        if let [only] = comments {
            return format!(
                "{invocation} Comparison: {}. Handle only thread {}.\nNew review comment on {}:\n\"{}\"",
                self.comparison,
                only.thread_id,
                location(only),
                only.body
            );
        }
        let ids: Vec<&str> = comments.iter().map(|comment| comment.thread_id.as_str()).collect();
        let items: Vec<String> = comments
            .iter()
            .enumerate()
            .map(|(index, comment)| {
                format!("{}. On {} (thread {}):\n\"{}\"", index + 1, location(comment), comment.thread_id, comment.body)
            })
            .collect();
        format!(
            "{invocation} Comparison: {}. Handle only threads {}.\n{} new review comments:\n\n{}",
            self.comparison,
            ids.join(", "),
            comments.len(),
            items.join("\n\n")
        )
    }
}

fn location(comment: &PendingComment) -> String {
    location_label(comment.file_path.as_deref(), &comment.line_label)
}

/// The orientation a fresh `Ctrl+N` session starts with: it names the skills
/// and the comparison without invoking anything.
#[must_use]
pub fn orientation_prompt(comparison: &str) -> String {
    format!(
        "This conversation is about the code review of the current diff (comparison {comparison}). \
         Use the review-prep skill to prepare the review, the review-critique skill to critique it, \
         and the review-respond skill to answer review threads, always for comparison {comparison}. \
         I'll leave comments in the browser as we go."
    )
}
```

In `src/inject/dispatcher.rs`, store a `target: PromptTarget` (`Dispatcher::new(target)`, `Dispatcher::restoring(held, target)`), build `self.target.respond(std::slice::from_ref(comment))` per comment and `self.target.respond(&open)` for Send all, and delete `build_prompt`/`build_batch_prompt` uses. Update the dispatcher tests' constructors.

In `src/session.rs`, delete `INITIAL_REVIEW_PROMPT`, `initial_prompt`, and their three tests. In `src/tui/startup/llm_command.rs`, give `fresh_llm_command` a `comparison: &str` parameter that passes `Some(&orientation_prompt(comparison))`, and delete `prepare_review_prompt`. Update the `Ctrl+N` caller in `review_surface.rs` to pass `&self.prompts.comparison`.

- [ ] **Step 5: Implement the modal, palette action, and Ctrl+G**

Replace the state in `src/tui/start_review/modal.rs` above its tests:

```rust
//! State and wording for the launch-time "no prepared review" modal. `dif`
//! never generates a review on its own: only Prepare or Critique types
//! anything into the LLM pane; Not now closes the modal and leaves the diff as
//! it is.

use crate::inject::prompt::PromptTarget;

/// The modal's buttons, in display order.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Choice {
    /// Inject `review-prep`.
    Prepare,
    /// Inject `review-critique`.
    Critique,
    /// Do nothing.
    NotNow,
}

const ORDER: [Choice; 3] = [Choice::Prepare, Choice::Critique, Choice::NotNow];

/// What the caller should do once the modal resolves.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Outcome {
    /// Type this prompt into the LLM pane, then close.
    Inject(String),
    /// Close and do nothing.
    Dismiss,
}

/// The open modal.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StartReviewModal {
    prepare: String,
    critique: String,
    comparison_label: String,
    choice: Choice,
}

impl StartReviewModal {
    /// Open the modal for `target`, starting on Prepare.
    #[must_use]
    pub fn new(target: &PromptTarget, comparison_label: String) -> Self {
        Self {
            prepare: target.prepare(),
            critique: target.critique(),
            comparison_label,
            choice: Choice::Prepare,
        }
    }

    /// The selected button.
    #[must_use]
    pub const fn choice(&self) -> Choice {
        self.choice
    }

    /// The comparison label, e.g. `@ develop`.
    #[must_use]
    pub fn comparison_label(&self) -> &str {
        &self.comparison_label
    }

    /// Move to the next button, wrapping.
    pub fn select_next(&mut self) {
        self.choice = self.offset(1);
    }

    /// Move to the previous button, wrapping.
    pub fn select_previous(&mut self) {
        self.choice = self.offset(ORDER.len() - 1);
    }

    fn offset(&self, step: usize) -> Choice {
        let index = ORDER.iter().position(|choice| *choice == self.choice).unwrap_or(0);
        ORDER[(index + step) % ORDER.len()]
    }

    /// Resolve on the selection (`Enter`).
    #[must_use]
    pub fn confirm(&self) -> Outcome {
        self.answer(self.choice)
    }

    /// Resolve as `choice` whatever is selected (`p`, `c`, `n`).
    #[must_use]
    pub fn answer(&self, choice: Choice) -> Outcome {
        match choice {
            Choice::Prepare => Outcome::Inject(self.prepare.clone()),
            Choice::Critique => Outcome::Inject(self.critique.clone()),
            Choice::NotNow => Outcome::Dismiss,
        }
    }
}

/// The modal's title.
#[must_use]
pub const fn title() -> &'static str {
    "No diff review found"
}

/// The modal's body paragraphs.
#[must_use]
pub fn body_lines() -> Vec<String> {
    vec![
        "No prepared diff guide exists for this comparison.".to_owned(),
        String::new(),
        "Prepare writes the guide, summary, and test plan. Critique reviews the diff and leaves findings.".to_owned(),
    ]
}
```

In `keys.rs`, replace `StartReviewKey` with `Prepare`, `Critique`, `Dismiss`, `Confirm`, `Previous`, `Next`, `Ignore`, map keys as Step 2 lists, and dispatch them to `App::answer_start_review(Choice::Prepare | Choice::Critique)`, `dismiss_start_review`, `confirm_start_review`, `select_start_review_previous`, and `select_start_review_next`. In `control.rs`, replace the Yes/No methods with those (each a one-line call on the modal) and match `Outcome::Inject(prompt)` in `resolve_start_review`. In `draw.rs`, render three buttons (`Prepare`, `Critique`, `Not now`) and a hint row `p prepare · c critique · n not now · ←/→ move · enter choose`, and update its module doc.

In `src/tui/palette.rs`, add `PaletteAction::CritiqueDiff` (doc: "Ask the LLM to critique the diff with the review-critique skill.") and its `PaletteCommand { label: "Critique the diff", action: PaletteAction::CritiqueDiff }` as the last row, with a `shortcut_for` arm returning `None`. In `src/tui/app/mod.rs`, add a `pub prompts: PromptTarget` field ("The agent and canonical comparison every prompt targets."), delete `REGENERATE_GUIDE_PROMPT`, and dispatch `PaletteAction::CritiqueDiff => self.critique_diff()`. In `review_surface.rs`, make `regenerate_guide` send `self.prompts.regenerate_guide()` and add:

```rust
    /// Ask the LLM to critique the diff (`review-critique`).
    pub fn critique_diff(&mut self) {
        if let Some(llm) = self.llm.as_ref().filter(|pane| pane.is_alive()) {
            send_prompt_to_pty(llm, &self.prompts.critique(), self.agent_kind);
            self.last_inject_at = Some(Instant::now());
        }
    }
```

In `src/tui/startup/mod.rs`, build `let prompts = PromptTarget { agent: target.agent_kind, comparison: target.storage.paths.comparison.clone() };`, open the modal with `StartReviewModal::new(&prompts, comparison_label(..))`, construct `Dispatcher::restoring(held, prompts.clone())`, set `App::prompts`, and change `preparing_notice`'s second line to: `Nothing is generating a review: choose Prepare in the prompt, or run review-prep in the LLM pane yourself.`

In `src/tui/shortcuts.rs`, change the `^G` description to `Regenerate the diff guide (review-prep guide mode)`. In `src/web/frontend/shell/tips.js` line 30, replace `(runs /diff-review in the TUI)` with `(runs review-prep guide mode in the TUI)`, and in `shell/chrome.js` line 9 replace `/diff-review skill` with `review-prep skill`.

- [ ] **Step 6: Update the docs**

- `docs/keybindings.md`: the start-review modal table becomes `p` Prepare (`/review-prep <comparison>` or `$review-prep <comparison>`), `c` Critique, `n`/`Esc`/`Ctrl+C` Not now, `←`/`h`/`Shift+Tab` and `→`/`l`/`Tab` move, `Enter` chooses; `Ctrl+G` types `review-prep guide <comparison>`; the palette lists "Critique the diff" with no key.
- `docs/features.md`: the modal's three choices, the critique palette action, Codex `$skill` mentions, and the explicit comparison in every prompt.
- `docs/integrations.md`: the prompt table from the spec (Prepare, Critique, `Ctrl+G`, one comment, Send all, `Ctrl+N` orientation) for Claude and Codex.

- [ ] **Step 7: Run, lint, commit**

Run: `cd apps/difit-wrapper && cargo test && cargo fmt --check && cargo clippy --all-targets -- -D warnings && git grep -n "diff-review" -- src`

Expected: tests and lint pass; the `git grep` prints nothing.

```bash
git add apps/difit-wrapper
git commit -m "feat(difit-wrapper): target the M3 review skills with native prompts"
```

---

### Task 17: Mixed-thread rules and PR-only reply boxes

help-me-pick: implement L2 (hours=1 cause=known material=familiar stakes=published verified=yes)

**Files:**
- Modify: `apps/difit-wrapper/src/web/frontend/inject/destinations.js`, `apps/difit-wrapper/src/github/plan_tests.rs`, `apps/difit-wrapper/src/web/assets.rs` (test only)
- Docs: `docs/features.md`, `docs/web-shell.md`

PR messages never enter `threads.json` (Tasks 11 to 14). A reply box inside a PR thread offers only the PR destination, because a local reply cannot exist in `threads.json` without its root; to ask the agent about a PR comment, the reviewer starts a new local comment on the line. Removing a local thread resolves it canonically while its PR messages follow the existing GitHub plan.

- [ ] **Step 1: Pin the GitHub side of a removed local thread**

Append to `apps/difit-wrapper/src/github/plan_tests.rs` (a characterization test of behavior the bridge now relies on; it passes on the current code):

```rust
#[test]
fn removing_a_local_thread_resolves_its_published_pr_reply_and_deletes_a_draft() {
    let previous = Previous::from_snapshot(&snapshot_from_json(ROOT_AND_REPLY));
    for status in [SyncStatus::Published, SyncStatus::Draft] {
        let reg = registry_from_entries(&[("m2", synced_comment_on_github(status, "C2", true, "also this"))]);
        let actions = plan(&snapshot_from_json(EMPTY), &previous, &reg);
        let resolved = matches!(actions.as_slice(), [SyncAction::Resolve { message_id, .. }] if message_id == "m2");
        let deleted = matches!(actions.as_slice(), [SyncAction::Delete { message_id, .. }] if message_id == "m2");
        assert!(if status == SyncStatus::Published { resolved } else { deleted }, "{status:?}: {actions:?}");
    }
}
```

Add to the tests in `apps/difit-wrapper/src/web/assets.rs`:

```rust
    #[test]
    fn a_pr_thread_reply_box_is_pr_only() {
        assert!(super::INJECT_JS.contains("function isPrThreadForm("));
        assert!(super::INJECT_JS.contains("Replies in a PR thread go to the PR"));
    }
```

- [ ] **Step 2: Run them and watch the asset test fail**

Run: `cd apps/difit-wrapper && cargo test github::plan web::assets`

Expected: the plan test passes (characterization); `a_pr_thread_reply_box_is_pr_only` FAILS on the first assertion.

- [ ] **Step 3: Make PR-thread reply boxes PR only**

In `apps/difit-wrapper/src/web/frontend/inject/destinations.js`:

Add after `threadRootEntry`:

```js
  // A reply inside a PR thread can only go to the PR: a local reply cannot
  // exist in threads.json without its root.
  var PR_ONLY_TITLE = "Replies in a PR thread go to the PR. To ask the LLM about it, start a new comment on the line.";
  function isPrThreadForm(form) { return !!threadRootEntry(form); }
```

In `setDest`, replace the first line with:

```js
    if (isPrThreadForm(form)) dest = "github";
    else if (dest === "github" && !canPostToPr()) dest = "local";
```

In `labelSubmit`, replace `var canSendOther = otherDest === "local" || canPostToPr();` with:

```js
    var canSendOther = otherDest === "local" ? !isPrThreadForm(form) : canPostToPr();
```

In `addDestToggle`, replace the last line with `setDest(form, isPrThreadForm(form) ? "github" : "local");`. In `decorateForms`, after the GitHub button lines, add:

```js
      var localButton = form.querySelector('.dif-dest button[data-dest="local"]');
      localButton.disabled = isPrThreadForm(form);
      if (localButton.disabled) localButton.title = PR_ONLY_TITLE;
```

and change the fallback line to `if (!canPostToPr() && !isPrThreadForm(form) && form.getAttribute("data-dif-dest") === "github") setDest(form, "local");`. Update the header comment ("Every difit comment box gets a TUI / PR toggle") to add: "A reply inside a PR thread is PR only."

- [ ] **Step 4: Check the script and run the tests**

Run:

```bash
cd apps/difit-wrapper
node --check src/web/frontend/inject/destinations.js
cargo test github::plan web::assets
```

Expected: `node --check` prints nothing and exits 0; both tests pass.

- [ ] **Step 5: Docs, lint, commit**

In `docs/features.md` and `docs/web-shell.md`, describe the PR-only reply box and that PR messages never reach `threads.json` or the LLM.

Run: `cd apps/difit-wrapper && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test`

```bash
git add apps/difit-wrapper
git commit -m "feat(difit-wrapper): keep PR thread replies on the PR"
```

---
### Task 18: SHA-256 hashing and viewed dismissal

help-me-pick: implement L4 (hours=1.5 cause=known material=familiar stakes=high verified=yes)

**Files:**
- Modify: `apps/difit-wrapper/Cargo.toml`, `apps/difit-wrapper/Cargo.lock`, `apps/difit-wrapper/src/protocol/mod.rs`, `apps/difit-wrapper/src/tui/app/llm.rs`, `apps/difit-wrapper/src/tui/startup/mod.rs`
- Create: `apps/difit-wrapper/src/protocol/viewed_ops.rs`
- Docs: `apps/difit-wrapper/docs/architecture.md` (the `sha2` justification)
- Test: unit tests in `viewed_ops.rs`

High risk (persistence, concurrency): run the whole-task review after the unit reviews.

- [ ] **Step 1: Add `sha2`**

In `apps/difit-wrapper/Cargo.toml` `[dependencies]`, add (alphabetical, after `serde_json`):

```toml
# SHA-256 of raw file bytes for viewed.json content hashes and dismissal
# (review protocol v1). RustCrypto's pure-Rust implementation; no unsafe in
# this crate and no C toolchain.
sha2 = "0.10"
```

Run: `cd apps/difit-wrapper && cargo build`

Expected: builds; `Cargo.lock` gains `sha2` as a direct dependency (0.10.9 is already in the lock graph).

Add to `docs/architecture.md`'s dependency notes: "`sha2` (RustCrypto, pure Rust): the review protocol's `sha256:<hex>` content hashes for `viewed.json` and the dismissal rule. Hand-rolling SHA-256 was rejected."

- [ ] **Step 2: Write the failing tests**

Create `apps/difit-wrapper/src/protocol/viewed_ops.rs` with only its tests and add `pub mod viewed_ops;` to `src/protocol/mod.rs`:

```rust
//! Viewed operations.

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use super::*;
    use crate::protocol::viewed::ViewedFiles;

    fn entry(state: ViewedStatus, hash: Option<&str>) -> ViewedEntry {
        ViewedEntry { state, content_hash: hash.map(ToOwned::to_owned), updated_at: "2026-12-07T00:00:00Z".into(), source: ViewedSource::Github }
    }

    fn quick() -> LockOptions {
        LockOptions { timeout: Duration::from_millis(150), stale_after: Duration::from_secs(30) }
    }

    #[test]
    fn sha256_vectors() {
        assert_eq!(sha256_hash(b""), "sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
        assert_eq!(sha256_hash(b"test"), "sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08");
    }

    #[test]
    fn content_hashes_follow_the_protocol() {
        let tmp = tempfile::tempdir().unwrap();
        std::fs::write(tmp.path().join("a.txt"), "test").unwrap();
        std::os::unix::fs::symlink("a.txt", tmp.path().join("link")).unwrap();
        assert_eq!(content_hash(tmp.path(), "a.txt").unwrap(), sha256_hash(b"test"));
        assert_eq!(content_hash(tmp.path(), "link").unwrap(), sha256_hash(b"a.txt"), "a symlink hashes its target text");
        assert_eq!(content_hash(tmp.path(), "gone.txt").unwrap(), "deleted");
        assert!(content_hash(tmp.path(), "../escape").is_err());
    }

    #[test]
    fn a_toggle_entry_records_the_disk_hash_or_null() {
        let tmp = tempfile::tempdir().unwrap();
        std::fs::write(tmp.path().join("a.txt"), "test").unwrap();
        let viewed = toggle_entry(tmp.path(), "a.txt", true, "2026-12-07T01:00:00Z").unwrap();
        assert_eq!((viewed.state, viewed.source), (ViewedStatus::Viewed, ViewedSource::Local));
        assert_eq!(viewed.content_hash.as_deref(), Some(sha256_hash(b"test").as_str()));
        let unviewed = toggle_entry(tmp.path(), "a.txt", false, "2026-12-07T01:00:00Z").unwrap();
        assert_eq!((unviewed.state, unviewed.content_hash), (ViewedStatus::Unviewed, None));
    }

    #[test]
    fn refresh_dismisses_only_viewed_entries_whose_disk_hash_changed() {
        let tmp = tempfile::tempdir().unwrap();
        let repo = tmp.path().join("repo");
        std::fs::create_dir(&repo).unwrap();
        for (name, text) in [("same.txt", "same"), ("changed.txt", "after")] {
            std::fs::write(repo.join(name), text).unwrap();
        }
        let mut files = ViewedFiles::default();
        files.insert("same.txt".into(), entry(ViewedStatus::Viewed, Some(&sha256_hash(b"same"))));
        files.insert("changed.txt".into(), entry(ViewedStatus::Viewed, Some(&sha256_hash(b"before"))));
        files.insert("removed.txt".into(), entry(ViewedStatus::Viewed, Some(&sha256_hash(b"x"))));
        files.insert("unhashed.txt".into(), entry(ViewedStatus::Viewed, None));
        files.insert("unviewed.txt".into(), entry(ViewedStatus::Unviewed, None));
        let path = tmp.path().join("viewed.json");
        update_doc::<ViewedDoc, ()>(&path, &quick(), |doc| doc.files = files).unwrap();
        let dismissed = refresh_dismissals(&path, &repo, &quick()).unwrap();
        assert_eq!(dismissed, ["changed.txt", "removed.txt"]);
        let ReadOutcome::Valid { doc, .. } = read_doc::<ViewedDoc>(&path) else { panic!() };
        let changed = doc.files.get("changed.txt").unwrap();
        assert_eq!((changed.state, changed.source), (ViewedStatus::Dismissed, ViewedSource::Local));
        assert_eq!(changed.content_hash.as_deref(), Some(sha256_hash(b"before").as_str()), "the prior hash is kept");
        assert_eq!(doc.files.get("same.txt").unwrap().state, ViewedStatus::Viewed);
        assert_eq!(doc.files.get("unhashed.txt").unwrap().state, ViewedStatus::Viewed);
    }

    #[test]
    fn an_entry_another_writer_changed_after_hashing_is_not_dismissed() {
        let mut doc = ViewedDoc::empty();
        doc.files.insert("a.txt".into(), entry(ViewedStatus::Viewed, Some("sha256:old")));
        let changed = changed_since_viewed(&doc, |_| Some("sha256:new".to_owned()));
        doc.files.insert("a.txt".into(), entry(ViewedStatus::Unviewed, None));
        assert!(apply_dismissals(&mut doc, &changed, "2026-12-07T02:00:00Z").is_empty());
        assert_eq!(doc.files.get("a.txt").unwrap().state, ViewedStatus::Unviewed);
    }

    #[test]
    fn a_corrupt_viewed_json_is_reported_and_kept() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("viewed.json");
        std::fs::write(&path, "{").unwrap();
        assert!(matches!(refresh_dismissals(&path, tmp.path(), &quick()), Err(StoreError::Corrupt(_))));
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "{");
    }
}
```

- [ ] **Step 3: Run them and watch them fail**

Run: `cd apps/difit-wrapper && cargo test protocol::viewed_ops`

Expected: FAIL to compile with `cannot find function `sha256_hash``, `content_hash`, `toggle_entry`, `refresh_dismissals`, `changed_since_viewed`, and `apply_dismissals`.

- [ ] **Step 4: Implement the viewed operations**

Add above the tests in `viewed_ops.rs`:

```rust
//! Viewed-file operations: the SHA-256 content hash the review protocol
//! compares, the entry a local toggle writes, and the dismissal refresh.
//! Hashes are computed before `viewed.lock` is taken; under the lock only
//! entries the fresh read still shows VIEWED at the same hash are dismissed.

use std::io;
use std::path::Path;

use sha2::{Digest, Sha256};

use super::addressing::is_safe_repo_path;
use super::lock::LockOptions;
use super::store::{ReadOutcome, StoreError, read_doc, update_doc};
use super::timestamp;
use super::viewed::{ViewedDoc, ViewedEntry, ViewedSource, ViewedStatus};

/// `sha256:<64 lowercase hex>` of `bytes`.
#[must_use]
pub fn sha256_hash(bytes: &[u8]) -> String {
    format!("sha256:{:x}", Sha256::digest(bytes))
}

/// The protocol content hash of `repo_root/path`: `"deleted"` when it does
/// not resolve, the link target's text for a symlink, else the raw bytes.
pub fn content_hash(repo_root: &Path, path: &str) -> io::Result<String> {
    if !is_safe_repo_path(path) {
        return Err(io::Error::new(io::ErrorKind::InvalidInput, format!("unsafe path {path:?}")));
    }
    let full = repo_root.join(path);
    if !full.exists() {
        return Ok("deleted".to_owned());
    }
    if full.symlink_metadata()?.file_type().is_symlink() {
        return Ok(sha256_hash(full.read_link()?.to_string_lossy().as_bytes()));
    }
    Ok(sha256_hash(&std::fs::read(&full)?))
}

/// The entry a local toggle writes: VIEWED at the disk hash, or UNVIEWED.
pub fn toggle_entry(repo_root: &Path, path: &str, viewed: bool, now: &str) -> io::Result<ViewedEntry> {
    let (state, content_hash) = if viewed {
        (ViewedStatus::Viewed, Some(content_hash(repo_root, path)?))
    } else {
        (ViewedStatus::Unviewed, None)
    };
    Ok(ViewedEntry { state, content_hash, updated_at: now.to_owned(), source: ViewedSource::Local })
}

/// A path and the hash it was viewed at.
pub type ViewedAt = (String, String);

/// VIEWED entries with a non-null hash that differs from `current_hash`.
#[must_use]
pub fn changed_since_viewed(doc: &ViewedDoc, current_hash: impl Fn(&str) -> Option<String>) -> Vec<ViewedAt> {
    doc.files
        .iter()
        .filter_map(|(path, entry)| {
            let stored = entry.content_hash.as_ref().filter(|_| entry.state == ViewedStatus::Viewed)?;
            let current = current_hash(path)?;
            (current != *stored).then(|| (path.to_owned(), stored.clone()))
        })
        .collect()
}

/// Dismiss each `changed` entry `doc` still shows VIEWED at the same hash.
/// Returns the dismissed paths in file order.
pub fn apply_dismissals(doc: &mut ViewedDoc, changed: &[ViewedAt], now: &str) -> Vec<String> {
    let mut dismissed = Vec::new();
    for (path, entry) in doc.files.iter_mut() {
        let unchanged = changed.iter().any(|(changed_path, stored)| {
            changed_path == path && entry.state == ViewedStatus::Viewed && entry.content_hash.as_ref() == Some(stored)
        });
        if unchanged {
            entry.state = ViewedStatus::Dismissed;
            now.clone_into(&mut entry.updated_at);
            entry.source = ViewedSource::Local;
            dismissed.push(path.to_owned());
        }
    }
    dismissed
}

/// The review protocol refresh: hash outside the lock, then dismiss under
/// `viewed.lock`. A missing file dismisses nothing.
pub fn refresh_dismissals(viewed_path: &Path, repo_root: &Path, lock: &LockOptions) -> Result<Vec<String>, StoreError> {
    let doc = match read_doc::<ViewedDoc>(viewed_path) {
        ReadOutcome::Missing => return Ok(Vec::new()),
        ReadOutcome::Valid { doc, .. } => doc,
        ReadOutcome::Corrupt(message) => return Err(StoreError::Corrupt(message)),
        ReadOutcome::Newer(message) => return Err(StoreError::Newer(message)),
    };
    let changed = changed_since_viewed(&doc, |path| content_hash(repo_root, path).ok());
    if changed.is_empty() {
        return Ok(Vec::new());
    }
    let now = timestamp::utc_now();
    update_doc::<ViewedDoc, Vec<String>>(viewed_path, lock, |fresh| apply_dismissals(fresh, &changed, &now))
        .map(|written| written.result)
}
```

- [ ] **Step 5: Dismiss at launch and on settled code changes**

In `apps/difit-wrapper/src/tui/app/llm.rs`, add:

```rust
    /// Dismiss VIEWED files whose content changed since they were viewed, and
    /// say how many in the log. Paused while `viewed.json` is corrupt or newer
    /// (the shell shows that notice) or storage is disabled.
    pub(crate) fn dismiss_changed_viewed(&self) {
        let Some(path) = self.storage.when_ready(&self.storage.paths.viewed_json()) else {
            return;
        };
        let line = match refresh_dismissals(&path, &self.repo_root, &LockOptions::default()) {
            Ok(dismissed) if dismissed.is_empty() => return,
            Ok(dismissed) => format!("[dif] {} viewed file(s) changed since you viewed them: {}", dismissed.len(), dismissed.join(", ")),
            Err(StoreError::Corrupt(_) | StoreError::Newer(_)) => return,
            Err(error) => format!("[dif] Could not refresh viewed files: {error}"),
        };
        self.difit.write_to_screen(&format!("\r\n\x1b[33m{line}\x1b[0m\r\n"));
    }
```

Call it in `warn_if_code_changed` right where a settled, not-yet-warned signature is handled (`if settled && !already_warned { ... }`, before writing the change alert), and once at launch in `src/tui/startup/mod.rs` `launch()` after `log_launch_notices()`.

- [ ] **Step 6: Run, lint, commit**

Run: `cd apps/difit-wrapper && cargo test protocol::viewed_ops && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test`

Expected: `6 passed` for `viewed_ops`; everything else green.

```bash
git add apps/difit-wrapper
git commit -m "feat(difit-wrapper): hash viewed files with SHA-256 and dismiss changed ones"
```

---

### Task 19: Viewed routes and the browser viewed bridge

help-me-pick: implement L3 (hours=2 cause=known material=familiar stakes=published verified=no)

**Files:**
- Create: `apps/difit-wrapper/src/web/viewed_routes.rs`, `apps/difit-wrapper/src/web/router_tests.rs`, `apps/difit-wrapper/src/web/frontend/shell/viewed.js`, `apps/difit-wrapper/tests/web_viewed.rs`
- Modify: `src/web/mod.rs`, `src/web/router.rs`, `src/web/server.rs`, `src/web/github_routes.rs`, `src/web/assets.rs`, `src/github/session.rs`, `src/github/session_tests.rs`, `src/github/pull.rs`, `src/github/pull_tests.rs`, `src/github/sync_pull.rs`, `src/github/sync_tests.rs`, `src/github/sync_offline_tests.rs`, `src/web/frontend/inject/viewed.js`, `src/web/frontend/shell/github.js`, `src/web/frontend/shell/boot.js`, `src/web/frontend/shell/shell.js`, `src/web/frontend/shell/data.js`
- Docs: `docs/web-shell.md`, `docs/integrations.md`
- Test: `tests/web_viewed.rs` (routes over HTTP), `router_tests.rs`

`viewed.json` becomes the truth for viewed progress. GitHub-to-local viewed state moves into `viewed.json` in Task 20; between this task and the next, a pull only records GitHub's state, which is green but temporarily applies nothing locally.

- [ ] **Step 1: Write the failing route tests**

Create `apps/difit-wrapper/tests/web_viewed.rs`:

```rust
//! The viewed routes over HTTP, without difit: toggles write viewed.json under
//! the lock with the disk hash, unsafe paths and read-only files are refused,
//! external writes bump the revision, and GitHub queueing follows the PR state.

mod support;

use std::path::Path;

use dif::github::registry::SharedRegistry;
use dif::github::session::PrState;
use dif::protocol::store::{ReadOutcome, read_doc};
use dif::protocol::viewed::{ViewedDoc, ViewedSource, ViewedStatus};
use dif::protocol::viewed_ops::sha256_hash;
use dif::web::WebShell;
use serde_json::{Value, json};

struct Rig {
    _tmp: tempfile::TempDir,
    base: String,
    viewed: std::path::PathBuf,
    registry: SharedRegistry,
    _shell: WebShell,
}

fn rig() -> Rig {
    let tmp = tempfile::tempdir().unwrap();
    let repo = tmp.path().join("repo");
    std::fs::create_dir_all(repo.join("src")).unwrap();
    std::fs::write(repo.join("src/a.rs"), "test").unwrap();
    let review = support::review_paths(&tmp.path().join("state"));
    std::fs::create_dir_all(&review.review_dir).unwrap();
    let viewed = review.viewed_json();
    let registry = SharedRegistry::in_memory();
    let shell_port = support::free_port();
    let config = support::shell_config(support::free_port(), shell_port, review, repo);
    let shell = WebShell::start(config, support::channels(registry.clone())).unwrap();
    Rig { _tmp: tmp, base: format!("http://127.0.0.1:{shell_port}"), viewed, registry, _shell: shell }
}

fn agent() -> ureq::Agent {
    ureq::Agent::config_builder().http_status_as_error(false).build().into()
}

fn toggle(rig: &Rig, body: &Value) -> u16 {
    agent().post(&format!("{}/__wrap/viewed", rig.base)).send_json(body).unwrap().status().as_u16()
}

fn state(rig: &Rig) -> Value {
    agent().get(&format!("{}/__wrap/viewed.json", rig.base)).call().unwrap().body_mut().read_json().unwrap()
}

fn doc(path: &Path) -> ViewedDoc {
    let ReadOutcome::Valid { doc, .. } = read_doc::<ViewedDoc>(path) else { panic!("viewed.json unreadable") };
    doc
}

#[test]
fn a_toggle_writes_the_disk_hash_and_queues_github_while_the_pr_is_unknown() {
    let rig = rig();
    assert_eq!(toggle(&rig, &json!({"path": "src/a.rs", "viewed": true})), 200);
    let entry = doc(&rig.viewed).files.get("src/a.rs").cloned().unwrap();
    assert_eq!((entry.state, entry.source), (ViewedStatus::Viewed, ViewedSource::Local));
    assert_eq!(entry.content_hash.as_deref(), Some(sha256_hash(b"test").as_str()));
    assert_eq!(rig.registry.snapshot().queued_viewed.get("src/a.rs"), Some(&true));
    assert_eq!(toggle(&rig, &json!({"path": "src/a.rs", "viewed": false})), 200);
    let entry = doc(&rig.viewed).files.get("src/a.rs").cloned().unwrap();
    assert_eq!((entry.state, entry.content_hash), (ViewedStatus::Unviewed, None));
    assert_eq!(rig.registry.snapshot().queued_viewed.get("src/a.rs"), Some(&false));
}

#[test]
fn a_branch_known_to_have_no_pr_does_not_queue() {
    let rig = rig();
    rig.registry.session(|session| session.pr = PrState::Unavailable("no PR".into()));
    assert_eq!(toggle(&rig, &json!({"path": "src/a.rs", "viewed": true})), 200);
    assert!(rig.registry.snapshot().queued_viewed.is_empty());
}

#[test]
fn unsafe_paths_and_bad_bodies_are_refused_and_nothing_is_written() {
    let rig = rig();
    for body in [json!({"path": "../x", "viewed": true}), json!({"path": ".git/config", "viewed": true}), json!({"viewed": true})] {
        assert_eq!(toggle(&rig, &body), 400, "{body}");
    }
    assert!(!rig.viewed.exists());
}

#[test]
fn a_corrupt_viewed_json_is_read_only() {
    let rig = rig();
    std::fs::write(&rig.viewed, "{").unwrap();
    assert_eq!(toggle(&rig, &json!({"path": "src/a.rs", "viewed": true})), 409);
    assert_eq!(std::fs::read_to_string(&rig.viewed).unwrap(), "{");
    assert_eq!(state(&rig)["status"], "invalid");
}

#[test]
fn the_revision_grows_on_external_writes() {
    let rig = rig();
    let first = state(&rig);
    assert_eq!(first["status"], "missing");
    assert_eq!(state(&rig)["revision"], first["revision"], "no change, same revision");
    std::fs::write(&rig.viewed, "{\n  \"version\": 1,\n  \"files\": {\n    \"src/a.rs\": {\n      \"state\": \"DISMISSED\",\n      \"contentHash\": null,\n      \"updatedAt\": \"2026-12-07T00:00:00Z\",\n      \"source\": \"github\"\n    }\n  }\n}\n").unwrap();
    let next = state(&rig);
    assert!(next["revision"].as_u64() > first["revision"].as_u64());
    assert_eq!(next["files"]["src/a.rs"]["state"], "DISMISSED");
    assert_eq!(next["sessionId"], first["sessionId"]);
}
```

Move every test out of `src/web/router.rs` into a new `src/web/router_tests.rs` (loaded with `#[cfg(test)] #[path = "router_tests.rs"] mod tests;`), replace the `/__wrap/github/viewed` assertion with:

```rust
#[test]
fn viewed_routes() {
    assert_eq!(route("GET", "/__wrap/viewed.json", "", None), Route::ViewedState);
    assert_eq!(route("POST", "/__wrap/viewed", "", None), Route::SetViewed);
    assert_eq!(route("POST", "/__wrap/github/viewed", "", None), Route::ShellAsset("github/viewed".to_owned()));
}
```

- [ ] **Step 2: Run them and watch them fail**

Run: `cd apps/difit-wrapper && cargo test --test web_viewed && cargo test web::router`

Expected: FAIL to compile with `no variant `ViewedState`` / `SetViewed` on `Route`. (`tests/web_viewed.rs` compiles only after the routes exist.)

- [ ] **Step 3: Implement the routes**

In `src/web/router.rs`, add `ViewedState` ("`GET /__wrap/viewed.json`: canonical viewed state and its revision.") and `SetViewed` ("`POST /__wrap/viewed`: one local viewed toggle.") to `Route`, delete `GithubViewed`, and route `"/__wrap/viewed.json" => Route::ViewedState` and `"/__wrap/viewed" if method == "POST" => Route::SetViewed`.

In `src/web/server.rs`, add to `Ctx`: `pub viewed: std::sync::Mutex<viewed_routes::ViewedRevision>` and `pub viewed_session: String`, initialize them in `WebShell::start` (`Mutex::new(ViewedRevision::default())`, `uuid::Uuid::new_v4().to_string()`), dispatch `route @ (Route::ViewedState | Route::SetViewed) => viewed_routes::handle(&route, request, ctx)`, and drop `Route::GithubViewed` from the GitHub arm. Add `pub mod viewed_routes;` to `src/web/mod.rs`.

Create `apps/difit-wrapper/src/web/viewed_routes.rs`:

```rust
//! `GET /__wrap/viewed.json` and `POST /__wrap/viewed`: the browser's view of
//! canonical `viewed.json` and its local toggles. The GET carries a revision
//! that grows whenever the file changes (a toggle, a dismissal, a GitHub pull,
//! or another tool's write), so the injected script re-applies changes live.
//! A toggle writes under `viewed.lock` and queues the change for GitHub
//! unless a lookup found the branch has no PR.

use std::io::Read;
use std::sync::PoisonError;

use serde_json::{Value, json};
use tiny_http::Request;

use super::router::Route;
use super::server::{Ctx, send_bytes_nostore, send_status};
use crate::github::session::PrState;
use crate::protocol::addressing::is_safe_repo_path;
use crate::protocol::lock::LockOptions;
use crate::protocol::store::{ReadOutcome, StoreError, read_doc, update_doc};
use crate::protocol::timestamp;
use crate::protocol::viewed::ViewedDoc;
use crate::protocol::viewed_ops::toggle_entry;

/// The last file content seen and its revision.
#[derive(Debug, Default)]
pub struct ViewedRevision {
    seen: Option<Option<Vec<u8>>>,
    revision: u64,
}

/// Serve one viewed route.
pub fn handle(route: &Route, request: Request, ctx: &Ctx) -> std::io::Result<()> {
    match route {
        Route::ViewedState => send_state(request, ctx),
        Route::SetViewed => set_viewed(request, ctx),
        _ => send_status(request, 404),
    }
}

/// `{ path, viewed }` with a safe path, or `None`.
#[must_use]
pub fn parse_toggle(body: &[u8]) -> Option<(String, bool)> {
    let value: Value = serde_json::from_slice(body).ok()?;
    let path = value["path"].as_str().filter(|path| is_safe_repo_path(path))?;
    Some((path.to_owned(), value["viewed"].as_bool()?))
}

fn send_state(request: Request, ctx: &Ctx) -> std::io::Result<()> {
    let body = state_json(ctx).to_string().into_bytes();
    send_bytes_nostore(request, 200, "application/json", body)
}

fn state_json(ctx: &Ctx) -> Value {
    let path = ctx.review.viewed_json();
    let raw = std::fs::read(&path).ok();
    let revision = {
        let mut seen = ctx.viewed.lock().unwrap_or_else(PoisonError::into_inner);
        if seen.seen.as_ref() != Some(&raw) {
            seen.revision += 1;
            seen.seen = Some(raw);
        }
        seen.revision
    };
    let (status, message, files) = match read_doc::<ViewedDoc>(&path) {
        _ if !ctx.storage_ready => ("disabled", Some("Review state is disabled for this session.".to_owned()), json!({})),
        ReadOutcome::Missing => ("missing", None, json!({})),
        ReadOutcome::Valid { doc, .. } => ("ok", None, serde_json::to_value(&doc.files).unwrap_or_default()),
        ReadOutcome::Corrupt(reason) => ("invalid", Some(reason), json!({})),
        ReadOutcome::Newer(reason) => ("newer", Some(reason), json!({})),
    };
    json!({ "sessionId": ctx.viewed_session, "revision": revision, "status": status, "message": message, "files": files })
}

fn set_viewed(mut request: Request, ctx: &Ctx) -> std::io::Result<()> {
    let mut body = Vec::new();
    request.as_reader().read_to_end(&mut body)?;
    let Some((path, viewed)) = parse_toggle(&body) else {
        return send_status(request, 400);
    };
    if !ctx.storage_ready {
        return send_status(request, 503);
    }
    let Ok(entry) = toggle_entry(&ctx.repo_root, &path, viewed, &timestamp::utc_now()) else {
        return send_status(request, 400);
    };
    let written = update_doc::<ViewedDoc, ()>(&ctx.review.viewed_json(), &LockOptions::default(), |doc| {
        doc.files.insert(path.clone(), entry);
    });
    match written {
        Ok(_) => {
            enqueue_for_github(ctx, &path, viewed);
            send_state(request, ctx)
        }
        Err(StoreError::Corrupt(_) | StoreError::Newer(_)) => send_status(request, 409),
        Err(_) => send_status(request, 503),
    }
}

/// Queue `path` for GitHub unless a lookup found the branch has no PR. An
/// unknown PR (offline, not looked up yet) still queues.
fn enqueue_for_github(ctx: &Ctx, path: &str, viewed: bool) {
    let has_no_pr = ctx.github.read(|state| matches!(state.session.pr, PrState::Unavailable(_)));
    if !has_no_pr {
        ctx.github.update(|registry| {
            registry.queued_viewed.insert(path.to_owned(), viewed);
        });
    }
}
```

Add a unit test module to `viewed_routes.rs`:

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_toggle_needs_a_safe_path_and_a_boolean() {
        assert_eq!(parse_toggle(br#"{"path": "src/a.rs", "viewed": true}"#), Some(("src/a.rs".to_owned(), true)));
        assert_eq!(parse_toggle(br#"{"path": "/abs", "viewed": true}"#), None);
        assert_eq!(parse_toggle(br#"{"path": "a", "viewed": "yes"}"#), None);
        assert_eq!(parse_toggle(b"nope"), None);
    }
}
```

- [ ] **Step 4: Retire the GitHub viewed events**

- `src/web/github_routes.rs`: delete the `Route::GithubViewed` arm, `parse_viewed`, and its test.
- `src/github/session.rs`: delete `ViewedEvent`, `MAX_VIEWED_EVENTS`, `ViewedSync::events`, `ViewedSync::seq`, and `push_events`; change the `initialized` doc to "Whether this session's first active pull (promote) has run." and remove `"events"` from `state_json`'s `viewed` object. Delete `viewed_events_are_numbered_and_capped` from `session_tests.rs`.
- `src/github/pull.rs`: delete `viewed_changes` and its tests in `pull_tests.rs`.
- `src/github/sync_pull.rs`: replace `pull_viewed` with a version that only records GitHub's state:

```rust
    /// Record GitHub's viewed state and whether sync can run. While blocked,
    /// the queue is kept and the next active pull promotes again.
    fn pull_viewed(&self, remote: &RemoteState, block: Option<String>) {
        self.registry.update_state(|state| {
            let viewed = &mut state.session.viewed;
            viewed.active = block.is_none();
            viewed.reason = block;
            if !viewed.active {
                viewed.initialized = false;
            }
            viewed.remote = remote.files.iter().cloned().collect();
        });
    }
```

- `src/github/sync_tests.rs` `viewed_files_sync_both_ways_only_against_the_prs_base` and `sync_offline_tests.rs` `the_first_pull_does_not_undo_viewed_changes_still_queued`: delete the `viewed.events` assertions (the flush and blocked-reason assertions stay). Task 20 restores the GitHub-to-local assertions against `viewed.json`.

- [ ] **Step 5: Apply canonical viewed state in difit and post real changes**

Replace `apps/difit-wrapper/src/web/frontend/inject/viewed.js` with:

```js
// dif web shell: canonical viewed.json -> difit. Concatenated after inject.js
// into the one injected script; it has its own scope.
(function () {
  "use strict";
  // ===== Applying viewed.json to difit =====
  // The shell serves canonical viewed state at `/__wrap/viewed.json` with a
  // revision that grows on every change dif sees. On a new revision this marks
  // VIEWED files viewed in difit's own storage (by difit's diff hash) and
  // unmarks every other file, then reloads this frame once no comment draft is
  // open. The shell posts difit-side changes only when they differ from
  // viewed.json, so the writes made here are never posted back.
  //
  // difit's storage (per origin; each review has its own origin):
  //   - `difit-viewed-index-v1/<repositoryId>`: { version: 1, entries: [{
  //     filePath, diffContentHash, hashVersion: 1, viewedAt }] }.
  //   - `difit-storage-v1/<repositoryId>/<comparison>`: per-comparison data
  //     whose `viewedFiles` list also marks files viewed.
  // The hash is SHA-256 over the file's path, status, and hunks, from the same
  // `/api/diff` query difit itself made.
  var INDEX_PREFIX = "difit-viewed-index-v1/";
  var CONTEXT_PREFIX = "difit-storage-v1/";
  var APPLIED_KEY = "dif-viewed-applied";
  var lastDiffQuery = "ignoreWhitespace=true";
  var applying = false;
  var reloadPending = false;

  var nativeFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    try {
      var parsed = new URL(url, window.location.href);
      if (parsed.pathname === "/api/diff") lastDiffQuery = parsed.search.replace(/^\?/, "");
    } catch (err) { /* not a URL we care about */ }
    return nativeFetch(input, init);
  };
```

followed, unchanged, by the existing `readJson`, `writeJson`, `keysWithPrefix`, `diffText`, `sha256`, `fetchFullDiff`, `markViewed`, `unmarkViewed`, `hasDraft`, and `reloadWhenSafe` functions, and then:

```js
  function alreadyApplied(state) {
    var applied = readJson(APPLIED_KEY);
    return !!applied && applied.session === state.sessionId && applied.revision === state.revision;
  }

  function apply(state) {
    if (applying || !state || (state.status !== "ok" && state.status !== "missing")) return;
    if (alreadyApplied(state)) return;
    var files = state.files || {};
    applying = true;
    fetchFullDiff().then(function (diff) {
      var repositoryId = diff.repositoryId;
      if (!repositoryId) return null;
      var steps = (diff.files || []).map(function (file) {
        var entry = files[file.path];
        return entry && entry.state === "VIEWED"
          ? markViewed(repositoryId, file)
          : Promise.resolve(unmarkViewed(repositoryId, file.path));
      });
      return Promise.all(steps).then(function (results) {
        writeJson(APPLIED_KEY, { session: state.sessionId, revision: state.revision });
        if (results.some(Boolean)) reloadWhenSafe();
      });
    }).catch(function () { /* retry on the next poll */ })
      .then(function () { applying = false; });
  }

  function poll() {
    nativeFetch("/__wrap/viewed.json", { cache: "no-store" })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(apply)
      .catch(function () { /* the next poll retries */ });
  }
  poll();
  window.setInterval(poll, 2000);
})();
```

Create `apps/difit-wrapper/src/web/frontend/shell/viewed.js`:

```js
  // ===== viewed: difit -> viewed.json =====
  // Fragment concatenated into the IIFE opened in shell.js; see that file for
  // the module map. difit's viewed writes fire storage events here; each path
  // whose mark changed, and now differs from canonical viewed.json, is posted
  // to /__wrap/viewed. difit's auto-view of generated and deleted files is
  // posted the same way. Marks the injected script applied from viewed.json
  // already match it, so they are never posted back.
  var canonicalViewed = {}; // path -> true when viewed.json says VIEWED
  var viewedStatus = "missing";
  var pushedViewed = null;  // difit's viewed set as last compared

  function applyCanonicalViewed(state) {
    if (!state) return;
    viewedStatus = state.status;
    var next = {};
    Object.keys(state.files || {}).forEach(function (path) {
      if (state.files[path] && state.files[path].state === "VIEWED") next[path] = true;
    });
    canonicalViewed = next;
  }
  function fetchViewed() {
    fetch("/__wrap/viewed.json", { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(applyCanonicalViewed)
      .catch(function () { /* keep the last known state */ });
  }
  function snapshotViewed() {
    var now = {};
    diffPaths.concat(Object.keys(liveViewed)).forEach(function (path) {
      if (isViewedPath(path)) now[path] = true;
    });
    return now;
  }
  function initViewedSync() { pushedViewed = snapshotViewed(); }
  function postViewed(path, viewed) {
    fetch("/__wrap/viewed", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: path, viewed: viewed }),
    }).then(function (r) { return r.ok ? r.json() : null; })
      .then(applyCanonicalViewed)
      .catch(function () { /* the shell is down: the next change retries */ });
  }
  function pushViewedChanges() {
    if (viewedStatus !== "ok" && viewedStatus !== "missing") return;
    var now = snapshotViewed();
    var before = pushedViewed || {};
    pushedViewed = now;
    Object.keys(Object.assign({}, before, now)).forEach(function (path) {
      var viewed = !!now[path];
      if (viewed !== !!before[path] && viewed !== !!canonicalViewed[path]) postViewed(path, viewed);
    });
  }
```

In `src/web/assets.rs`, add `include_str!("frontend/shell/viewed.js"), "\n",` to `SHELL_JS` right after `dispatch.js`. In `shell/shell.js`'s module-map comment, add `viewed.js` to the feature list. In `shell/github.js`, delete the `// ---- viewed files: difit -> GitHub ----` section (`snapshotViewed`, `initViewedSync`, `viewedMaySync`, `pushViewedChanges`), the `ghPushedViewed` variable, and the header comment lines that describe posting to `/__wrap/github/viewed`. In `shell/boot.js`, add `fetchViewed();` after `initViewedSync();` and `window.setInterval(fetchViewed, 2000);` with the other intervals. In `shell/data.js` `applyDiff`, call `pushViewedChanges();` after `autoViewed = auto;` so difit's auto-viewed files are posted once.

- [ ] **Step 6: Check the scripts and run every test**

Run:

```bash
cd apps/difit-wrapper/src/web/frontend
node --check inject/viewed.js
cat shell/shell.js shell/tooltip.js shell/helpers.js shell/iframe.js shell/render.js shell/data.js shell/spotlight.js shell/hotkeys.js shell/chrome.js shell/tips.js shell/commented.js shell/dispatch.js shell/viewed.js shell/github.js shell/conflicts.js shell/boot.js > "${TMPDIR:-/tmp}/dif-shell-check.js"
node --check "${TMPDIR:-/tmp}/dif-shell-check.js"
cd ../../.. && cargo test --test web_viewed && cargo test web:: github::
```

Expected: both `node --check` runs print nothing; `web_viewed` reports `5 passed`; `web::` and `github::` tests pass. Delete the scratch file afterwards.

- [ ] **Step 7: Docs, lint, commit**

`docs/web-shell.md`: document `GET /__wrap/viewed.json` (`sessionId`, `revision`, `status`, `message`, `files`) and `POST /__wrap/viewed` (`{path, viewed}`, `400` unsafe, `409` corrupt or newer, `503` disabled or lock timeout), remove `/__wrap/github/viewed` and the viewed events. `docs/integrations.md`: the viewed bridge (canonical `viewed.json`, the injected applier, the shell poster, auto-view).

Run: `cd apps/difit-wrapper && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test`

```bash
git add apps/difit-wrapper
git commit -m "feat(difit-wrapper): make viewed.json the source of viewed progress"
```

---

### Task 20: Viewed GitHub reconciliation

help-me-pick: implement L4 (hours=2 cause=known material=familiar stakes=high verified=yes)

**Files:**
- Create: `apps/difit-wrapper/src/github/sync_viewed.rs`, `apps/difit-wrapper/src/github/sync_viewed_tests.rs`
- Modify: `src/github/mod.rs`, `src/github/sync.rs`, `src/github/sync_pull.rs`, `src/github/session.rs`, `src/github/sync_tests.rs`, `src/github/sync_offline_tests.rs`, `src/tui/startup/surface.rs`
- Docs: `docs/integrations.md`
- Test: `sync_viewed_tests.rs` (pure rules), rewritten rig cases in `sync_tests.rs` and `sync_offline_tests.rs`

High risk (sync, offline queues): run the whole-task review after the unit reviews. This replaces the first-pull "GitHub wins outright" rule with the review protocol contract: a pending-local queue (`queuedViewed`, persisted), pull, and promote.

- [ ] **Step 1: Write the failing pure tests**

Create `apps/difit-wrapper/src/github/sync_viewed.rs` containing only `#[cfg(test)] #[path = "sync_viewed_tests.rs"] mod tests;`, add `mod sync_viewed;` (and a module-list doc line) to `src/github/mod.rs`, and create `sync_viewed_tests.rs`:

```rust
//! Tests for [`super`]: queued skip, pull writes per GitHub state, promote,
//! external enqueue, and DISMISSED never queued.

use std::collections::BTreeMap;

use super::*;
use crate::protocol::viewed::{ViewedEntry, ViewedSource, ViewedStatus};

fn entry(state: ViewedStatus, hash: Option<&str>, source: ViewedSource, at: &str) -> ViewedEntry {
    ViewedEntry { state, content_hash: hash.map(ToOwned::to_owned), updated_at: at.into(), source }
}

fn doc(entries: &[(&str, ViewedEntry)]) -> ViewedDoc {
    let mut doc = ViewedDoc::empty();
    for (path, entry) in entries {
        doc.files.insert((*path).to_owned(), entry.clone());
    }
    doc
}

fn disk(path: &str) -> Option<String> {
    Some(format!("sha256:{path}"))
}

const T0: &str = "2026-12-07T00:00:00Z";

#[test]
fn a_queued_path_is_skipped_by_the_pull() {
    let remote = [("a.rs".to_owned(), ViewedState::Unviewed)];
    let current = doc(&[("a.rs", entry(ViewedStatus::Viewed, disk("a.rs").as_deref(), ViewedSource::Local, T0))]);
    let queued = BTreeMap::from([("a.rs".to_owned(), true)]);
    assert!(plan_pull(&remote, &current, &queued, &disk).is_empty());
}

#[test]
fn the_pull_writes_each_github_state() {
    let remote = [
        ("viewed.rs".to_owned(), ViewedState::Viewed),
        ("same.rs".to_owned(), ViewedState::Viewed),
        ("unviewed.rs".to_owned(), ViewedState::Unviewed),
        ("absent.rs".to_owned(), ViewedState::Unviewed),
        ("dismissed.rs".to_owned(), ViewedState::Dismissed),
    ];
    let current = doc(&[
        ("same.rs", entry(ViewedStatus::Viewed, disk("same.rs").as_deref(), ViewedSource::Github, T0)),
        ("unviewed.rs", entry(ViewedStatus::Viewed, Some("sha256:x"), ViewedSource::Local, T0)),
        ("dismissed.rs", entry(ViewedStatus::Viewed, Some("sha256:prior"), ViewedSource::Local, T0)),
    ]);
    let writes = plan_pull(&remote, &current, &BTreeMap::new(), &disk);
    assert_eq!(writes, vec![
        PullWrite::Viewed { path: "viewed.rs".into(), hash: "sha256:viewed.rs".into() },
        PullWrite::Unviewed { path: "unviewed.rs".into() },
        PullWrite::Dismissed { path: "dismissed.rs".into() },
    ]);
    let mut applied = current;
    assert_eq!(apply_pull(&mut applied, &writes, "2026-12-07T01:00:00Z"), 3);
    let dismissed = applied.files.get("dismissed.rs").unwrap();
    assert_eq!((dismissed.state, dismissed.source), (ViewedStatus::Dismissed, ViewedSource::Github));
    assert_eq!(dismissed.content_hash.as_deref(), Some("sha256:prior"), "the prior hash is kept");
    let viewed = applied.files.get("viewed.rs").unwrap();
    assert_eq!((viewed.state, viewed.source), (ViewedStatus::Viewed, ViewedSource::Github));
    assert_eq!(applied.files.get("unviewed.rs").unwrap().content_hash, None);
}

#[test]
fn promote_queues_local_views_github_lacks_at_their_disk_hash() {
    let remote = [
        ("a.rs".to_owned(), ViewedState::Unviewed),
        ("b.rs".to_owned(), ViewedState::Viewed),
        ("stale.rs".to_owned(), ViewedState::Unviewed),
        ("theirs.rs".to_owned(), ViewedState::Unviewed),
    ];
    let current = doc(&[
        ("a.rs", entry(ViewedStatus::Viewed, disk("a.rs").as_deref(), ViewedSource::Local, T0)),
        ("b.rs", entry(ViewedStatus::Viewed, disk("b.rs").as_deref(), ViewedSource::Local, T0)),
        ("stale.rs", entry(ViewedStatus::Viewed, Some("sha256:old"), ViewedSource::Local, T0)),
        ("theirs.rs", entry(ViewedStatus::Viewed, disk("theirs.rs").as_deref(), ViewedSource::Github, T0)),
    ]);
    assert_eq!(promote(&current, &remote, &disk), vec![("a.rs".to_owned(), true)]);
}

#[test]
fn external_local_changes_since_the_last_pull_are_queued_but_never_dismissals() {
    let before = doc(&[("a.rs", entry(ViewedStatus::Unviewed, None, ViewedSource::Local, T0))]);
    let after = doc(&[
        ("a.rs", entry(ViewedStatus::Viewed, Some("sha256:a"), ViewedSource::Local, "2026-12-07T02:00:00Z")),
        ("b.rs", entry(ViewedStatus::Unviewed, None, ViewedSource::Local, T0)),
        ("c.rs", entry(ViewedStatus::Dismissed, Some("sha256:c"), ViewedSource::Local, T0)),
        ("d.rs", entry(ViewedStatus::Viewed, Some("sha256:d"), ViewedSource::Github, T0)),
    ]);
    assert_eq!(external_changes(&before, &after), vec![("a.rs".to_owned(), true), ("b.rs".to_owned(), false)]);
}
```

In `src/github/sync_tests.rs`, extend the rig so `GithubSync` gets a viewed target over a temp repository:

```rust
    let repo = dir.path().join("repo");
    std::fs::create_dir(&repo).unwrap();
    for name in ["a.rs", "b.rs", "c.rs"] {
        std::fs::write(repo.join(name), name).unwrap();
    }
    let viewed_path = dir.path().join("viewed.json");
    let sync = GithubSync::new(registry.clone(), ComparisonKey::parse(comparison), ports).with_viewed(ViewedTarget {
        path: viewed_path.clone(),
        repo_root: repo,
        lock: crate::protocol::lock::LockOptions::default(),
    });
```

(add `viewed_path: PathBuf` to `Rig`), and restore the GitHub-to-local half of `viewed_files_sync_both_ways_only_against_the_prs_base` after its first tick:

```rust
    let ReadOutcome::Valid { doc, .. } = read_doc::<ViewedDoc>(&synced.viewed_path) else { panic!("viewed.json written") };
    let a = doc.files.get("a.rs").unwrap();
    assert_eq!((a.state, a.source), (ViewedStatus::Viewed, ViewedSource::Github));
    assert!(doc.files.get("b.rs").is_none(), "an unviewed file without an entry stays absent");
```

In `src/github/sync_offline_tests.rs`, make `the_first_pull_does_not_undo_viewed_changes_still_queued` assert that after the first tick `viewed.json` has no GitHub write for `a.rs` (the queued local change wins) and that the second tick sends `viewed a.rs true`.

- [ ] **Step 2: Run them and watch them fail**

Run: `cd apps/difit-wrapper && cargo test github::`

Expected: FAIL to compile with `cannot find function `plan_pull``, `apply_pull`, `promote`, `external_changes`, `cannot find type `PullWrite``, and `no method named `with_viewed``.

- [ ] **Step 3: Implement the rules and wire them into the pull**

Replace `sync_viewed.rs` above its test include with:

```rust
//! Viewed reconciliation with GitHub under the review protocol contract. The
//! private `queuedViewed` map is the pending-local set: a queued path keeps
//! its local intent until sent. The first active pull of a session promotes
//! local views GitHub lacks; every pull queues external local changes since
//! the last pull, then writes GitHub's state for everything not queued.
//! DISMISSED is never sent: GitHub computes its own.

use std::collections::BTreeMap;
use std::path::PathBuf;

use super::session::ViewedState;
use super::sync::GithubSync;
use crate::protocol::lock::LockOptions;
use crate::protocol::store::{ReadOutcome, read_doc, update_doc};
use crate::protocol::timestamp;
use crate::protocol::viewed::{ViewedDoc, ViewedEntry, ViewedSource, ViewedStatus};
use crate::protocol::viewed_ops::content_hash;

/// Where canonical `viewed.json` lives and the files it hashes.
#[derive(Debug, Clone)]
pub struct ViewedTarget {
    /// `viewed.json`.
    pub path: PathBuf,
    /// The repository root.
    pub repo_root: PathBuf,
    /// Lock timing.
    pub lock: LockOptions,
}

/// One write a pull makes.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PullWrite {
    /// GitHub VIEWED: viewed at the current disk hash.
    Viewed { path: String, hash: String },
    /// GitHub UNVIEWED.
    Unviewed { path: String },
    /// GitHub DISMISSED: the prior hash kept.
    Dismissed { path: String },
}

/// The writes a pull makes for GitHub's `remote` state, skipping queued paths
/// and entries that already match.
#[must_use]
pub fn plan_pull(
    remote: &[(String, ViewedState)],
    doc: &ViewedDoc,
    queued: &BTreeMap<String, bool>,
    hash: &dyn Fn(&str) -> Option<String>,
) -> Vec<PullWrite> {
    remote
        .iter()
        .filter(|(path, _)| !queued.contains_key(path))
        .filter_map(|(path, state)| {
            let current = doc.files.get(path);
            match state {
                ViewedState::Viewed => {
                    let disk = hash(path)?;
                    let same = current.is_some_and(|entry| entry.state == ViewedStatus::Viewed && entry.content_hash.as_ref() == Some(&disk));
                    (!same).then(|| PullWrite::Viewed { path: path.clone(), hash: disk })
                }
                ViewedState::Unviewed => current
                    .filter(|entry| entry.state != ViewedStatus::Unviewed)
                    .map(|_| PullWrite::Unviewed { path: path.clone() }),
                ViewedState::Dismissed => (current.is_none_or(|entry| entry.state != ViewedStatus::Dismissed))
                    .then(|| PullWrite::Dismissed { path: path.clone() }),
            }
        })
        .collect()
}

/// Apply `writes` (`source: "github"`) to a fresh read. Returns how many applied.
pub fn apply_pull(doc: &mut ViewedDoc, writes: &[PullWrite], now: &str) -> usize {
    for write in writes {
        let (path, state, content_hash) = match write {
            PullWrite::Viewed { path, hash } => (path, ViewedStatus::Viewed, Some(hash.clone())),
            PullWrite::Unviewed { path } => (path, ViewedStatus::Unviewed, None),
            PullWrite::Dismissed { path } => {
                let prior = doc.files.get(path).and_then(|entry| entry.content_hash.clone());
                (path, ViewedStatus::Dismissed, prior)
            }
        };
        doc.files.insert(path.clone(), ViewedEntry { state, content_hash, updated_at: now.to_owned(), source: ViewedSource::Github });
    }
    writes.len()
}

/// Local views GitHub lacks: VIEWED, `source: "local"`, still at the disk
/// hash, for paths GitHub reports as not VIEWED.
#[must_use]
pub fn promote(doc: &ViewedDoc, remote: &[(String, ViewedState)], hash: &dyn Fn(&str) -> Option<String>) -> Vec<(String, bool)> {
    remote
        .iter()
        .filter(|(_, state)| *state != ViewedState::Viewed)
        .filter(|(path, _)| {
            doc.files.get(path).is_some_and(|entry| {
                entry.state == ViewedStatus::Viewed && entry.source == ViewedSource::Local && entry.content_hash == hash(path)
            })
        })
        .map(|(path, _)| (path.clone(), true))
        .collect()
}

/// `source: "local"` VIEWED or UNVIEWED entries that changed since `before`.
#[must_use]
pub fn external_changes(before: &ViewedDoc, after: &ViewedDoc) -> Vec<(String, bool)> {
    after
        .files
        .iter()
        .filter(|(path, entry)| entry.source == ViewedSource::Local && before.files.get(path) != Some(*entry))
        .filter_map(|(path, entry)| match entry.state {
            ViewedStatus::Viewed => Some((path.to_owned(), true)),
            ViewedStatus::Unviewed => Some((path.to_owned(), false)),
            ViewedStatus::Dismissed => None,
        })
        .collect()
}

impl GithubSync {
    /// Sync viewed files with `viewed.json` at `target`.
    #[must_use]
    pub fn with_viewed(mut self, target: ViewedTarget) -> Self {
        self.viewed = Some(target);
        self
    }

    /// Queue local intent, then write GitHub's state for everything not queued.
    /// Paused while `viewed.json` is corrupt or newer.
    pub(super) fn reconcile_viewed(&self, remote: &[(String, ViewedState)]) {
        let Some(target) = self.viewed.as_ref() else {
            return;
        };
        let doc = match read_doc::<ViewedDoc>(&target.path) {
            ReadOutcome::Missing => ViewedDoc::empty(),
            ReadOutcome::Valid { doc, .. } => doc,
            ReadOutcome::Corrupt(_) | ReadOutcome::Newer(_) => return,
        };
        let hash = |path: &str| content_hash(&target.repo_root, path).ok();
        self.queue_local_intent(&doc, remote, &hash);
        let queued = self.registry.read(|state| state.registry.queued_viewed.clone());
        let writes = plan_pull(remote, &doc, &queued, &hash);
        let after = if writes.is_empty() {
            doc
        } else {
            let now = timestamp::utc_now();
            update_doc::<ViewedDoc, ViewedDoc>(&target.path, &target.lock, |fresh| {
                apply_pull(fresh, &writes, &now);
                fresh.clone()
            })
            .map_or(doc, |written| written.result)
        };
        self.registry.session(|session| session.viewed.last_seen = Some(after));
    }

    fn queue_local_intent(&self, doc: &ViewedDoc, remote: &[(String, ViewedState)], hash: &dyn Fn(&str) -> Option<String>) {
        let (initialized, last_seen) = self
            .registry
            .read(|state| (state.session.viewed.initialized, state.session.viewed.last_seen.clone()));
        let mut queue = last_seen.map(|before| external_changes(&before, doc)).unwrap_or_default();
        if !initialized {
            queue.extend(promote(doc, remote, hash));
        }
        self.registry.update_state(|state| {
            state.registry.queued_viewed.extend(queue);
            state.session.viewed.initialized = true;
        });
    }
}
```

In `src/github/session.rs`, add to `ViewedSync`: `pub last_seen: Option<crate::protocol::viewed::ViewedDoc>` ("`viewed.json` as of the last pull, to find external local changes since"). In `src/github/sync.rs`, add `pub(super) viewed: Option<super::sync_viewed::ViewedTarget>` to `GithubSync` (initialized to `None` in `new`) and re-export `pub use sync_viewed::ViewedTarget;` from `src/github/mod.rs`. In `src/github/sync_pull.rs`, end `pull_viewed` with:

```rust
        if block_is_none {
            self.reconcile_viewed(&remote.files);
        }
```

(capture `let block_is_none = block.is_none();` before `block` moves into the session). The existing `flush_viewed` already sends queued paths, skips paths GitHub already matches, and never sees DISMISSED (the queue only holds booleans).

In `src/tui/startup/surface.rs` `start_poller`, attach the target when storage is ready:

```rust
    let github = GithubSync::new(channels.github.clone(), target.comparison.clone(), ports);
    let github = match target.storage.when_ready(&target.storage.paths.viewed_json()) {
        Some(path) => github.with_viewed(ViewedTarget { path, repo_root: target.repo_root.clone(), lock: LockOptions::default() }),
        None => github,
    };
```

- [ ] **Step 4: Run, docs, lint, commit**

Run: `cd apps/difit-wrapper && cargo test github:: && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test`

Expected: the four pure tests and the rewritten rig cases pass; everything else stays green.

In `docs/integrations.md`, replace the first-pull "GitHub wins" description with the event table from the spec (local toggle, external local change, promote, pull per state, queue flush, DISMISSED never pushed).

```bash
git add apps/difit-wrapper
git commit -m "feat(difit-wrapper): reconcile viewed files with GitHub through a pending-local queue"
```

---
### Task 21: Guide badges, groups.json, thread metadata, and the walkthrough link

help-me-pick: implement L3 (hours=2.5 cause=known material=familiar stakes=published verified=no)

**Files:**
- Create: `apps/difit-wrapper/src/web/groups_json.rs`, `src/web/threads_meta.rs`, `src/web/walkthrough.rs`, `src/web/frontend/inject/badges.js`
- Modify: `src/web/mod.rs`, `src/web/router.rs`, `src/web/router_tests.rs`, `src/web/server.rs`, `src/web/shell_routes.rs`, `src/web/meta.rs`, `src/web/assets.rs`, `src/web/frontend/shell.html`, `src/web/frontend/shell.css`, `src/web/frontend/shell/{shell,data,render,helpers}.js`, `tests/web_shell.rs`
- Docs: `docs/web-shell.md`, `docs/features.md`
- Test: unit tests in `groups_json.rs`, `threads_meta.rs`, `walkthrough.rs`, `meta.rs`, `router_tests.rs`, `assets.rs`; the `groups.json` assertion in `tests/web_shell.rs`

- [ ] **Step 1: Write the failing tests**

Create `apps/difit-wrapper/src/web/groups_json.rs` with only its tests:

```rust
//! The groups.json contract.

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::protocol::store::parse_doc;

    const GUIDE: &str = r#"{"version": 1, "comparison": "develop", "generatedAt": "2026-12-07T00:00:00Z", "groups": [
        {"n": 1, "kind": "feature", "name": "core", "orient": "o", "files": [{"path": "src/a.rs", "tag": "t"}, {"path": "src/b.rs", "tag": ""}]},
        {"n": 2, "kind": "generated", "ticket": null, "name": "lock", "orient": "", "files": [{"path": "pnpm-lock.yaml", "tag": ""}]}]}"#;

    const THREADS: &str = r#"{"version": 1, "threads": [
        {"id": "t1", "anchor": {"kind": "line", "file": "src/a.rs", "side": "RIGHT", "start": 1, "end": 1}, "state": "open", "outdated": false, "category": "finding",
         "messages": [{"id": "m1", "author": "a", "authorRole": "agent", "body": "b", "createdAt": "2026-12-07T00:00:00Z", "updatedAt": "2026-12-07T00:00:00Z"}]},
        {"id": "t2", "anchor": {"kind": "file", "file": "src/a.rs", "side": "RIGHT"}, "state": "resolved", "outdated": false, "category": "comment",
         "messages": [{"id": "m2", "author": "a", "authorRole": "human", "body": "b", "createdAt": "2026-12-07T00:00:00Z", "updatedAt": "2026-12-07T00:00:00Z"}]}]}"#;

    const VIEWED: &str = r#"{"version": 1, "files": {
        "src/a.rs": {"state": "VIEWED", "contentHash": null, "updatedAt": "2026-12-07T00:00:00Z", "source": "local"},
        "src/b.rs": {"state": "DISMISSED", "contentHash": null, "updatedAt": "2026-12-07T00:00:00Z", "source": "local"},
        "pnpm-lock.yaml": {"state": "VIEWED", "contentHash": null, "updatedAt": "2026-12-07T00:00:00Z", "source": "local"}}}"#;

    fn valid<D: crate::protocol::store::ProtocolDoc>(text: &str) -> D {
        let ReadOutcome::Valid { doc, .. } = parse_doc::<D>(text.as_bytes().to_vec()) else { panic!("{text}") };
        doc
    }

    #[test]
    fn a_valid_guide_carries_live_badges_and_reviewable_progress() {
        let guide = parse_doc::<GuideDoc>(GUIDE.as_bytes().to_vec());
        let threads: ThreadsDoc = valid(THREADS);
        let viewed: ViewedDoc = valid(VIEWED);
        let content = PrContent { threads: vec![json!({"id": "gh-1", "filePath": "src/b.rs", "messages": []})], local_replies: Vec::new() };
        let body = groups_json(&GroupsSources { guide: &guide, threads: Some(&threads), content: &content, viewed: Some(&viewed), not_shown: 2 });
        assert_eq!(body["status"], "ok");
        assert_eq!(body["comparison"], "develop");
        let files = &body["groups"][0]["files"];
        assert_eq!((files[0]["openThreads"].as_u64(), files[0]["prThreads"].as_u64()), (Some(1), Some(0)));
        assert_eq!((files[1]["openThreads"].as_u64(), files[1]["prThreads"].as_u64()), (Some(0), Some(1)));
        assert_eq!((files[0]["viewed"].as_str(), files[1]["viewed"].as_str()), (Some("VIEWED"), Some("DISMISSED")));
        assert_eq!(body["groups"][1]["ticket"], json!(null));
        assert_eq!(body["progress"], json!({"viewed": 1, "total": 2}), "generated groups are not reviewable");
        assert_eq!(body["notShown"], 2);
    }

    #[test]
    fn a_missing_invalid_or_newer_guide_fails_soft_with_a_status() {
        for (bytes, status) in [(None, "missing"), (Some("[]"), "invalid"), (Some(r#"{"version": 2}"#), "newer")] {
            let guide = bytes.map_or(ReadOutcome::Missing, |text| parse_doc::<GuideDoc>(text.as_bytes().to_vec()));
            let body = groups_json(&GroupsSources { guide: &guide, threads: None, content: &PrContent::default(), viewed: None, not_shown: 0 });
            assert_eq!(body["status"], status);
            assert!(body["message"].is_string(), "{status}");
            assert_eq!(body["groups"], json!([]));
            assert_eq!(body["progress"], json!({"viewed": 0, "total": 0}));
        }
    }
}
```

Create `apps/difit-wrapper/src/web/threads_meta.rs` with only its test:

```rust
//! Thread metadata for badges.

#[cfg(test)]
mod tests {
    use std::collections::HashSet;

    use serde_json::json;

    use super::*;
    use crate::protocol::store::{ReadOutcome, parse_doc};

    #[test]
    fn maps_projected_threads_to_their_badges() {
        let text = r#"{"version": 1, "threads": [
          {"id": "t1", "anchor": {"kind": "diff", "side": "RIGHT"}, "state": "open", "outdated": true, "category": "finding", "severity": "high",
           "messages": [{"id": "m1", "author": "a", "authorRole": "agent", "body": "b", "createdAt": "2026-12-07T00:00:00Z", "updatedAt": "2026-12-07T00:00:00Z"}]},
          {"id": "t2", "anchor": {"kind": "diff", "side": "RIGHT"}, "state": "open", "outdated": false, "category": "comment",
           "messages": [{"id": "m2", "author": "a", "authorRole": "human", "body": "b", "createdAt": "2026-12-07T00:00:00Z", "updatedAt": "2026-12-07T00:00:00Z"}]},
          {"id": "t3", "anchor": {"kind": "diff", "side": "RIGHT"}, "state": "resolved", "outdated": false, "category": "comment",
           "messages": [{"id": "m3", "author": "a", "authorRole": "human", "body": "b", "createdAt": "2026-12-07T00:00:00Z", "updatedAt": "2026-12-07T00:00:00Z"}]}]}"#;
        let ReadOutcome::Valid { doc, .. } = parse_doc::<ThreadsDoc>(text.as_bytes().to_vec()) else { panic!() };
        let unplaced: HashSet<String> = ["t2".to_owned()].into();
        assert_eq!(threads_meta_json(&doc, &unplaced), json!({"t1": {"category": "finding", "severity": "high", "outdated": true}}));
        assert_eq!(threads_meta_json(&doc, &HashSet::<String>::new())["t2"], json!({"category": "comment", "severity": null, "outdated": false}));
    }
}
```

Create `apps/difit-wrapper/src/web/walkthrough.rs` with only its test:

```rust
//! The walkthrough route.

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::addressing::{AddressInputs, create_review_paths_from_inputs};

    #[test]
    fn prefers_the_pdf_then_the_markdown() {
        let tmp = tempfile::tempdir().unwrap();
        let state = tmp.path().display().to_string();
        let review = create_review_paths_from_inputs(&AddressInputs {
            xdg_state_home: Some(&state), home: tmp.path(), origin_url: None,
            common_git_dir: tmp.path(), branch: "b", comparison: "develop",
        }).unwrap();
        std::fs::create_dir_all(review.walkthrough_pdf().parent().unwrap()).unwrap();
        assert_eq!(walkthrough_kind(&review), None);
        std::fs::write(review.walkthrough_md(), "# walk").unwrap();
        assert_eq!(walkthrough_file(&review).map(|(_, kind)| kind), Some("text/markdown; charset=utf-8"));
        assert_eq!(walkthrough_kind(&review), Some("markdown"));
        std::fs::write(review.walkthrough_pdf(), b"%PDF").unwrap();
        assert_eq!(walkthrough_file(&review).map(|(_, kind)| kind), Some("application/pdf"));
        assert_eq!(walkthrough_kind(&review), Some("pdf"));
    }
}
```

In `src/web/meta.rs` tests, add:

```rust
    #[test]
    fn meta_reports_the_walkthrough_and_notices() {
        let value: serde_json::Value = serde_json::from_slice(&meta_json(&MetaInputs {
            branch: "feat/x", worktree: "x", difit_restarts: 0, walkthrough: Some("pdf"),
            notices: &["threads.json is read-only".to_owned()],
        })).unwrap();
        assert_eq!(value["walkthrough"], "pdf");
        assert_eq!(value["notices"][0], "threads.json is read-only");
    }
```

(and convert the existing `meta_json(branch, worktree, n)` calls in that module's tests to `MetaInputs { .., walkthrough: None, notices: &[] }`).

In `src/web/router_tests.rs`, add:

```rust
#[test]
fn walkthrough_and_thread_meta_routes() {
    assert_eq!(route("GET", "/__wrap/walkthrough", "", None), Route::Walkthrough);
    assert_eq!(route("GET", "/__wrap/threads-meta.json", "", None), Route::ThreadsMeta);
}
```

In `src/web/assets.rs` tests, add `assert!(super::INJECT_JS.contains("data-dif-severity"));` in a new `thread_badges_are_injected` test. In `tests/web_shell.rs`, replace the `groups.json` fail-open assertion (`assert_eq!(groups, "[]")`) with:

```rust
    let groups: serde_json::Value = serde_json::from_str(&groups).unwrap();
    assert_eq!(groups["status"], "missing");
    assert_eq!(groups["groups"], serde_json::json!([]));
```

Add `pub mod groups_json; pub mod threads_meta; pub mod walkthrough;` to `src/web/mod.rs`.

- [ ] **Step 2: Run them and watch them fail**

Run: `cd apps/difit-wrapper && cargo test web::`

Expected: FAIL to compile with `cannot find function `groups_json``, `threads_meta_json`, `walkthrough_file`, `walkthrough_kind`, `cannot find struct `MetaInputs``, and `no variant `Walkthrough``.

- [ ] **Step 3: Implement the builders**

Add above the tests in `groups_json.rs`:

```rust
//! `/__wrap/groups.json`, the shell's private contract: strict v1 guide
//! groups with live values. `openThreads` counts open local threads anchored
//! to the file, `prThreads` the PR threads on it from the private content,
//! `viewed` comes from `viewed.json` (no entry is UNVIEWED), `progress`
//! counts reviewable files (outside `generated` groups), and `notShown`
//! counts open file and diff threads the current diff cannot show.

use serde_json::{Value, json};

use crate::github::content::PrContent;
use crate::protocol::guide::{GuideDoc, GuideGroup};
use crate::protocol::store::ReadOutcome;
use crate::protocol::threads::ThreadsDoc;
use crate::protocol::viewed::{ViewedDoc, ViewedStatus};

/// What the response is built from.
pub struct GroupsSources<'a> {
    /// The strict read of `guide.json`.
    pub guide: &'a ReadOutcome<GuideDoc>,
    /// `threads.json`, when readable.
    pub threads: Option<&'a ThreadsDoc>,
    /// Private PR content.
    pub content: &'a PrContent,
    /// `viewed.json`, when readable.
    pub viewed: Option<&'a ViewedDoc>,
    /// Open file and diff threads the current diff cannot show.
    pub not_shown: usize,
}

/// Build the response.
#[must_use]
pub fn groups_json(sources: &GroupsSources<'_>) -> Value {
    let (status, message, doc) = match sources.guide {
        ReadOutcome::Valid { doc, .. } => ("ok", None, Some(doc)),
        ReadOutcome::Missing => ("missing", Some("No diff guide yet.".to_owned()), None),
        ReadOutcome::Corrupt(reason) => ("invalid", Some(reason.clone()), None),
        ReadOutcome::Newer(reason) => ("newer", Some(reason.clone()), None),
    };
    let groups: Vec<Value> = doc
        .map(|doc| doc.groups.iter().map(|group| group_json(group, sources)).collect())
        .unwrap_or_default();
    json!({
        "status": status,
        "message": message,
        "comparison": doc.map(|doc| doc.comparison.clone()),
        "generatedAt": doc.map(|doc| doc.generated_at.clone()),
        "groups": groups,
        "notShown": sources.not_shown,
        "progress": progress(doc, sources.viewed),
    })
}

fn group_json(group: &GuideGroup, sources: &GroupsSources<'_>) -> Value {
    let files: Vec<Value> = group
        .files
        .iter()
        .map(|file| {
            json!({
                "path": file.path,
                "tag": file.tag,
                "openThreads": open_threads(sources.threads, &file.path),
                "prThreads": pr_threads(sources.content, &file.path),
                "viewed": viewed_state(sources.viewed, &file.path),
            })
        })
        .collect();
    json!({
        "n": group.n,
        "kind": group.kind,
        "ticket": group.ticket.clone().flatten(),
        "name": group.name,
        "orient": group.orient,
        "files": files,
    })
}

fn open_threads(threads: Option<&ThreadsDoc>, path: &str) -> usize {
    threads.map_or(0, |doc| {
        doc.threads
            .iter()
            .filter(|thread| thread.is_open() && thread.anchor.file.as_ref().and_then(Option::as_deref) == Some(path))
            .count()
    })
}

fn pr_threads(content: &PrContent, path: &str) -> usize {
    content.threads.iter().filter(|thread| thread["filePath"].as_str() == Some(path)).count()
}

fn viewed_state(viewed: Option<&ViewedDoc>, path: &str) -> &'static str {
    match viewed.and_then(|doc| doc.files.get(path)).map(|entry| entry.state) {
        Some(ViewedStatus::Viewed) => "VIEWED",
        Some(ViewedStatus::Dismissed) => "DISMISSED",
        _ => "UNVIEWED",
    }
}

fn progress(doc: Option<&GuideDoc>, viewed: Option<&ViewedDoc>) -> Value {
    let reviewable: Vec<&str> = doc.map_or_else(Vec::new, |doc| {
        doc.groups
            .iter()
            .filter(|group| group.kind != "generated")
            .flat_map(|group| group.files.iter().map(|file| file.path.as_str()))
            .collect()
    });
    let done = reviewable.iter().filter(|path| viewed_state(viewed, path) == "VIEWED").count();
    json!({ "viewed": done, "total": reviewable.len() })
}
```

Add above the test in `threads_meta.rs`:

```rust
//! `/__wrap/threads-meta.json`: each projected local thread's canonical
//! category, severity, and outdated flag, which difit cannot hold. The
//! injected badge script sets them as data attributes on difit's threads.

use std::collections::HashSet;
use std::hash::BuildHasher;

use serde_json::{Map, Value, json};

use crate::protocol::threads::{Severity, ThreadsDoc};

/// Metadata for open threads the current diff shows.
#[must_use]
pub fn threads_meta_json<S: BuildHasher>(doc: &ThreadsDoc, unplaced: &HashSet<String, S>) -> Value {
    let map: Map<String, Value> = doc
        .threads
        .iter()
        .filter(|thread| thread.is_open() && !unplaced.contains(&thread.id))
        .map(|thread| {
            let meta = json!({
                "category": thread.category.as_str(),
                "severity": thread.severity.flatten().map(Severity::as_str),
                "outdated": thread.outdated,
            });
            (thread.id.clone(), meta)
        })
        .collect();
    Value::Object(map)
}
```

Add above the test in `walkthrough.rs`:

```rust
//! `GET /__wrap/walkthrough`: the walkthrough PDF when present, else
//! `walkthrough.md`, else 404, always uncacheable.

use std::path::PathBuf;

use tiny_http::Request;

use super::server::{Ctx, send_bytes_nostore};
use crate::protocol::addressing::ReviewPaths;

/// The file to serve and its content type.
#[must_use]
pub fn walkthrough_file(review: &ReviewPaths) -> Option<(PathBuf, &'static str)> {
    let pdf = review.walkthrough_pdf();
    if pdf.is_file() {
        return Some((pdf, "application/pdf"));
    }
    let markdown = review.walkthrough_md();
    markdown.is_file().then_some((markdown, "text/markdown; charset=utf-8"))
}

/// `pdf`, `markdown`, or `None`, for the shell's link.
#[must_use]
pub fn walkthrough_kind(review: &ReviewPaths) -> Option<&'static str> {
    walkthrough_file(review).map(|(_, content_type)| if content_type == "application/pdf" { "pdf" } else { "markdown" })
}

/// Serve the walkthrough.
pub fn serve(request: Request, ctx: &Ctx) -> std::io::Result<()> {
    let found = walkthrough_file(&ctx.review)
        .and_then(|(path, content_type)| std::fs::read(path).ok().map(|body| (body, content_type)));
    match found {
        Some((body, content_type)) => send_bytes_nostore(request, 200, content_type, body),
        None => send_bytes_nostore(request, 404, "text/plain; charset=utf-8", Vec::new()),
    }
}
```

In `src/web/meta.rs`, replace `meta_json`'s parameters with:

```rust
/// What `/__wrap/meta.json` reports.
pub struct MetaInputs<'a> {
    /// The branch (title).
    pub branch: &'a str,
    /// The worktree directory name.
    pub worktree: &'a str,
    /// TUI difit restarts (an open tab reloads when this grows).
    pub difit_restarts: u64,
    /// `pdf`, `markdown`, or `None`.
    pub walkthrough: Option<&'a str>,
    /// Review-state notices for the sidebar.
    pub notices: &'a [String],
}
```

and add `"walkthrough": inputs.walkthrough, "notices": inputs.notices` to the JSON.

- [ ] **Step 4: Route and serve them**

In `src/web/router.rs`, add `Walkthrough` ("`GET /__wrap/walkthrough`") and `ThreadsMeta` ("`GET /__wrap/threads-meta.json`") and their path arms. In `src/web/server.rs`, add both to the shell-routes arm. In `src/web/shell_routes.rs`:

```rust
        Route::Groups => {
            let body = groups_body(ctx).to_string().into_bytes();
            send_bytes_nostore(request, 200, "application/json", body)
        }
        Route::ThreadsMeta => {
            let body = ctx.live.read(|live| {
                live.canonical
                    .as_ref()
                    .map_or_else(|| serde_json::json!({}), |doc| threads_meta::threads_meta_json(doc, &live.unplaced))
            });
            send_bytes_nostore(request, 200, "application/json", body.to_string().into_bytes())
        }
        Route::Walkthrough => walkthrough::serve(request, ctx),
```

with:

```rust
fn groups_body(ctx: &Ctx) -> serde_json::Value {
    let guide = read_doc::<GuideDoc>(&ctx.review.guide_json());
    let viewed = match read_doc::<ViewedDoc>(&ctx.review.viewed_json()) {
        ReadOutcome::Valid { doc, .. } => Some(doc),
        _ => None,
    };
    let content = ctx.github.read(|state| state.registry.content.clone());
    let (threads, not_shown) = ctx.live.read(|live| (live.canonical.clone(), live.unplaced.len()));
    groups_json::groups_json(&groups_json::GroupsSources {
        guide: &guide,
        threads: threads.as_ref(),
        content: &content,
        viewed: viewed.as_ref(),
        not_shown,
    })
}
```

and build `Route::Meta` from `MetaInputs { walkthrough: walkthrough::walkthrough_kind(&ctx.review), notices: &review_notices(ctx), .. }` where:

```rust
fn review_notices(ctx: &Ctx) -> Vec<String> {
    let threads = ctx.live.read(|live| live.threads_notice.clone());
    let viewed = match read_doc::<ViewedDoc>(&ctx.review.viewed_json()) {
        ReadOutcome::Corrupt(reason) | ReadOutcome::Newer(reason) => Some(format!(
            "viewed.json is read-only for this session ({reason}). Viewed changes are not saved until you fix the file or upgrade dif."
        )),
        _ => None,
    };
    threads.into_iter().chain(viewed).collect()
}
```

Delete `groups::read_roster` (no longer used) and its test assertion.

- [ ] **Step 5: Render badges, notices, and the walkthrough link**

`src/web/frontend/shell.html`: after the `worktreePill` span, add `<a class="walk-link" id="walkthroughLink" href="/__wrap/walkthrough" target="_blank" rel="noopener noreferrer" hidden>Walkthrough</a>`; directly before `<div class="side-scroll" id="sideScroll"></div>`, add `<div class="side-notice" id="sideNotice" role="status" hidden></div>`.

`shell/shell.js`: add `walkthroughLink: document.getElementById("walkthroughLink"),` and `sideNotice: document.getElementById("sideNotice"),` to `els`, and shared state `var guideStatus = "missing"; var guideMessage = ""; var notShown = 0;` beside `groups`.

`shell/data.js`: replace `applyGroups` with:

```js
  function applyGroups(text) {
    if (text === lastGroupsJson) return;
    lastGroupsJson = text;
    if (regenInFlight) endRegenInFlight();
    var parsed = null;
    try { parsed = JSON.parse(text); } catch (e) { parsed = null; }
    groups = parsed && Array.isArray(parsed.groups) ? parsed.groups : [];
    guideStatus = (parsed && parsed.status) || "missing";
    guideMessage = (parsed && parsed.message) || "";
    notShown = parsed && typeof parsed.notShown === "number" ? parsed.notShown : 0;
    if (view !== "full" && view !== "new" && !groupByView()) selectView("full");
    else renderAll();
  }
```

and at the end of `applyMeta`:

```js
    if (meta.walkthrough) {
      els.walkthroughLink.textContent = meta.walkthrough === "pdf" ? "Walkthrough (PDF)" : "Walkthrough";
      els.walkthroughLink.hidden = false;
    } else {
      els.walkthroughLink.hidden = true;
    }
    var notices = Array.isArray(meta.notices) ? meta.notices : [];
    els.sideNotice.textContent = notices.join(" ");
    els.sideNotice.hidden = notices.length === 0;
```

`shell/helpers.js`: `function reviewedLive(f) { return isViewedPath(f.path) || f.viewed === "VIEWED"; }` and `function isChangedOnly(f) { return f.viewed === "DISMISSED" && !isViewedPath(f.path); }`.

`shell/render.js`: in `renderGuideTabPanel`, replace the empty-guide message with:

```js
    if (!groups.length) {
      var reason = guideStatus === "invalid" || guideStatus === "newer"
        ? "The diff guide could not be read: " + esc(guideMessage)
        : "No diff guide yet.<br>Ask the LLM to prepare the review, then it appears here.";
      els.sideScroll.innerHTML = '<div class="side-empty">' + reason + '</div>';
      return;
    }
```

after the summary block add `if (notShown) h += '<div class="side-note">' + notShown + (notShown === 1 ? " comment is" : " comments are") + ' on files not shown in this diff.</div>';`, and in each file row, after the `ftag` span, add:

```js
          + (f.openThreads ? '<span class="fbadge" data-tip="' + esc(f.openThreads + " open review thread(s)") + '">' + f.openThreads + '</span>' : "")
          + (f.prThreads ? '<span class="fbadge pr" data-tip="' + esc(f.prThreads + " PR thread(s)") + '">' + f.prThreads + '</span>' : "")
```

`shell.css`: add rules for `.walk-link`, `.side-notice`, `.side-note`, `.fbadge`, `.fbadge.pr` using the existing tokens (`var(--ink-3)`, `var(--warn)`, `var(--warn-wash)`, the PR blue `#2f81f7`); keep them next to the `.wt-pill` and `.side-empty` rules.

Create `apps/difit-wrapper/src/web/frontend/inject/badges.js`:

```js
// dif web shell: review thread badges inside difit. Concatenated after the
// other injected parts; it has its own scope.
(function () {
  "use strict";
  // ===== Category, severity, and outdated badges =====
  // `/__wrap/threads-meta.json` maps each projected local thread id to its
  // canonical category, severity, and outdated flag, which difit cannot hold.
  // They are set as data attributes on `#comment-thread-<id>` (the attribute
  // mechanism the PR restyling uses) and shown as a small label.
  var meta = {};
  var style = document.createElement("style");
  style.textContent = [
    ".dif-thread-badge{display:flex;gap:4px;margin:4px 8px 0;font-size:11px;line-height:1.4}",
    ".dif-thread-badge span{border:1px solid rgba(128,128,128,.4);border-radius:4px;padding:0 5px}",
    "[data-dif-category=finding]{border-left-color:#d29922!important}",
    "[data-dif-severity=critical] .dif-thread-badge .sev,[data-dif-severity=high] .dif-thread-badge .sev{color:#f85149;border-color:rgba(248,81,73,.5)}",
    "[data-dif-outdated=true]>.dif-thread-badge .old{font-style:italic}"
  ].join("\n");
  document.head.appendChild(style);

  function setAttr(element, name, value) {
    if (value === null || value === undefined) element.removeAttribute(name);
    else if (element.getAttribute(name) !== String(value)) element.setAttribute(name, String(value));
  }
  function badgeHtml(entry) {
    return '<span class="cat">' + entry.category + "</span>"
      + (entry.severity ? '<span class="sev">' + entry.severity + "</span>" : "")
      + (entry.outdated ? '<span class="old">outdated</span>' : "");
  }
  function decorate() {
    document.querySelectorAll('[id^="comment-thread-"]').forEach(function (threadEl) {
      var entry = meta[threadEl.id.slice("comment-thread-".length)];
      setAttr(threadEl, "data-dif-category", entry ? entry.category : null);
      setAttr(threadEl, "data-dif-severity", entry && entry.severity ? entry.severity : null);
      setAttr(threadEl, "data-dif-outdated", entry && entry.outdated ? "true" : null);
      var badge = threadEl.querySelector(":scope > .dif-thread-badge");
      var plain = !entry || (entry.category === "comment" && !entry.severity && !entry.outdated);
      if (plain) {
        if (badge) badge.remove();
        return;
      }
      if (!badge) {
        badge = document.createElement("div");
        badge.className = "dif-thread-badge";
        threadEl.insertBefore(badge, threadEl.firstChild);
      }
      var html = badgeHtml(entry);
      if (badge.innerHTML !== html) badge.innerHTML = html;
    });
  }
  function poll() {
    fetch("/__wrap/threads-meta.json", { cache: "no-store" })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(function (json) { if (json) { meta = json; decorate(); } })
      .catch(function () { /* keep the last known badges */ });
  }
  var timer = null;
  new MutationObserver(function () {
    window.clearTimeout(timer);
    timer = window.setTimeout(decorate, 60);
  }).observe(document.documentElement, { childList: true, subtree: true });
  poll();
  window.setInterval(poll, 2000);
})();
```

In `src/web/assets.rs`, append `"\n", include_str!("frontend/inject/badges.js"),` to `INJECT_JS` and update its doc ("the core, PR comment destinations, the viewed applier, and thread badges").

`messageElements` in `destinations.js` reads `threadEl.children[1]` as the message list. Inserting the badge as the first child would shift it, so instead insert the badge after the thread's first child (its header): replace `threadEl.insertBefore(badge, threadEl.firstChild);` with `threadEl.insertBefore(badge, threadEl.children[1] || null);` and make `messageElements` skip it by changing its first line to `var body = Array.from(threadEl.children).filter(function (child) { return !child.classList.contains("dif-thread-badge"); })[1];`.

- [ ] **Step 6: Check the scripts and run the tests**

Run:

```bash
cd apps/difit-wrapper/src/web/frontend
node --check inject/badges.js && node --check inject/destinations.js
cat shell/shell.js shell/tooltip.js shell/helpers.js shell/iframe.js shell/render.js shell/data.js shell/spotlight.js shell/hotkeys.js shell/chrome.js shell/tips.js shell/commented.js shell/dispatch.js shell/viewed.js shell/github.js shell/conflicts.js shell/boot.js > "${TMPDIR:-/tmp}/dif-shell-check.js"
node --check "${TMPDIR:-/tmp}/dif-shell-check.js" && rm "${TMPDIR:-/tmp}/dif-shell-check.js"
cd ../../.. && cargo test web:: && cargo test --test web_shell && cargo test --test web_shell_live -- --ignored
```

Expected: every `node --check` is silent; the new web tests pass; both shell test binaries pass.

- [ ] **Step 7: Docs, lint, commit**

`docs/web-shell.md`: the `groups.json` contract (copy the spec's shape), `threads-meta.json`, `/__wrap/walkthrough`, `meta.json`'s `walkthrough` and `notices`, the per-group filtering still using the guide's file sets, and `diff-summary.md`/`test-plan.md` serving the canonical `summary.md`/`test-plan.md`. `docs/features.md`: sidebar badges, the "not shown in this diff" note, the walkthrough link, thread badges, and the read-only notices.

Run: `cd apps/difit-wrapper && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test`

```bash
git add apps/difit-wrapper
git commit -m "feat(difit-wrapper): render live guide badges, thread badges, and the walkthrough link"
```

---
### Task 22: Docs sweep

help-me-pick: implement L2 (hours=1.5 cause=known material=familiar stakes=published verified=yes)

**Files:**
- Modify: `apps/difit-wrapper/AGENTS.md` (and so `CLAUDE.md`, its symlink), `apps/difit-wrapper/README.md`, `apps/difit-wrapper/docs/{README,architecture,config,data-model,features,integrations,keybindings,testing,web-shell}.md`

Earlier tasks updated each doc alongside its behavior. This task makes the whole set consistent with the spec's docs contract and removes every stale reference.

- [ ] **Step 1: Find stale references**

Run from the repository root:

```bash
git grep -n -i "transcript\|comment-imports\|\.session-\|/diff-review\|diff-review skill\|control endpoint\|comparison_update\|reviewed\.json\|-guide\.json\|-github\.json\|-held\.json" -- apps/difit-wrapper/AGENTS.md apps/difit-wrapper/README.md apps/difit-wrapper/docs
```

Expected: matches only where a doc deliberately describes the legacy `.difit/` notice (`data-model.md`, `features.md`). Rewrite every other match.

- [ ] **Step 2: Bring each doc to the contract**

| Doc | Must say |
| --- | --- |
| `AGENTS.md` | Review workflow boundary (canonical XDG files, the M3 skills `review-prep`, `review-critique`, `review-respond`, the private `.difit-wrapper/` directory, the Prepare / Critique / Not now modal, `threads.json` as a two-way channel through the reconciler); the house rule "Never alter a human message except to record the reviewer's own browser edit or delete"; the docs-contract table row "Comment/transcript JSON shape, session file, slug/port derivation" becomes "Protocol files, the private layout, addressing, and ports"; the testing bullets name fixtures, lock, bridge, and live tests |
| `README.md` | How it works (review directory, private directory, bridge, viewed bridge, guide rendering) and the skills relationship (skills write canonical files under the protocol lock; `dif` renders, bridges, and prompts; the legacy skill is not used by `dif`) |
| `docs/README.md` | Index entries still match the files |
| `docs/architecture.md` | Module map (`protocol/`, `viewer_state/`, `bridge/`, `ports.rs`, the new web modules), data flow, thread model (poller, git watcher, shell threads), the `sha2` justification |
| `docs/data-model.md` | Canonical files, private layout and the `github.json` shape, projection and adoption tables, addressing rules, ports, the legacy notice |
| `docs/integrations.md` | difit endpoints used, seeding and reseeding, the reconcile and conflict rule, stale versions, the viewed bridge and GitHub reconciliation, prompts, the removed control endpoint |
| `docs/features.md` | Modal choices, critique palette action, walkthrough link, sidebar and thread badges, PR-only reply boxes, read-only notices, dismissal log line |
| `docs/web-shell.md` | `groups.json` shape, viewed routes, walkthrough route, `threads-meta.json`, `meta.json` fields |
| `docs/keybindings.md` | Modal keys and `Ctrl+G` target text |
| `docs/testing.md` | App-local fixtures (byte copies, checked byte for byte at final verification), lock and multi-process tests, pure bridge tests and the fake difit, live difit tests that skip without difit, `web_shell_live` (ignored by default), the launch-files test, the unchanged decoupling guard |
| `docs/config.md` | Config location unchanged (`.difit/dif.config.json`); LLM session ids now private (`claude-session`, `codex-session`) |

No app doc names the protocol package path or `agent-skills`.

- [ ] **Step 3: Check the guard and punctuation**

Run:

```bash
cd apps/difit-wrapper && cargo test --test decoupling_guard && cd ../..
git diff ae44e2cb5c9d0da340800f7d84cd78fba37789e9 -- apps/difit-wrapper docs/superpowers/plans | grep '^+' | grep -c "$(printf '\342\200\224')" || true
```

Expected: the guard passes; the count is `0` (no em dash in any added line). Replace any found with a period, colon, or hyphen.

- [ ] **Step 4: Commit**

```bash
git add apps/difit-wrapper
git commit -m "docs(difit-wrapper): document the M4 review protocol integration"
```

---

### Task 23: Full verification

help-me-pick: implement L2 (hours=1 cause=known material=familiar stakes=published verified=yes)

**Files:** none expected. Fix any failure in its owning task's files, commit the fix, and rerun this task from Step 1.

- [ ] **Step 1: App checks**

Run:

```bash
cd apps/difit-wrapper
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
cargo test --test web_shell_live -- --ignored
cargo build --release
sh -n run.sh
sh run.sh --help
```

Expected: every command exits 0. `cargo test` runs the live difit tests locally (difit 5.0.8 is on `PATH`); none prints `SKIP`. `sh run.sh --help` prints clap's usage for `dif`.

- [ ] **Step 2: Size and safety limits**

Run:

```bash
cd apps/difit-wrapper
find src tests -name '*.rs' -exec wc -l {} + | awk '$2 != "total" && $1 >= 400'
git grep -n "unsafe" -- src tests | grep -v "unsafe_code\|forbid"
```

Expected: both print nothing. A function over 45 lines is caught by review (Task 24); split any you see.

- [ ] **Step 3: Frontend syntax**

Run:

```bash
cd apps/difit-wrapper/src/web/frontend
for script in inject.js inject/destinations.js inject/viewed.js inject/badges.js; do node --check "$script"; done
cat shell/shell.js shell/tooltip.js shell/helpers.js shell/iframe.js shell/render.js shell/data.js shell/spotlight.js shell/hotkeys.js shell/chrome.js shell/tips.js shell/commented.js shell/dispatch.js shell/viewed.js shell/github.js shell/conflicts.js shell/boot.js > "${TMPDIR:-/tmp}/dif-shell-check.js"
node --check "${TMPDIR:-/tmp}/dif-shell-check.js" && rm "${TMPDIR:-/tmp}/dif-shell-check.js"
```

Expected: silent, exit 0.

- [ ] **Step 4: Repository checks**

From the repository root:

```bash
pnpm lint
pnpm type-check
pnpm test:review-skills
pnpm format
git status --short
```

Expected: each command exits 0 (`pnpm type-check` needs Deno: `command -v deno`). `git status --short` prints nothing, so `pnpm format` changed no file. If a check fails on code this branch did not touch, stop and report it rather than editing outside this plan's scope.

- [ ] **Step 5: Fixture parity and bidirectional decoupling**

From the repository root:

```bash
diff -r -x README.md agent-skills/public-skills/review-protocol/fixtures apps/difit-wrapper/tests/fixtures/review-protocol
git grep -n "agent-skills" -- apps/difit-wrapper
git grep -n "difit-wrapper" -- agent-skills ':!agent-skills/public-skills/skills/diff-review'
git diff --stat ae44e2cb5c9d0da340800f7d84cd78fba37789e9 -- agent-skills
```

Expected: `diff -r` prints nothing. The first `git grep` matches only the forbidden-pattern lines of `apps/difit-wrapper/tests/decoupling_guard.rs`. The second `git grep` prints nothing. The `git diff --stat` prints nothing. Also confirm `git diff --stat ae44e2cb5c9d0da340800f7d84cd78fba37789e9 -- apps/difit-wrapper/tests/decoupling_guard.rs .github` prints nothing.

- [ ] **Step 6: Manual acceptance (no remote writes)**

Run what an agent can run safely and record each result for the final report:

1. In a scratch clone or a throwaway branch of a local repository with no GitHub PR, launch `sh apps/difit-wrapper/run.sh` from it, choose **Prepare** in the modal, and confirm `/review-prep <comparison>` is typed (do not let it run a paid review if the session is not meant to; `Ctrl+C` in the LLM pane is fine).
2. With the shell open in a headless browser (Playwright MCP, screenshots under `.temp/feat-difit-wrapper-m4/`), add a browser comment and confirm it lands in `<reviewDir>/threads.json` with its difit ids.
3. From another shell, create a thread with the protocol helper (`python3 <review_store.py> --repo <repo> threads create ...`; read its `--help` first) and watch it appear in the browser without a reload.
4. Mark a file viewed in the browser, confirm `viewed.json` holds `VIEWED` with `sha256:<hex>`, edit the file, wait for the settle, and confirm the entry becomes `DISMISSED` and the log line appears.

Record these as manual checks for Pablo instead of running them: launching on a branch with an open GitHub PR (the GitHub sync posts drafts, so an agent must not do it), answering a comment with `review-respond` end to end, and checking that Codex submits an injected `$review-respond` prompt with the skill mention resolved (`dif --codex`).

---

### Task 24: Whole-branch Avandar code review

help-me-pick: bug-hunting-and-code-review L4 (hours=2 cause=known material=familiar stakes=high verified=yes)

**Files:** whatever the review fixes, inside `apps/difit-wrapper/` only. Never touch `agent-skills/**`, the fixture copies, `tests/decoupling_guard.rs`, or the approved spec.

- [ ] **Step 1: Run the review across the branch**

Invoke the `avandar-code-review` skill as a full review with the base stated explicitly:

```text
/avandar-code-review base ae44e2cb5c9d0da340800f7d84cd78fba37789e9, reviewing git diff ae44e2cb5c9d0da340800f7d84cd78fba37789e9...HEAD
```

The skill reviews and fixes every violation itself. Its fixes must respect this plan's [Global constraints](#global-constraints): no em dashes, files under 400 lines, functions at or under 45 lines, no `unsafe`, no reference between the app and `agent-skills`.

- [ ] **Step 2: Re-verify**

Rerun Task 23 Steps 1 to 5. Expected: all pass.

- [ ] **Step 3: Commit the fixes**

If the review changed files:

```bash
git add apps/difit-wrapper
git status --short
git commit -m "refactor(difit-wrapper): address avandar-code-review findings"
```

Expected before the commit: `git status --short` lists only paths under `apps/difit-wrapper/`. If the review changed nothing, skip the commit and record "no violations found".

---

### Final review

help-me-pick: bug-hunting-and-code-review L4 (use=published cause=known material=familiar stakes=high verified=yes)

After Task 24, the original controlling chat runs the Superpowers final branch review from base `ae44e2cb5c9d0da340800f7d84cd78fba37789e9` on the fixed final-review route for its frontend (for Claude Code, Claude Opus 5.5 at xhigh effort). Give the reviewer the approved spec, this plan, and `git diff ae44e2cb5c9d0da340800f7d84cd78fba37789e9...HEAD`, and point it at this focus list:

1. The lock and atomic writes: holder record, backoff, single stale eviction, drop release, `0600`/`0700`, nothing written for corrupt or newer files, no HTTP or git call under a lock.
2. The reconcile: every spec row, stale saves checked before adoption, the conflict rule, base advancement only on agreement, unplaceable threads left out of all three views.
3. Stale `baseVersion` pushes, new-session reseeding with the GitHub pass skipped, and the first-fetch seed keeping early browser comments.
4. PR isolation: registry ids hidden from the bridge and dispatcher, PR content only in the private `github.json`, PR-only reply boxes.
5. Viewed: SHA-256 dismissal with the under-lock re-check, the applier never posting its own writes, pending-local queue, promote, pull per state, DISMISSED never pushed.
6. Removed legacy coordination: no `.difit` review read or write, no session file, no control endpoint, no `--comment`, no `/diff-review` prompt.
7. Decoupling and scope: no reference between the app and `agent-skills`, no change outside `apps/difit-wrapper/` besides the spec, plan, and walkthrough, file and function size limits, no em dashes.

Every finding goes back through implementation and both unit reviews; repeat this whole review only after a Critical finding. After any fix, rerun Task 23 Steps 1 to 5 before Task 25.

---

### Task 25: Independent legacy walkthrough and a clean finish

help-me-pick: implement L2 (hours=1.5 cause=known material=familiar stakes=none verified=yes)

**Files:**
- Create: `docs/code-walkthroughs/2026-12-07_m4-difit-wrapper.md` (a copy of the walkthrough the legacy skill writes)

The walkthrough comes from the legacy `diff-review` skill, run in a fresh agent session or subagent that has not seen the implementation context, so it is an independent read of the branch. That skill defines its own subagent roles and routing.

- [ ] **Step 1: Pick the comparison**

Run: `git rev-parse develop`

Expected: `ae44e2cb5c9d0da340800f7d84cd78fba37789e9`, so the comparison is `develop`. If `develop` has moved, use the base SHA itself as the comparison so the walkthrough covers exactly this branch.

- [ ] **Step 2: Run the legacy skill in Initial mode**

In the fresh session, from this worktree, invoke the legacy skill with the comparison selected in Step 1. For example, when `develop` matches the base:

```text
/diff-review develop
```

It writes its guide, transcript, explainer threads, and `.difit/<stem>-walkthrough.md` with a PDF under `.difit/pdfs/`, all gitignored, runs its walkthrough review passes, and never launches the viewer. Let it finish its full Initial round.

Then run: `git status --short`

Expected: nothing. If a tracked file changed, inspect the diff and report it. Preserve any concurrent edits from another contributor, and undo only a change verified to have been made by the walkthrough run outside its scope.

- [ ] **Step 3: Copy the walkthrough Markdown**

```bash
ls .difit/*-walkthrough.md
cp .difit/<stem>-walkthrough.md docs/code-walkthroughs/2026-12-07_m4-difit-wrapper.md
grep -c "$(printf '\342\200\224')" docs/code-walkthroughs/2026-12-07_m4-difit-wrapper.md || true
```

Expected: exactly one walkthrough file is listed; the em dash count is `0` (replace any with a period, colon, or hyphen). Keep the PDF out of Git. Image links that point into `.difit/` stay as generated; do not copy binary assets into the repository.

- [ ] **Step 4: Commit the walkthrough and confirm a clean finish**

```bash
git add docs/code-walkthroughs/2026-12-07_m4-difit-wrapper.md
git commit -m "docs(difit-wrapper): add the M4 difit wrapper code walkthrough"
git status --short
git log --oneline ae44e2cb5c9d0da340800f7d84cd78fba37789e9..HEAD
```

Expected: `git status --short` prints nothing; the log lists the spec-and-plan commit, one commit per task, any review-fix commits, and the walkthrough commit. Delete any temporary untracked files the run created. Never push, merge, open a PR, or run a Supabase command. Report the final status checklist with every phase marked.

---

## Spec coverage

| Spec section or requirement | Task |
| --- | --- |
| Goal 1, Addressing and modes (slugify, FNV, keys, default comparison, branch naming, XDG root, common dir, cleared `GIT_*`, trimmed comparison) | 1, 2, 3 |
| Ports over `<repo-key>/<branch-key>/<scope-key>`, `-shell` suffix, control port removed | 14 |
| Goal 2, Locked writes and atomic replace | 3, 4, 6, 12 |
| Protocol store reads (missing, corrupt, newer, stat-gated, own write) | 6, 13 |
| Models, tri-state optionals, order, serialization, validation diagnostics | 5, 6 |
| Goal 3, Threads bridge: projection, `file`/`diff` placement, adoption, three-way reconcile, conflict rule, tombstones, one locked write per tick, one push per tick | 9, 10, 11, 12, 13 |
| Seeding and new sessions, live external writes | 12, 13, 14 |
| Goal 5, Private directory, `github.json` (registry, queues, content), held ids, LLM session ids, `session.json` | 7, 8, 14 |
| GitHub: content refresh after the GitHub pass, projection of PR content, mixed threads, PR-only reply boxes, corrupt record moved aside | 8, 9, 14, 17 |
| Goal 4, Viewed: canonical `viewed.json`, routes, browser applier and poster, dismissal | 18, 19 |
| Viewed GitHub reconciliation (pending-local, promote, pull per state, DISMISSED never pushed) | 20 |
| Goal 6, Guide readiness, TUI guide and test plan, `groups.json`, badges, thread metadata, walkthrough link | 14, 21 |
| Goal 7, Dispatch from canonical state and per-agent prompts, modal, critique palette, `Ctrl+G`, `Ctrl+N` orientation, removed legacy coordination | 14, 15, 16 |
| Errors table (storage disabled, read-only threads and viewed, lock timeout log, POST failure, unsafe viewed path, soft guide, corrupt private file, invalid planned write) | 7, 8, 13, 14, 18, 19, 21 |
| Goal 8 and Testing 1 to 11 (fixtures, addressing, schemas, lock, bridge, live difit, viewed, guide and badges, prompts, no `.difit` writes, unchanged guard) | 1, 2, 4 to 6, 9 to 14, 16, 18 to 21, 23 |
| Docs contract | 14, 16 to 22 |
| Verification and finishing (fmt, clippy, tests with real difit, release build, shell checks, root checks, fixture diff, greps, Avandar review, Superpowers final review, walkthrough, clean commit) | 23, 24, Final review, 25 |

Interpretations the plan makes within the approved design, for the reviewer to confirm:

- A validation-failing browser change writes nothing on its tick and is remembered by id and content, so it is logged once and retried only when difit holds something different (spec Errors row).
- Promote considers the paths GitHub reports for the PR; a local VIEWED file outside the PR's file list cannot be marked on GitHub and is not queued.
- While storage is disabled, `threads.json` is not maintained, so dispatch has no canonical source and the launch log says comments are not sent to the LLM.
- The `/api/diff` query the bridge uses for placement is the last non-empty query difit itself sent through the shell (the shell's own unfiltered fetch sends none), which is "the same query difit made".
