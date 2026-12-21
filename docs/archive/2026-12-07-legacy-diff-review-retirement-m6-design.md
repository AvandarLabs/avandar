# Standardized Review Protocol M6b: Legacy `/diff-review` Retirement (Design)

## Intent

Finish the decoupling effort in this repository by retiring everything that
still belongs to the legacy review flow, while keeping every surface people
use today.

After M6b:

- The legacy `diff-review` skill and its two tracked agent symlinks are gone.
  `review-prep`, `review-critique`, and `review-respond` are the only review
  skills in the repository.
- `apps/difit-wrapper` (the `dif` viewer) neither reads nor writes the
  repository's `.difit/` directory, at launch or from any subcommand. Its
  one remaining use of that directory, the `claude_cmd` and `codex_cmd`
  configuration, moves to a per-repository file under the user's XDG config
  directory. The launch-time legacy notice is removed.
- `pnpm diff-review`, `apps/difit-wrapper/run.sh`, and the optional `dif` zsh
  wrapper keep working exactly as they do today.
- Active ignore, CI test, formatter, and documentation references are brought
  in line with the retirement. Historical records and the guards that keep the
  legacy names out of the M3 skills stay as they are.

## Roadmap context

| Milestone | Scope | Status |
| --- | --- | --- |
| M1 | Canonical XDG layout, addressing, v1 schemas, lock contract, fixtures, `review_store.py` | Complete |
| M2 | Lift `scripts/dif` into `apps/difit-wrapper` | Complete |
| M3 | Split `/diff-review` into `review-prep`, `review-critique`, `review-respond` | Complete |
| M4 | Adapt `apps/difit-wrapper` to M1 and M3 | Complete (`2958ed65`) |
| M5 | Adapt `ava-review.nvim` to M1 and M3 | Complete |
| M6a | Optional companion artifact UI in `ava-review.nvim` | Separate repository, not covered here |
| **M6b (this spec)** | **Legacy `/diff-review` retirement and `.difit/` cleanup in `avandar`** | Design |

Normative inputs: the M1 roadmap spec
(`docs/superpowers/specs/2026-12-06-review-protocol-design.md`), the M3 spec's
"Legacy treatment" section
(`docs/superpowers/specs/2026-12-06-review-skills-m3-design.md`), and the M4
spec's non-goals, which hand the config relocation and `.difit/` cleanup to
M6 (`docs/superpowers/specs/2026-12-07-difit-wrapper-m4-design.md`).

Base revision: `cf5447e1f820e4994422474a5c03fc10b0336a74` on `develop`. This
spec is framed for one implementation plan at
`docs/superpowers/plans/2026-12-07-legacy-diff-review-retirement-m6.md`.

## Decision record

The milestone coordinator approved option A for every decision, with the
refinements recorded in the "Chosen" column.

| ID | Decision | Chosen | Rejected |
| --- | --- | --- | --- |
| D1 | Config location and repository scope | `${XDG_CONFIG_HOME:-$HOME/.config}/difit-wrapper/<repo-key>/dif.config.json`, where `<repo-key>` is the M1 repository key (with the M1 common-directory fallback). `XDG_CONFIG_HOME` counts only when set and absolute. Owner-only directories (`0700`) and an owner-only file (`0600`) written atomically. `dif config list` shows the resolved path. | `ava-review/.difit-wrapper/<repo-key>/config.json`; one global file with no repository scope; a global file with per-repository overrides |
| D2 | Existing `.difit/dif.config.json` | No runtime read, import, notice, or deletion. Migration is documented as `dif config set` commands. | An opt-in `dif config import-legacy` subcommand; an automatic import at launch |
| D3 | `.difit` ignore entries | Keep both `.gitignore` and `.dockerignore` entries, relabelled as a guard for leftover files | Remove both; remove only the `.dockerignore` entry |
| D4 | Cleanup boundaries | Rename the synthetic `diff-review` paths in the CI skip tests to `review-prep`. Add formatter exclusions for `apps/difit-wrapper/tests/fixtures/review-protocol/**` to both `.oxfmtignore` and `scripts/format-changed-files/ignore-patterns.txt`. Update active docs and the roadmap status. Preserve historical records, the launcher, the voice override migration note, and every guard. | Leave the CI test strings as they are; a full repository scrub including history and guards |
| D5 | Global Super Wrapper finishing step that runs `/diff-review` | Record it as a deferred follow-up outside this repository. This branch produces its own walkthrough with an independent `review-prep` run. | Block the merge on the follow-up; ignore it |

## Goals

1. Delete `agent-skills/public-skills/skills/diff-review/` (52 tracked files)
   and the tracked symlinks `.agents/skills/diff-review` and
   `.claude/skills/diff-review`.
2. Move `dif` configuration to
   `<config-root>/<repo-key>/dif.config.json`, shared by every worktree and
   clone of one repository, with M1-style environment rules and owner-only
   modes.
3. Remove every runtime path from the `dif` binary into the repository's
   `.difit/`: the config path and the legacy transcript notice.
4. Relabel the `.difit` ignore entries as a leftover guard, add the two
   formatter exclusions, rename the CI test strings, and update the app docs
   and the roadmap status.
5. Give users a short, explicit migration path for configuration, old review
   files, and the skill commands they used to run.
6. Prove that the M1 protocol package, the three M3 skills, their guards, the
   app's fixture copies, the launcher, and the historical records are
   unchanged.

## Non-goals

- No change to `agent-skills/public-skills/review-protocol/**`, to the
  `review-prep`, `review-critique`, or `review-respond` folders, or to
  `agent-skills/tests/**`.
- No change to `ava-review.nvim` (M6a and M5 own it) or to any other
  worktree or checkout.
- No deletion, rename, read, or import of any existing `.difit/` directory.
  Leftover untracked state stays exactly where it is.
- No rename of `pnpm diff-review`, `run.sh`, the `dif` wrapper, or the
  `DIFF_REVIEW_REVIEWER` variable that `run.sh` exports.
- No edit to historical records: the M1 to M4 specs and plans under
  `docs/superpowers/`, and the walkthroughs under `docs/code-walkthroughs/`.
- No change to the global Super Wrapper skill or any other personal
  configuration outside this repository (D5).
- No change to config semantics beyond location and write safety: the same
  two keys, the same defaults, the same `list`, `get`, and `set` behavior.
- No CI workflow change. No push, merge, pull request, release, or Supabase
  command.

## Baseline inventory at `cf5447e1f`

| Surface | Today | M6b |
| --- | --- | --- |
| `agent-skills/public-skills/skills/diff-review/` | 52 tracked files: `SKILL.md`, modes, contracts, references (8 PNGs), walkthrough prose, scripts and their tests | Deleted |
| `.agents/skills/diff-review`, `.claude/skills/diff-review` | Tracked symlinks (mode `120000`) to `../../agent-skills/public-skills/skills/diff-review` | Deleted with `git rm`. `symlink-skills-dirs.sh` never prunes stale links. |
| `apps/difit-wrapper/src/config.rs` | Reads and writes `<show-toplevel>/.difit/dif.config.json`, so settings are per worktree | Per-repository XDG file (see [Configuration](#configuration)) |
| `apps/difit-wrapper/src/viewer_state/legacy.rs` | Stats a legacy transcript path and prints one launch notice | Deleted, with its call in `log_launch_notices` |
| `apps/difit-wrapper/src/viewer_state/runtime.rs` | Module comment names the legacy session file | Comment describes `session.json` only |
| `apps/difit-wrapper/tests/launch_files.rs` | Asserts the launch writes nothing under `.difit/` and that `dif config` is the only `.difit/` writer | Keeps the first assertion; the second becomes "the config command writes only its XDG file" |
| `.gitignore` line 88, `.dockerignore` line 21 | Ignore `.difit` under "Difit session comments" and "Local-only working files" | Kept, relabelled as a leftover guard |
| `.oxfmtignore`, `scripts/format-changed-files/ignore-patterns.txt` | Exclude `agent-skills/**`, so the canonical fixtures are safe, but not the app's byte copies. `oxfmt --check` already flags `apps/difit-wrapper/tests/fixtures/review-protocol/paths.json`. | Both exclude the app's fixture copies |
| `scripts/ci/should-skip-ci/__tests__/ShouldSkipCi.test.ts` | Five synthetic paths name `diff-review` | Renamed to `review-prep` |
| App docs | `AGENTS.md`, `docs/config.md`, `docs/data-model.md`, `docs/integrations.md`, `docs/architecture.md`, `docs/testing.md` describe the repository-local config and the legacy notice | Updated |
| `docs/review-protocol-roadmap-status.md` | Notes say legacy `/diff-review` and `.difit/` remain operational until M6 | M6 row and notes updated, with migration guidance |
| Root `AGENTS.md`, `CLAUDE.md` | Do not name `/diff-review` | Unchanged |
| CI workflows | No job runs the legacy skill's tests | Unchanged |

## Configuration

### Location

The config root is:

- `<XDG_CONFIG_HOME>/difit-wrapper` when `XDG_CONFIG_HOME` is set, non-empty,
  and an absolute path;
- `<HOME>/.config/difit-wrapper` otherwise.

This mirrors the M1 rule for `XDG_STATE_HOME`: a relative or empty value is
ignored, not resolved against the working directory. `HOME` falls back to the
platform home directory exactly as `StateEnv::from_process` does today, and
the path spelling is normalized the same way as the state root.

The config file is `<config-root>/<repo-key>/dif.config.json`, where
`<repo-key>` is the M1 repository key computed by the existing
`protocol::addressing::build_repo_key` from `git remote get-url origin` and
the canonical common Git directory:

- `<owner>/<repo>`, lowercased, when `origin` parses, as in
  `difit-wrapper/avandarlabs/avandar/dif.config.json`;
- `_local/<dir-slug>-<hash8>` otherwise, so linked worktrees of one local
  repository share one file.

The key is byte-identical to `ReviewPaths.repo_key` for the same repository,
so the review directory and the config always agree on which repository they
belong to. Git probes clear the `GIT_*` repository overrides exactly as the
review addressing probes do.

Consequences that the docs state plainly:

- One `dif config set` now applies to every worktree and clone of a
  repository, instead of only the worktree it ran in.
- Clones of the same `owner/repo` on different hosts share one file, because
  M1 omits the host from the key.

### Modes and writes

- `set` creates missing directories with `protocol::fs_secure::ensure_secure_dir`
  rooted at the config root: `difit-wrapper/` and each `<repo-key>` level are
  created `0700`, and the leaf directory is set to `0700`. A missing
  `$XDG_CONFIG_HOME` or `~/.config` parent is created with its default mode
  plus owner access, exactly as the state root's parent is, and an existing
  one keeps its mode.
- `set` writes through `protocol::fs_secure::write_atomic`: a unique `0600`
  sibling temporary file, `fsync`, `rename`, then a best-effort parent
  directory sync. No temporary file is left behind on success.
- The serialization is unchanged: 2-space pretty JSON with one trailing
  newline. Unknown keys already in the file are preserved, as today.
- Independent `dif config set` processes can write the same repository file.
  Each prepares the directory first, then holds a sibling `dif.config.lock`
  across the read-modify-write using the wrapper's existing lock helper.
  Atomic replacement protects readers. If the existing file still cannot
  be read after directory preparation, `set` reports the error and preserves it.

### Loading

Unchanged apart from the path:

- A missing, unreadable, or unparsable file loads as the defaults
  (`claude_cmd: "claude"`, `codex_cmd: "codex"`).
- A file with only one known key loads the other key's default.
- `set` on an unparsable file replaces it with a document holding only the
  key being set, as it does today (see [Known gaps](#known-gaps-risks-and-follow-ups)).

### Command surface

`dif config list`, `dif config get <name>`, and `dif config set <name>=<value>`
(or the one-line `/dev/tty` prompt) keep their names, arguments, defaults,
and confirmation text. One addition:

- `dif config list` shows the resolved absolute config file path above the
  table, whether or not the file exists yet. The exact wording and styling
  follow the `cli-command-conventions` skill and the existing `Theme` colors.

`dif config` still requires a Git repository: outside one it fails with the
current "not inside a git repository" error. When the common Git directory
cannot be resolved, it fails with that Git error rather than guessing a key.

### Launch

`resolve_launch_target` resolves `ReviewPaths` first, then loads the config
from `<config-root>/<paths.repo_key>/dif.config.json`, then selects the agent
command. The review directory and config therefore share one set of Git
probes per launch. Loading never fails the launch: any read problem means the
defaults, as today.

### Module shape

`src/config.rs` (about 300 lines today) becomes a `src/config/` directory so
every file stays under 400 lines and every function under 45 lines:

```text
src/config/
├── mod.rs        DifConfig, defaults, load from a path, set, resolve_one
├── location.rs   ConfigEnv (XDG_CONFIG_HOME and HOME), config root, ConfigLocation for a repository
└── cli.rs        run_command, list rendering with the path line, Theme, the /dev/tty prompt
```

`ConfigEnv` is an injectable value like `StateEnv`, so tests never touch the
real home directory. The plan may adjust file names, not responsibilities.
`#![forbid(unsafe_code)]` stays, and no dependency is added.

## Removing legacy runtime access

- Delete `src/viewer_state/legacy.rs` and its `pub mod legacy;` line.
- `App::log_launch_notices` keeps the disabled-storage notice and the private
  GitHub record notice, and drops the legacy lookup. Its doc comment lists
  only those two.
- `src/viewer_state/runtime.rs` keeps its behavior. Its module comment
  describes `session.json` without naming the retired legacy session file.
- After M6b, ``git grep -n -E '\.difit[/"`]' -- apps/difit-wrapper/src`` prints
  nothing. No production path, comment, or test in `src/` names the
  repository's `.difit/` directory.
- The negative guards stay: the prompt test that bans `/diff-review` in every
  prompt, the preparing-notice test that asserts `/diff-review` is absent, and
  the launch test that asserts nothing is written under `.difit/`.

Code comments describe the code as it exists after the change. They never
mention milestones.

## Retiring the legacy skill

- `git rm -r agent-skills/public-skills/skills/diff-review` removes all 52
  tracked files. If ignored files such as `__pycache__/` remain in a
  checkout, the implementer removes that now-untracked directory in this
  worktree only.
- `git rm .agents/skills/diff-review .claude/skills/diff-review` removes both
  tracked symlinks. No other frontend directory tracks a `diff-review` link:
  Cursor, Antigravity, and Muse Code read `.agents/skills/`.
- `./agent-skills/symlink-skills-dirs.sh` needs no change. It links only
  directories that contain a `SKILL.md`, so it can never recreate the link.
- The public skills README already lists only the live skills. Its note that
  legacy `~/.diff-review/` voice overrides are not read, and must be copied
  to `${XDG_CONFIG_HOME:-$HOME/.config}/ava-review/`, stays: it is still
  valid M3 migration guidance.
- The M3 wiring test keeps checking the three review skill links in every
  frontend directory. The zero-coupling rules keep `diff-review`, `.difit`,
  and `difit` on their deny lists, so the legacy names can never return to an
  M3 skill folder.

## Repository references

### Ignore entries

Both entries stay, with a comment that says why, so leftover `.difit/`
directories in existing worktrees are never committed by `git add -A` and
never uploaded in a `fly deploy .` build context.

`.gitignore` replaces the "Difit session comments" comment:

```gitignore
# Legacy diff review files. Nothing writes here anymore. The entry stays so
# leftover local review files are never committed.
.difit/
```

`.dockerignore` moves `.difit` out of the "Local-only working files" list
into its own block:

```text
# Legacy diff review files. Nothing writes them anymore, but leftovers in a
# local checkout must never reach a build context.
.difit
```

### Formatter exclusions

The app's fixture copies must stay byte-identical to the canonical M1
fixtures, and `oxfmt` would rewrite at least `paths.json` today. Both
formatter ignore lists gain the copies, next to their existing
`apps/difit-wrapper` entries:

`.oxfmtignore`:

```text
# Byte copies of the review protocol conformance fixtures. Formatting them
# would break byte parity with the canonical fixtures.
apps/difit-wrapper/tests/fixtures/review-protocol/**
```

`scripts/format-changed-files/ignore-patterns.txt`:

```text
# difit-wrapper byte copies of the review protocol conformance fixtures
^apps/difit-wrapper/tests/fixtures/review-protocol/
```

### CI skip tests

In `scripts/ci/should-skip-ci/__tests__/ShouldSkipCi.test.ts`, the five
synthetic paths that name `diff-review` become `review-prep`:
`agent-skills/public-skills/skills/review-prep/SKILL.md` and the
`.agents`, `.claude`, `.cursor`, and `.opencode` symlink entries. The paths
only exercise the path-shape rules, which do not depend on the skill name, so
every expectation stays the same. `ShouldSkipCi.ts` and the CI workflows do
not change.

### Docs and status

| File | Change |
| --- | --- |
| `apps/difit-wrapper/AGENTS.md` | The review workflow boundary says the wrapper never reads or writes the repository's `.difit/`, and names the XDG config file. The docs contract row becomes "`dif.config.json` schema, location, or loader". The `pnpm diff-review` and `run.sh` text stays. |
| `apps/difit-wrapper/docs/config.md` | Location, repository scope, environment rule, modes, the path line in `list`, and a "Moving from the repository config" section with the migration commands |
| `apps/difit-wrapper/docs/data-model.md` | The two `.difit/` sentences become one: the app neither reads nor writes the repository's `.difit/`. The config location links to `config.md`. |
| `apps/difit-wrapper/docs/integrations.md` | The LLM pane's base commands come from the per-repository config file |
| `apps/difit-wrapper/docs/architecture.md` | Module map shows `config/` and its three files, and no `viewer_state/legacy.rs` |
| `apps/difit-wrapper/docs/testing.md` | The `config` tests cover location, environment rules, repository scope, and modes |
| `docs/review-protocol-roadmap-status.md` | The M6 row records M6b's spec, plan, walkthrough, integrated revision, and evidence, leaving M6a's state as its coordinator records it. The notes replace "remain operational until M6" with the retirement and the migration guidance below, keep the voice override note, and add the Super Wrapper follow-up as a deferred item. |

`apps/difit-wrapper/README.md`, the root `AGENTS.md`, and the public skills
README need no change.

## Preserved surfaces

| Surface | Why it stays | Proof |
| --- | --- | --- |
| `package.json` `diff-review` script, `apps/difit-wrapper/run.sh`, `apps/difit-wrapper/dif` | Entry points people use | Unchanged in `git diff`; `sh -n run.sh`; `sh run.sh --help` |
| `DIFF_REVIEW_REVIEWER` | Exported by `run.sh`, read by the app as the reviewer handle | Unchanged |
| `agent-skills/public-skills/review-protocol/**` | Canonical M1 | Empty `git diff` from base |
| `review-prep`, `review-critique`, `review-respond` folders | Canonical M3 behavior | Empty `git diff`; `pnpm test:review-skills` passes |
| `agent-skills/tests/review-skills/**` | M3 drift, coupling, self-containment, and wiring guards | Empty `git diff`; suite passes |
| `apps/difit-wrapper/tests/decoupling_guard.rs` | App decoupling guard | Empty `git diff`; passes |
| `apps/difit-wrapper/tests/fixtures/review-protocol/**` | Byte copies of M1 fixtures | Empty `git diff`; `diff -r` against M1 prints nothing |
| Prompt and preparing-notice negative assertions | Keep `/diff-review` out of prompts | Unchanged, passing |
| Public skills README voice override note | Valid migration guidance | Unchanged |
| M1 to M4 specs and plans, M3 and M4 walkthroughs | Historical records | Empty `git diff` |
| `ava-review.nvim`, other worktrees, existing `.difit/` directories | Outside scope | Not touched |

## Migration and user guidance

The guidance lives in `apps/difit-wrapper/docs/config.md` (configuration)
and in the roadmap status notes (everything). It says:

1. **Skill commands.** `/diff-review` no longer exists. Use the M3 skill that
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

   `pnpm diff-review` still opens the `dif` viewer, which prompts the M3
   skills itself.

2. **Configuration.** `dif` no longer reads `.difit/dif.config.json`. Until
   you copy your values, it uses the defaults `claude` and `codex`. From the
   worktree that held your settings:

   ```sh
   cat .difit/dif.config.json
   pnpm diff-review config set claude_cmd="<your claude_cmd value>"
   pnpm diff-review config set codex_cmd="<your codex_cmd value>"
   pnpm diff-review config
   ```

   The last command shows the values and the new file path. One `set` now
   covers every worktree of the repository.

3. **Old review files.** Since M4, `dif` has not shown or imported `.difit/`
   transcripts, guides, summaries, or viewed state. After copying anything
   you want to keep, such as walkthrough PDFs under `.difit/pdfs/`, you may
   delete the directory yourself from the worktree root with `rm -rf .difit`.
   Nothing reads it, and the ignore entries keep leftovers out of commits and
   build contexts until you do.

4. **Voice overrides.** Unchanged from M3: copy any `~/.diff-review/` voice
   files once to `${XDG_CONFIG_HOME:-$HOME/.config}/ava-review/`.

5. **Personal agent configuration.** Anything outside the repository that
   invokes `/diff-review`, such as the global Super Wrapper finishing step,
   must switch to `review-prep`. That update is a deferred follow-up (D5).

## Errors

| Condition | Behavior |
| --- | --- |
| Not inside a Git repository | `dif config` fails with the existing error; a launch fails as today |
| Common Git directory cannot be resolved | `dif config` fails with the Git error; the launch already fails at review addressing |
| `XDG_CONFIG_HOME` relative or empty | Ignored; `<HOME>/.config/difit-wrapper` is used |
| Config file missing, unreadable, or unparsable | `list`, `get`, and the launch use the defaults |
| Config directory or file cannot be written | `set` fails with an error naming the path; nothing partial is left at the target |
| Unknown key in `set` | Fails with the existing "unknown config variable" error |
| A legacy `.difit/` directory exists | Ignored completely: no read, no stat, no notice |

## Testing

All code work follows red/green TDD: the failing test first, then the
smallest code that passes. Every test that touches configuration uses an
injected `ConfigEnv` and temporary directories, never the real home.

1. **Config root.** An absolute `XDG_CONFIG_HOME` is used; a relative or
   empty value falls back to `<HOME>/.config`; an unset value falls back; the
   result ends in `difit-wrapper` with normalized spelling.
2. **Repository scope (git-backed).** For a temp repository with an `origin`,
   the config path's key equals `ReviewPaths.repo_key` and is
   `<owner>/<repo>` lowercased. Without `origin`, it is `_local/<slug>-<hash>`,
   and a linked worktree created with `git worktree add` inside the temp
   directory resolves the same file. Inherited `GIT_*` overrides do not change
   the result.
3. **Modes and atomic writes.** `set` creates `difit-wrapper/` and each key
   level at `0700`, writes the file at `0600`, leaves no temporary file, keeps
   unknown keys, and writes 2-space JSON with one trailing newline.
4. **Load semantics.** Missing, unparsable, and partial files load the
   expected defaults. A `set` round trip loads the new value.
5. **Legacy file ignored.** A temp repository whose `.difit/dif.config.json`
   sets `claude_cmd` to a sentinel loads the default `claude` command, and
   `set` leaves that legacy file byte-identical and creates nothing else under
   `.difit/`.
6. **List output.** The rendered list contains the resolved path even when the
   file does not exist, plus both rows.
7. **Launch files.** `a_launch_writes_owner_only_review_state_and_nothing_under_dot_difit`
   keeps passing. `the_config_command_is_the_only_dot_difit_writer` is replaced
   by a test that `dif::config` `set` writes only the XDG file and that the
   repository has no `.difit/` afterwards.
8. **Legacy notice removal.** The legacy module and its tests are deleted;
   the `src/` grep gate in [Verification](#verification-and-finishing) proves
   no `.difit/` path remains. No new test asserts an absence the compiler
   already enforces.
9. **CI skip tests.** `ShouldSkipCi.test.ts` passes with the renamed paths.
10. **Guards.** The decoupling guard, the prompt ban list, the preparing-notice
    assertion, and the review skills suite pass unchanged.

Deleting the skill and its symlinks, relabelling ignore entries, and editing
docs have no red test. Their proof is the verification commands below.

## Implementation plan framing

One plan, `docs/superpowers/plans/2026-12-07-legacy-diff-review-retirement-m6.md`,
with tasks in this order. Each task leaves `cargo test`, the review skills
suite, and the touched TypeScript tests green, and updates its docs in the
same task.

1. **Config relocation.** `src/config/` split, `ConfigEnv`, config root and
   location, secure atomic `set`, launch ordering, the list path line, the
   launch-files test change, and the `config.md`, `integrations.md`,
   `architecture.md`, `testing.md`, and `AGENTS.md` updates.
2. **Legacy notice removal.** Delete `viewer_state/legacy.rs`, trim
   `log_launch_notices`, reword the `runtime.rs` and `llm.rs` comments, and
   update `data-model.md`, `architecture.md`, and `AGENTS.md`.
3. **Skill retirement.** Remove the skill tree and both symlinks.
4. **Repository references.** Relabel both ignore entries, add both formatter
   exclusions, rename the CI test paths, and update the roadmap status with
   the migration guidance and the deferred follow-up.
5. **Final verification sweep** and the finishing sequence.

Tasks 3 and 4 touch no Rust and can run independently of tasks 1 and 2.

## Verification and finishing

Run per task as relevant, and all of them before final review. From
`apps/difit-wrapper`:

```sh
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
pnpm exec vitest run scripts/ci/should-skip-ci/__tests__/ShouldSkipCi.test.ts
pnpm agent-rules:sync --check
pnpm agent-hooks:sync --check
pnpm format
diff -r -x README.md agent-skills/public-skills/review-protocol/fixtures apps/difit-wrapper/tests/fixtures/review-protocol
node_modules/.bin/oxfmt --check --ignore-path .oxfmtignore apps/difit-wrapper/tests/fixtures/review-protocol
printf '%s\n' apps/difit-wrapper/tests/fixtures/review-protocol/paths.json | grep -E -v -f <(grep -E -v '^(#|$)' scripts/format-changed-files/ignore-patterns.txt)
git grep -n -E '\.difit[/"`]' -- apps/difit-wrapper/src
git grep -l "diff-review" -- . ':!docs/superpowers' ':!docs/code-walkthroughs'
git ls-files | grep 'skills/diff-review'
git diff --stat cf5447e1f820e4994422474a5c03fc10b0336a74 -- agent-skills/public-skills/review-protocol agent-skills/public-skills/skills/review-prep agent-skills/public-skills/skills/review-critique agent-skills/public-skills/skills/review-respond agent-skills/tests agent-skills/public-skills/README.md apps/difit-wrapper/tests/decoupling_guard.rs apps/difit-wrapper/tests/fixtures apps/difit-wrapper/run.sh apps/difit-wrapper/dif package.json
git diff --name-status cf5447e1f820e4994422474a5c03fc10b0336a74 -- docs/superpowers docs/code-walkthroughs
```

Expected results:

- Every test, lint, type, and sync check passes. The `ShouldSkipCi` file runs
  30 tests in the `node-shared` project at the base revision and keeps that
  count.
- `pnpm format` leaves no diff on changed files, and the fixture `diff -r`
  prints nothing after it.
- The `oxfmt --check` run over the fixture copies exits `2` with "Expected at
  least one target file. All matched files may have been excluded by ignore
  rules." At the base revision the same command exits `1` and flags
  `paths.json`.
- The `ignore-patterns.txt` filter prints nothing. At the base revision it
  prints the fixture path.
- The `src/` `.difit` grep prints nothing.
- The `diff-review` file list is exactly: `package.json`,
  `apps/difit-wrapper/AGENTS.md`, `apps/difit-wrapper/README.md`,
  `apps/difit-wrapper/dif`, `apps/difit-wrapper/run.sh`,
  `apps/difit-wrapper/docs/config.md`, `apps/difit-wrapper/src/inject/prompt.rs`,
  `apps/difit-wrapper/src/tui/startup/mod.rs`,
  `agent-skills/public-skills/README.md`,
  `agent-skills/tests/review-skills/coupling_rules.py`,
  `agent-skills/tests/review-skills/test_zero_coupling.py`, and
  `docs/review-protocol-roadmap-status.md`. Each match is the launcher, a
  guard, the voice note, or migration guidance.
- `git ls-files | grep 'skills/diff-review'` prints nothing.
- The protected-path `git diff --stat` is empty.
- The `docs/superpowers` and `docs/code-walkthroughs` name-status lists only
  added M6b files: this spec, the plan, and the walkthrough.
- Manual acceptance, with `XDG_CONFIG_HOME` pointed at a temporary directory:
  `pnpm diff-review config set claude_cmd="claude --model opus"`, then
  `pnpm diff-review config` shows the value and the path
  `<tmp>/difit-wrapper/avandarlabs/avandar/dif.config.json`; the file is
  `0600` and its directories `0700`; no `.difit/` appears in the worktree;
  `pnpm diff-review` launches with that command in the LLM pane and prints no
  legacy notice.

Finishing, in order: resolve loose ends; run `/avandar-code-review` across the
branch and fix every finding; run the Super Wrapper final branch review from
base `cf5447e1f820e4994422474a5c03fc10b0336a74`; produce the walkthrough with
an independent `review-prep` walkthrough run (D5) and save its markdown as
`docs/code-walkthroughs/<YYYY-MM-DD>_m6b-legacy-diff-review-retirement.md`,
dated the day it is written, keeping the PDF out of Git; then make local
commits on this branch only when authorized. Never push, merge, open a pull
request, release, touch another worktree, or run a Supabase command. No em
dashes in code, comments, docs, or commit messages.

## Acceptance criteria

- No tracked file remains under `agent-skills/public-skills/skills/diff-review/`,
  and neither `.agents/skills/diff-review` nor `.claude/skills/diff-review` is
  tracked.
- `dif` resolves its config at
  `<config-root>/<repo-key>/dif.config.json` with the M1-style environment
  rule, the M1 repository key, `0700` directories, and an atomic `0600` file,
  and `dif config list` shows that path.
- Linked worktrees of one repository share one config file.
- The `dif` binary has no code path that reads, stats, writes, or names the
  repository's `.difit/`, and launches print no legacy notice.
- Both `.difit` ignore entries remain with their guard comments; both
  formatter lists exclude the app's fixture copies; the CI skip tests use
  `review-prep` paths.
- Active app docs and the roadmap status describe the new behavior and the
  migration path; historical records are unchanged.
- `pnpm diff-review`, `run.sh`, the `dif` wrapper, `DIFF_REVIEW_REVIEWER`, the
  M1 package, the three M3 skills, their guards, the app's decoupling guard,
  and the fixture copies are unchanged and their suites pass.
- Nothing in `ava-review.nvim`, another worktree, or any existing `.difit/`
  directory changed.

## Known gaps, risks, and follow-ups

- **Settings fall back to defaults until migrated.** A user who never runs
  the migration commands gets `claude` and `codex`. The defaults are
  functional, and the docs name the fix.
- **Per-worktree settings collapse into one.** Worktrees that held different
  values now share whatever was set last. This is the intended scope change.
- **Same `owner/repo` on different hosts share a file.** M1 omits the host by
  design.
- **An unparsable config file is replaced on `set`.** This keeps today's
  behavior; changing it is out of scope.
- **`/diff-review` from habit finds nothing.** The M3 skill descriptions cover
  the same requests, and the migration table maps each old mode.
- **Leftover `.difit/` directories persist.** By design, nothing deletes them.
  The ignore entries keep them out of commits and build contexts.
- **Ignored files inside the deleted skill folder.** A checkout with
  `__pycache__/` under the old skill folder keeps that untracked directory on
  disk. It holds no `SKILL.md`, so no agent loads it and the symlink script
  never links it.
- **Deferred follow-up outside this repository (D5).** The global Super
  Wrapper finishing step runs `/diff-review` in Initial mode to produce code
  walkthroughs. Once this branch lands, that step finds no skill and skips
  itself, so finishing runs stop producing walkthroughs until the step points
  at `review-prep`. This branch produces its own walkthrough with
  `review-prep` instead. The roadmap status records the follow-up.
