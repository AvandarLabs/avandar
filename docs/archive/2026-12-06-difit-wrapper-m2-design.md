# Difit Wrapper Lift-and-Shift (Milestone 2 Design)

## Intent

Promote the Rust `dif` review TUI and browser shell from its legacy location
inside the `diff-review` skill (`agent-skills/public-skills/skills/diff-review/scripts/dif/`)
to a first-class workspace app at `apps/difit-wrapper/`, with full repo
workspace, lint, formatter, and CI wiring and zero upward references into
`agent-skills/`.

This establishes a clean dependency direction before Milestone 3 splits
`/diff-review` into tool-agnostic public skills and Milestone 4 adapts
`apps/difit-wrapper/` to the Milestone 1 XDG review protocol.

## Roadmap context

This specification covers **Milestone 2** of the six-milestone decoupling
effort defined in `docs/superpowers/specs/2026-12-06-review-protocol-design.md`:

| Milestone | Scope |
| --- | --- |
| M1 (complete) | Canonical XDG protocol, Draft 2020-12 JSON Schemas, conformance fixtures, and `review_store.py` under `agent-skills/public-skills/review-protocol/`. |
| **M2 (this spec)** | Lift-and-shift `scripts/dif` into `apps/difit-wrapper` with repo lint, workspace, and CI wiring and zero upward references into `agent-skills/`. |
| M3 | Split monolithic `/diff-review` into three tool-agnostic public skills: walkthrough/diff-prep, reviewer-voice critique, and engineer-voice respond. |
| M4 | Adapt `apps/difit-wrapper` to the M1 schemas, XDG layout, and M3 skills. |
| M5 | Adapt `AvandarLabs/ava-review.nvim` to the M1 schemas, XDG layout, and M3 skills. |
| M6 | Optional companion artifact UI in `ava-review.nvim`, legacy `/diff-review` retirement, and `.difit/` cleanup. |

## Goals

- Move `agent-skills/public-skills/skills/diff-review/scripts/dif/` to
  `apps/difit-wrapper/` via `git mv`, preserving full Git history.
- Drop the committed 2.6 MB prebuilt macOS binary (`bin/dif`) and rely on
  Cargo source builds managed by `apps/difit-wrapper/run.sh`.
- Eliminate every upward reference from `apps/difit-wrapper/` into
  `agent-skills/` (scripts, docs, and source comments), enforced by an
  automated integration test guard.
- Wire `apps/difit-wrapper/` into the pnpm workspace (`@avandar/difit-wrapper`),
  root `package.json` scripts (`diff-review`, `test:difit-wrapper`), repo
  JS/CSS linter and formatter ignore lists, and pre-push formatting hooks.
- Bring the moved crate up to strict `cargo fmt --check` and
  `cargo clippy --all-targets -- -D warnings` compliance with minimal,
  non-behavioral fixes.
- Add a dedicated, cached `difit-wrapper` Rust CI job to
  `.github/workflows/pr-develop.yaml` running on every non-skipped PR.
- Keep the legacy `/diff-review` skill operational in this repository until M6
  retires it by updating broken `scripts/dif` path references in
  `agent-skills/public-skills/skills/diff-review/`.

## Non-goals

- M2 does not adapt `apps/difit-wrapper/` to the M1 XDG directory layout,
  `threads.json`, `viewed.json`, or `guide.json` schemas (M4).
- M2 does not create, split, or retire agent skills (M3 and M6).
- M2 does not refactor the embedded web-shell frontend JavaScript or CSS under
  `apps/difit-wrapper/src/web/frontend/`.
- M2 does not rename the `dif` Cargo package/binary or alter user-facing CLI
  flags, keybindings, or runtime `.difit/` behavior.
- M2 does not introduce a repository-root `Cargo.toml` workspace (this repo
  contains only one Rust crate).

## Design

### 1. Directory move and binary cleanup

- Move `agent-skills/public-skills/skills/diff-review/scripts/dif` to
  `apps/difit-wrapper` with `git mv`. The relative symlink
  `apps/difit-wrapper/CLAUDE.md -> AGENTS.md` remains valid.
- Remove `apps/difit-wrapper/bin/` (including the prebuilt macOS `bin/dif`
  binary). As a repository app rather than an `npx skills add` bundle,
  contributors build from source with Cargo.
- Keep `name = "dif"` in `apps/difit-wrapper/Cargo.toml` and preserve the
  optional zsh wrapper (`apps/difit-wrapper/dif`) so CLI usage (`dif`,
  `pnpm diff-review`) does not change.
- Simplify `apps/difit-wrapper/run.sh`:
  - Remove the `PREBUILT` / `bin/dif` fallback path.
  - Build `target/release/dif` via `cargo build --release` when missing or older
    than `Cargo.toml`, `Cargo.lock`, or any file under `src/` (including
    `include_str!`-embedded web frontend assets).
  - If `target/release/dif` is absent and `cargo` is not installed, fail with
    exit code `1` and an actionable message instructing the user to install
    Rust (`https://rustup.rs`).
  - Inline the reviewer handle resolution directly in `run.sh` (respecting an
    already-set `DIFF_REVIEW_REVIEWER`, otherwise checking
    `gh api user --jq .login`, then `git config user.name`, falling back to
    `"reviewer"`).

### 2. Zero upward references into `agent-skills/`

`apps/difit-wrapper/` must be completely self-contained and contain no upward
references into `agent-skills/` or `scripts/dif`:

- Update `apps/difit-wrapper/run.sh` (inlined reviewer-name lookup; remove
  references to `scripts/ensure-command.py`, `../get-reviewer-name.sh`, and
  `bin/dif`).
- Update `apps/difit-wrapper/dif` (remove `../ensure-command.py` comment;
  reference `pnpm diff-review`).
- Update `apps/difit-wrapper/AGENTS.md` and `apps/difit-wrapper/README.md` to
  describe `apps/difit-wrapper` as a standalone workspace app with Cargo source
  builds and no `../../` relative links into the skill tree.
- Update `apps/difit-wrapper/docs/data-model.md`,
  `apps/difit-wrapper/src/difit/imports.rs`, and
  `apps/difit-wrapper/src/inject/dispatch.rs` comments/docs that referenced
  `scripts/get-reviewer-name.sh`.
- Add `apps/difit-wrapper/tests/decoupling_guard.rs` to assert:
  - `apps/difit-wrapper/bin/` does not exist.
  - No UTF-8 text file under `apps/difit-wrapper/` (excluding `target/` and
    the guard test itself) contains forbidden upward or legacy-bundle tokens:
    `agent-skills/`, `../get-reviewer-name.sh`, `scripts/get-reviewer-name.sh`,
    `../ensure-command.py`, `scripts/ensure-command.py`, `../../SKILL.md`,
    `../../contracts/`, `../../modes/`, `../../walkthrough/`, or `bin/dif`.

### 3. Strict Rust formatting and Clippy baseline

To run `cargo fmt --check` and `cargo clippy --all-targets -- -D warnings` in
CI without refactoring behavior in M2:

- Run `cargo fmt` to clean up existing formatting drift in `src/tui/mod.rs`,
  `src/tui/start_review/draw.rs`, `src/tui/start_review/keys.rs`, and
  `tests/difit_roundtrip.rs`.
- Remove the unused `chrono` dependency from `apps/difit-wrapper/Cargo.toml`
  (and refresh `apps/difit-wrapper/Cargo.lock`) to eliminate Cargo's unused
  dependency warning.
- Add `assert_is_empty = "allow"` under `[lints.clippy]` in
  `apps/difit-wrapper/Cargo.toml` (the Rust 1.100 nursery lint fires 41 times
  on idiomatic `assert!(value.is_empty())` assertions in existing tests).
- Fix `clippy::iter_on_single_items` in `src/tui/start_review/draw.rs`
  (`std::iter::once(Line::default())`).
- Add targeted `#[allow(clippy::too_many_arguments)]` on `difit::server::spawn`
  (`src/difit/server.rs`) and `#[allow(clippy::too_many_lines)]` on
  `serves_shell_assets_and_fails_soft_without_difit` (`tests/web_shell.rs`) to
  preserve existing signatures and test structure during lift-and-shift.

### 4. Workspace, root scripts, and repo lint/formatter wiring

- Create `apps/difit-wrapper/package.json`:
  - `"name": "@avandar/difit-wrapper"`, `"version": "0.0.0"`,
    `"private": true` (required by `scripts/verify-packages.sh`),
    `"license": "CPAL-1.0"`.
  - Scripts: `dev` (`sh run.sh`), `build` (`cargo build --release`), `test`
    (`cargo test`), `lint` (`cargo clippy --all-targets -- -D warnings`), and
    `format:check` (`cargo fmt --check`).
  - Automatically discovered by `pnpm-workspace.yaml` (`apps/*`); update
    `pnpm-lock.yaml` via `pnpm install --lockfile-only` so
    `pnpm install --frozen-lockfile` succeeds in CI.
- Update root `package.json`:
  - Change `"diff-review"` from
    `"sh agent-skills/public-skills/skills/diff-review/scripts/dif/run.sh"` to
    `"sh apps/difit-wrapper/run.sh"`.
  - Add `"test:difit-wrapper": "pnpm --filter @avandar/difit-wrapper test"`.
  - Keep `test:difit-wrapper` out of `scripts/test-runners/run-workspace-tests.sh`
    (matching `test:desktop`, because `test-workspace-suites` in CI runs on a
    Node-only runner without Cargo; Rust tests run in their own dedicated CI
    job).
- Exclude `apps/difit-wrapper/src/web/frontend/**` and
  `apps/difit-wrapper/target/**` from JS/CSS linters and formatters:
  - `src/web/frontend/shell/shell.js` and `boot.js` are deliberate IIFE
    fragments concatenated at compile time by `include_str!` in
    `src/web/assets.rs` and cannot be parsed standalone by `oxlint` or `oxfmt`.
  - `src/web/frontend/shell.css` is plain browser CSS (not a CSS Module), so
    the repo's CSS-modules `stylelint` rules do not apply to it.
  - Add matching ignore entries with explanatory comments in:
    - `.oxlintrc.json` (`ignorePatterns`)
    - `.oxfmtignore` (and clean up the stale `agent-skills/` comment that still
      mentions `dif`'s `shell.js`/`boot.js`)
    - `.stylelintignore`
    - `scripts/format-changed-files/ignore-patterns.txt` (so `.githooks/pre-push`
      and `pnpm format` skip those fragments and build output cleanly)

### 5. CI integration and `ShouldSkipCi` test updates

- Add a dedicated `difit-wrapper` job in `.github/workflows/pr-develop.yaml`:
  - `needs: check-skip` and `if: needs.check-skip.outputs.should-skip != 'true'`
    (mirroring `verify-packages` and `lint-typecheck`).
  - `runs-on: ubuntu-latest`, `timeout-minutes: 15`,
    `defaults.run.working-directory: apps/difit-wrapper`.
  - Uses `actions/checkout@v5`, `dtolnay/rust-toolchain@stable` with
    `components: rustfmt, clippy`, and `Swatinem/rust-cache@v2` with
    `workspaces: apps/difit-wrapper`.
  - Runs `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, and
    `cargo test`. (All non-ignored tests run without Node or `difit` on PATH:
    `tests/web_shell.rs` uses an in-process fake server, `tests/web_shell_live.rs`
    is `#[ignore]`d, and `tests/difit_roundtrip.rs` skips cleanly when `difit`
    is absent.)
- Update `scripts/ci/should-skip-ci/__tests__/ShouldSkipCi.test.ts`:
  - Replace the moved path
    `agent-skills/public-skills/skills/diff-review/scripts/dif/src/cli.rs` in
    the non-markdown skill-root rejection test with
    `agent-skills/public-skills/review-protocol/tools/review_store.py`.
  - Add `apps/difit-wrapper/docs/architecture.md` to the rejected markdown
    paths test to confirm `apps/difit-wrapper` doc edits do not skip CI
    (consistent with `apps/ava-video-producer/docs/guide.md`).

### 6. Legacy `/diff-review` skill compatibility (until M6)

Update only the broken `scripts/dif` path references inside
`agent-skills/public-skills/skills/diff-review/`:

- `scripts/ensure-command.py`: prefer an in-repo `apps/difit-wrapper/run.sh`
  runner before searching for legacy vendored `diff-review/scripts/dif/run.sh`,
  guard `own.is_file()` before falling back to a sibling `dif/run.sh`, and fail
  with exit code `2` and an actionable stderr message if no runner exists. Add
  `scripts/test_ensure_command.py` to cover these resolution paths.
- `contracts/reporting.md`: replace `sh <skill-dir>/scripts/dif/run.sh <args>`
  with `sh apps/difit-wrapper/run.sh <args>`.
- `SKILL.md`: update `scripts/dif/src/comparison.rs` and
  `scripts/dif/src/slug.rs` references to `apps/difit-wrapper/src/comparison.rs`
  and `apps/difit-wrapper/src/slug.rs`, and remove "and the dif runner" from
  the `scripts/` tree description.

## Acceptance criteria

- `agent-skills/public-skills/skills/diff-review/scripts/dif/` no longer exists
  and `apps/difit-wrapper/` exists with preserved Git history and no `bin/dif`
  binary.
- `apps/difit-wrapper/tests/decoupling_guard.rs` passes, confirming zero upward
  references into `agent-skills/` and no prebuilt `bin/` directory.
- `pnpm --filter @avandar/difit-wrapper format:check`,
  `pnpm --filter @avandar/difit-wrapper lint`,
  `pnpm --filter @avandar/difit-wrapper test`, and
  `pnpm --filter @avandar/difit-wrapper build` all exit `0`.
- `sh -n apps/difit-wrapper/run.sh` and `sh apps/difit-wrapper/run.sh --help`
  exit `0`.
- `pnpm lint`, `pnpm install --frozen-lockfile`, `pnpm verify:packages`,
  `./scripts/format-changed-files/format-changed-files.sh`,
  `ShouldSkipCi.test.ts`, and `test_ensure_command.py` all pass.
- `.github/workflows/pr-develop.yaml` includes the cached `difit-wrapper` Rust
  CI job gated on `check-skip`.
- No M1 schema migration, `.difit/` format change, or M3 skill split is
  introduced.
