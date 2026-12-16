# Tool-Agnostic Review Skills Split (Milestone 3 Design)

## Intent

Split the legacy `/diff-review` skill into three independent public skills.
Each one reads and writes only the Milestone 1 review protocol under
`$XDG_STATE_HOME/ava-review/`:

| Skill | Voice | Owns |
| --- | --- | --- |
| `review-prep` | Author | Diff guide, summary, manual test plan, explainer threads, default and standalone walkthrough with its compact PDF, guide and viewed-file management, summary reprint, and cleanup of stale branch directories |
| `review-critique` | Reviewer | Critique of a local diff or a pull request, recorded as `finding` threads with severities |
| `review-respond` | Engineer | Answers to open human comments: fixes under the M1 Git policy, replies, thread state, and a viewed-state refresh |

Each skill installs on its own with `npx skills add` and carries a
byte-identical vendored copy of the M1 helper. None of them knows about any
viewer, a viewer's ports or sockets, viewer-private state, or the forge's
comment APIs. The legacy skill and its symlinks stay in place, unchanged,
until M6 retires them.

## Roadmap context

| Milestone | Scope |
| --- | --- |
| M1 | Canonical XDG layout, versioned schemas, lockfile contract, commit policy, fixtures, and `review_store.py` under `agent-skills/public-skills/review-protocol/`. Done. |
| M2 | Lift-and-shift of the viewer TUI into `apps/difit-wrapper`. Done. |
| **M3 (this spec)** | Three tool-agnostic public skills (`review-prep`, `review-critique`, `review-respond`), with drift, coupling, and script tests and CI wiring. |
| M4 | Adapt `apps/difit-wrapper` to the M1 layout and the M3 skills. |
| M5 | Adapt `ava-review.nvim` to the M1 layout and the M3 skills. |
| M6 | Retire legacy `/diff-review` and clean up the legacy artifact directory. |

## Decisions

The approach and every decision below were proposed during brainstorming and
approved upstream before this spec was drafted.

| ID | Decision | Choice |
| --- | --- | --- |
| Approach | Packaging | Three sibling self-contained skill folders. Each vendors the M1 helper and its own copies of shared prose. Cross-folder tests live outside the three folders. The legacy skill is untouched. |
| D1 | Names | `review-prep`, `review-critique`, `review-respond` |
| D2 | Explainer threads | Kept in `review-prep`'s default Prepare mode. `list-changed-units.py` reads `threads.json` anchors. |
| D3 | Cross-folder tests and sync tool | `agent-skills/tests/review-skills/`, internal and outside the public package |
| D4 | Shared prose rules | `contracts/prose.md` is byte-identical in all three folders and drift-tested. `review-prep`'s copy is the sync source. |
| D5 | `guide.md` and viewed state | `guide.md` is a static, deterministic rendering of `guide.json` only, with no thread counts or status columns. Viewed and remaining counts are computed on demand from `viewed.json`. |
| D6 | Critique output | Finding threads plus a chat report only. No guide, summary, test plan, or walkthrough. |
| D7 | PR critique comparison | Temporary `review/pr-<n>` worktree (or the user's own worktree convention), base fetched, comparison `origin/<baseRefName>`, reported explicitly |
| D8 | Thread state in respond | Threads stay `open` by default. `resolved` is set only when the caller or the thread's latest human message explicitly asks. |
| D9 | Guide drift after fixes | Respond runs `viewed refresh`, and `guide check-coverage` when `guide.json` exists. It reports drift but never writes guide files. |
| D10 | Coupling scope | The mandated denylist, plus sibling skill names, `diff-review`, `review-protocol`, and links that escape the folder. Link closure is required, and each folder must pass its own tests when copied alone. |
| D11 | Personal style overrides | `${XDG_CONFIG_HOME:-$HOME/.config}/ava-review/<file>.md`, with no fallback to the legacy path |
| D12 | CI | A dedicated `review-skills` job on Python 3.10 that does not depend on `check-skip` |
| D13 | Repo instructions | `AGENTS.md` and `CLAUDE.md` keep pointing at legacy `/diff-review` until M6 |
| D14 | Cleanup | On an explicit request: dry-run, report, then `--apply` in the same turn. `--include-detached` only on request. No rename of stale branch directories. |

Approved defaults: the vendored path layout, subprocess-only helper access,
`save-artifact.py`, the adapted `render-pdf.py`, self-identified agent
authorship, the severity rubric, dedupe on re-runs, the retired and carried
script lists, generated-group files marked `VIEWED` when the guide is first
written, and symlink wiring that mirrors the existing public skills. Each is
specified in the sections below.

## Goals

- Three skills, each installable alone and each fully usable with nothing
  else installed except Python 3.10+, Git, and the tools its own
  prerequisites name.
- Each skill writes only the canonical protocol files through the vendored
  helper or its own scripts. Every write follows the M1 directory modes,
  file modes, atomic writes, and lock rules.
- One voice per skill, so reviewer findings, engineer replies, and author
  explanations never share a skill's instructions.
- Automated tests prove these properties:
  - the vendored helper never drifts from the canonical M1 helper;
  - the shared prose copies never drift from each other;
  - no folder couples to a viewer, the legacy skill, or a sibling;
  - every relative link and script path resolves inside its own folder;
  - every skill script function behaves as specified.
- The suite runs in CI on every pull request, including markdown-only edits.

## Non-goals

- No change to `agent-skills/public-skills/skills/diff-review/`, its
  description, or its four symlinks.
- No change to `agent-skills/public-skills/review-protocol/`. If M3 finds a
  helper defect, the fix lands in the canonical helper as a separate change
  and is then synced into the three skills.
- No change to `apps/difit-wrapper/`, to `ava-review.nvim`, or to any other
  worktree.
- No viewer integration, no live push into an open viewer, and no reading of
  viewer-private state. These belong to M4 and M5.
- No remote forge writes of any kind: no PR comments, reviews, reactions, or
  viewed-state sync. Reading pull request metadata is allowed.
- No change to `AGENTS.md`, `CLAUDE.md`, `skills-lock.json`, or
  `scripts/ci/should-skip-ci/`.
- No Windows support. The M1 helper imports `termios`, so the skills are
  POSIX-only (macOS and Linux).

## Package layout

```text
agent-skills/public-skills/skills/
├── review-prep/
│   ├── SKILL.md
│   ├── modes/
│   │   ├── prepare.md            # default mode
│   │   ├── walkthrough.md        # standalone and regeneration
│   │   ├── guide.md              # guide management and viewed files
│   │   ├── summary.md            # summary reprint
│   │   └── cleanup.md            # stale branch directories
│   ├── contracts/
│   │   ├── artifacts.md          # review directory, comparison, artifact table, writes
│   │   ├── guide.md              # guide.json rules, guide.md derivation, viewed rules, summary, test plan
│   │   ├── explainers.md         # explainer thread contract and coverage
│   │   ├── reporting.md          # chat reports
│   │   └── prose.md              # shared copy (sync source)
│   ├── walkthrough/              # 13 files adapted from legacy walkthrough/
│   ├── references/
│   │   ├── pipeline-explanation.md
│   │   ├── screenshot-examples.md
│   │   └── screenshot-examples/  # 8 PNGs, copied verbatim
│   └── scripts/
│       ├── review_store.py       # vendored M1 helper entry point
│       ├── review_store_lib/     # vendored M1 helper package (9 files)
│       ├── save-artifact.py
│       ├── render-guide.py
│       ├── review-summary.py
│       ├── render-pdf.py
│       ├── list-changed-units.py
│       ├── blast-radius.py
│       ├── mark-glossary-terms.py
│       └── tests/
│           ├── __init__.py
│           └── test_*.py         # one file per script above, except the helper
├── review-critique/
│   ├── SKILL.md
│   ├── contracts/
│   │   ├── findings.md           # finding thread contract, severity rubric, dedupe, body by kind
│   │   └── prose.md              # shared copy
│   ├── references/
│   │   └── review-comment-style.md
│   └── scripts/
│       ├── review_store.py
│       ├── review_store_lib/
│       ├── get-pr-info.py
│       └── tests/
│           ├── __init__.py
│           └── test_get_pr_info.py
└── review-respond/
    ├── SKILL.md
    ├── contracts/
    │   ├── threads.md            # discovery, classification, replies, thread state
    │   ├── git-policy.md         # M1 commit and staging policy as procedure
    │   └── prose.md              # shared copy
    ├── references/
    │   └── reply-style.md
    └── scripts/
        ├── review_store.py
        └── review_store_lib/

agent-skills/tests/review-skills/     # internal, not installed, no SKILL.md
├── run-tests.sh
├── sync_review_skills.py
├── coupling_rules.py
├── test_vendored_helper_drift.py
├── test_shared_prose_drift.py
├── test_zero_coupling.py
├── test_skill_self_containment.py
└── test_wiring.py
```

`review-respond` has no scripts of its own beyond the vendored helper. Its
behavior is procedure in markdown, and the helper's behavior is covered by the
canonical M1 suite plus the drift test.

## Shared foundations

These rules apply to all three skills. Each skill restates the rules it uses
in its own files, because no skill may link outside its folder.

### Vendored protocol helper

- **Files:** `scripts/review_store.py` and every `*.py` file under
  `scripts/review_store_lib/`, at the same relative paths as the canonical
  `agent-skills/public-skills/review-protocol/tools/review_store.py` and
  `tools/review_store_lib/`. The file set must match exactly, with each file
  byte-identical to the canonical one and `__pycache__/` ignored. The
  helper's own `tests/` folder is not vendored.
- **Access:** skill scripts and skill instructions use the helper only as a
  subprocess through its JSON CLI. They run it as
  `python3 <skill-dir>/scripts/review_store.py ...` from instructions, or as
  `[sys.executable, str(Path(__file__).with_name("review_store.py")), ...]`
  from a sibling script. Nothing imports `review_store_lib`. The helper's
  module layout is its own business, and the drift test is the only thing
  that knows it.
- **Updates:** `python3 agent-skills/tests/review-skills/sync_review_skills.py`
  copies the canonical helper into all three skills, preserving file modes and
  deleting vendored files that no longer exist upstream. The drift test fails
  with that command in its message whenever any copy differs.

### Resolving the review

1. Each skill accepts an optional comparison argument: `.`, `working`,
   `staged`, or a base ref. In `review-prep`, a first argument of
   `walkthrough`, `guide`, `summary`, or `cleanup` names the mode, and the
   comparison, if any, follows it.
2. Run `review_store.py [--repo <path>] [--comparison <c>] resolve-dir` once.
   When no comparison was given, the helper applies the M1 default order
   (`develop`, `origin/develop`, `main`, `origin/main`, then the literal
   `main`).
3. Use the returned `comparison` explicitly in every later helper call, script
   call, and Git command in the run, and the returned `reviewDir` and
   `pdfName` as the only artifact locations. Never build a review path by hand.

### Comparison semantics

Diffs follow M1 SPEC section 1.4 exactly:

| Comparison | Diff |
| --- | --- |
| `.` | `git diff HEAD` plus untracked files |
| `working` | `git diff` plus untracked files |
| `staged` | `git diff --staged` |
| `<base-ref>` | `git diff <base-ref>...HEAD` |

### Agent identity and message authorship

- Every message a skill writes uses `authorRole: "agent"` and an `author` set
  to the running agent's own lowercase product name (`claude`, `codex`,
  `gemini`, `cursor`, ...), or `agent` when the agent cannot tell.
- Skills never write a message with `authorRole: "human"` and never edit or
  delete an existing message or thread. The helper offers no edit or delete
  operation, and the skills add none.
- Thread and message IDs are always generated by the helper. Skills never
  supply `id` or `messageId`.

### Thread anchors

- **`line` and `range`:** anchor on lines that are part of the diff, so every
  viewer can show the thread.
  - `side: "RIGHT"` for added or modified lines; `side: "LEFT"` only for a
    removed line.
  - `snapshot` holds the exact anchored source lines on that side.
  - `commit` is the full `git rev-parse HEAD` OID for a base-ref comparison,
    and `null` for `.`, `working`, and `staged`, whose line numbers come from
    the working tree or the index rather than a commit.
- **`file`:** for a concern about a whole file.
- **`diff`:** for a concern about the change as a whole that has no line.

### Shared prose rules copy

`contracts/prose.md` carries the legacy prose rules (writing for a reader new
to this code, and factual prose) in all three folders. The three copies are
byte-identical. Because the same bytes must resolve in every folder, the file
links to no other file. Its own same-file anchor links, such as its contents
list, stay. The other changes:

- legacy links to the voice files become plain text ("this skill's voice
  reference");
- the legacy link to the glossary becomes "a walkthrough's glossary
  appendix";
- the opening list of artifacts names every walkthrough, explainer thread,
  finding, reply, and chat report.

Every other sentence and table carries over unchanged.

### Personal style overrides

- `review-critique` reads
  `${XDG_CONFIG_HOME:-$HOME/.config}/ava-review/review-comment-style.md`, and
  `review-respond` reads `${XDG_CONFIG_HOME:-$HOME/.config}/ava-review/reply-style.md`.
- When `XDG_CONFIG_HOME` is set but not absolute, the skills use
  `$HOME/.config`.
- An override, when present, wins on any conflict with the bundled voice
  reference. Neither skill reads any other override location.

### Prerequisites

| Skill | Required | Optional |
| --- | --- | --- |
| All | `python3` 3.10 or later, `git` | None |
| `review-prep` PDF work (Walkthrough mode, and Prepare when the walkthrough or its PDF is missing) | `markdown-to-pdf` on `PATH` | Browser automation for captures |
| `review-critique` PR target | `git` access to `origin` | `gh`. Without it, `get-pr-info.py` falls back to the GitHub REST API, and a private repository then needs `GITHUB_TOKEN` or `GH_TOKEN`. |

When a required tool is missing, the skill stops before writing anything and
prints the exact remediation.

## Skill 1: `review-prep`

### Trigger description

```yaml
name: review-prep
description: Use when preparing a branch or working-tree diff for code review, including writing the diff guide, summary, manual test plan, explainer threads, or an as-built walkthrough with a compact PDF, managing the guide and viewed files, reprinting the review summary, or pruning review state left by deleted branches. Writes only tool-agnostic review files under the XDG state directory.
```

### Mode selection

| Request or state | Mode |
| --- | --- |
| Explicit cleanup request | Cleanup |
| Explicit summary reprint | Summary |
| Explicit walkthrough request, including `walkthrough` as the first argument | Walkthrough |
| Mark or unmark files or groups viewed, regenerate the guide, or report viewed state | Guide |
| Anything else | Prepare |

`SKILL.md` holds mode selection, a file map, and a per-mode reading table in
the legacy style. The table lists every file a mode must read in full before
acting.

### Prepare (default)

1. Resolve the review. Read whatever already exists in `reviewDir`:
   `guide.json`, `threads.json` (through `threads list`), `summary.md`,
   `test-plan.md`, and `walkthrough.md`.
2. **Decide what is stale.**
   - **The guide is current** when `guide.json` exists and
     `guide check-coverage <reviewDir>/guide.json` passes. A current guide
     skips step 4, and step 5 then writes only files that are absent.
   - **Units are uncovered** when
     `list-changed-units.py <comparison> --threads <reviewDir>/threads.json`
     lists any core unit.
   - When the guide is current, `walkthrough.md` exists, and no core unit is
     uncovered, the review is current. Rewrite nothing: if `pdfs/<pdfName>`
     is missing, render it with `render-pdf.py`, then send the navigation
     summary and stop.
3. Inspect the diff for the comparison.
4. **Write the guide.** Write `guide.json` through `save-artifact.py`, which
   also writes `guide.md`.
   - Reuse existing groups and their numbers, and append genuinely new groups
     with the next unused number.
   - When no `guide.json` existed before this step, mark every file in the
     generated group `VIEWED` through `viewed set`, skipping any file that
     already has a `viewed.json` entry.
5. **Write the summary and test plan.** Write `summary.md` and `test-plan.md`
   through `save-artifact.py` when they are absent. When they exist, rewrite
   either one only when the regenerated guide shows its content is stale.
6. **Write the walkthrough when missing.** When `walkthrough.md` does not
   exist, run Walkthrough mode steps 2 to 12, which end by rendering the PDF.
   When it exists, leave it untouched and render `pdfs/<pdfName>` only if the
   PDF is missing. When the guide was regenerated because the diff changed,
   say in one line that the walkthrough may be stale and that an explicit
   walkthrough request regenerates it.
7. **Write explainer threads** per
   [Explainer threads](#explainer-threads), appending only threads for core
   units that are still uncovered.
8. **Report.** Send the output of `review-summary.py`. When this run wrote the
   walkthrough, follow it with the walkthrough report from Walkthrough mode
   step 13.

Prepare never edits source files, commits, pushes, or answers human comments.
When `review-summary.py` reports threads awaiting an agent response, the
report says so in one line, as a separate step for whoever responds.

### Walkthrough

Walkthrough mode is selected only by an explicit request, and it is the only
mode that changes an existing `walkthrough.md`. It carries over legacy
`modes/walkthrough.md` steps 1 to 13 and its three closing sections (review
passes, dispatching a pass, applying the clarity pass), with these changes:

- **Standalone:** step 1 no longer requires a guide. A walkthrough can be the
  first artifact written for a comparison, as M1 allows. Prepare runs steps 2
  to 12 when no walkthrough exists. Walkthrough mode runs all 13 steps.
- **Inputs (step 2):** `guide.json`, the threads, `summary.md`,
  `test-plan.md`, and an existing `walkthrough.md` are optional orientation
  inputs. None is required, authoritative, or cited.
- **Locations:**

  | Legacy location | M3 location |
  | --- | --- |
  | `.difit/<stem>-walkthrough.md` | `<reviewDir>/walkthrough.md`, written through `save-artifact.py` |
  | `.difit/<stem>-walkthrough-assets/` | `<reviewDir>/walkthrough-assets/`, created by `save-artifact.py --assets-dir` and linked as `walkthrough-assets/<name>.png` |
  | `.difit/pdfs/<stem>-walkthrough.pdf` | `<reviewDir>/pdfs/<pdfName>`, rendered by `render-pdf.py --comparison <comparison>` |

- **Report (step 13):** the closing table names the absolute
  `<reviewDir>/walkthrough.md` and `<reviewDir>/pdfs/<pdfName>`.
- **Section numbers:** when the walkthrough is regenerated, each section keeps
  its number where its content still fits, because explainer threads cite
  those numbers. Step 13 lists any explainer thread, by thread ID, whose cited
  section moved.
- **Review passes:** the four passes (background context, clarity, content
  review, style check) still run in that order, each in a fresh subagent,
  exactly as in legacy. The skill defines its own subagent roles.

The 13 `walkthrough/` files carry over with only these substitutions:

- every legacy artifact location above becomes the M3 location;
- every link to `../contracts/transcript.md#explainer-threads` becomes
  `../contracts/explainers.md#explainer-threads`, and the link to
  `../SKILL.md#artifact-names` points at `../contracts/artifacts.md`;
- the headings that carried files link to keep their exact text, so every
  anchor still resolves. These are the `prose.md` sections "Writing for a
  reader new to this code" and "Factual prose", the `modes/walkthrough.md`
  sections "Review passes" and "Applying the clarity pass", and the
  `SKILL.md` section "When a walkthrough is written";
- "transcript" becomes "the review threads";
- `/diff-review walkthrough` becomes "an explicit walkthrough request";
- every mention of the legacy artifact directory as something the
  walkthrough must not cite becomes the review directory. This covers the
  "stands alone" rule in `structure.md`, the defect rule in
  `pass-content-review.md`, and style check 9 in `pass-style-check.md`.

All other rules, checks, and wording carry over verbatim.

### Guide management

1. Resolve the review. When `guide.json` is absent, run Prepare steps 3 to 5
   and skip the walkthrough and explainer threads.
2. **Apply the request** through the helper:
   - mark a file viewed: `viewed set <path> VIEWED`;
   - mark a group viewed: the same command for each file in the group;
   - unmark: `viewed set <path> UNVIEWED`.
3. Run `viewed refresh`.
4. When `guide check-coverage` fails, regenerate `guide.json` through
   `save-artifact.py`, preserving group numbers.
5. Rewrite `summary.md` or `test-plan.md` only when stale. Never touch the
   walkthrough.
6. Report in one or two lines:
   - viewed files out of reviewable files;
   - fully viewed groups;
   - files changed since they were viewed (`DISMISSED`).

   Reviewable files are those outside the generated group. Do not paste the
   guide.

Guide mode never edits source files, commits, or writes threads.

### Summary reprint

Summary mode is explicit-only and read-only. It runs `review-summary.py`
and outputs only its block. Exit code 3 (no prepared review) becomes a
one-line report that offers Prepare. Summary mode writes nothing: no
artifacts, no `viewed.json`, no threads, no source files.

### Cleanup

1. Run `review_store.py cleanup` (a dry run) and read `stale`.
2. **When the request was explicit,** run `review_store.py cleanup --apply` in
   the same turn. The explicit request is the authorization. Add
   `--include-detached` only when the request asks for detached-`HEAD`
   directories.
3. Report the `repoBucket` and every removed directory, or report that
   nothing was stale.

Cleanup acts only inside the current repository's bucket, through the helper.
The helper always skips dot-prefixed viewer-private directories. The legacy
rename of a stale stem to the current branch is dropped, because M1 keys
directories by a branch hash and the helper has no rename.

### Artifact contracts

| File | Writer | Contract |
| --- | --- | --- |
| `guide.json` | `save-artifact.py guide.json` | M1 schema. `comparison` equals the resolved comparison, and `generatedAt` is stamped by the script. Groups follow the array's review order, and `n` is a stable identity preserved for the life of the review. One final group carries `kind: "generated"`, the name `Generated: review not required`, and every generated or non-reviewable file. The paths partition the diff exactly. |
| `guide.md` | `save-artifact.py`, derived from `guide.json` through `render-guide.py` | Never written directly. Format below. |
| `summary.md` | `save-artifact.py summary.md` | One to three lines, each starting with `- `, and nothing else. Each bullet is one high-level sentence, with no file inventories or test steps. |
| `test-plan.md` | `save-artifact.py test-plan.md` | A numbered list of concrete manual steps with exact paths, clicks, and commands. Commands go in fenced blocks, and literals to copy go in isolated blocks. At least one line matches `^\d+\. `. |
| `walkthrough.md` | `save-artifact.py walkthrough.md` | The legacy walkthrough contract. The first non-blank line starts with `# `. |
| `walkthrough-assets/` | The capture tool, into the directory `save-artifact.py --assets-dir` prints | Linked relatively from `walkthrough.md` |
| `pdfs/<pdfName>` | `render-pdf.py` | `markdown-to-pdf --compact` output, replaced atomically |
| `threads.json` | The helper (`threads create`) | This skill writes explainer threads only |
| `viewed.json` | The helper (`viewed set`, `viewed refresh`) | M1 three-state model |

`guide.md` is rendered deterministically from `guide.json` and the branch
name:

```markdown
# Diff guide: <branch> vs <comparison>

_<file-count> files · <group-count> groups · generated <generatedAt>_

## Group <n>. <name>

_<kind>_ · <ticket>

<orient>

| File | Note |
| --- | --- |
| `<path>` | <tag> |
```

- The ` · <ticket>` part is omitted when `ticket` is null, and the orient
  paragraph is omitted when `orient` is empty.
- Pipes in table cells are escaped as `\|`.
- The output ends with exactly one newline.
- There are no thread counts or status columns. Viewers compute those live,
  and any snapshot would go stale the moment another skill or a viewer writes
  threads or viewed state.

### Explainer threads

`contracts/explainers.md` carries legacy "Explainer threads" from
`contracts/transcript.md` with these changes:

- **Coverage:**
  - List units with `list-changed-units.py <comparison>`.
  - Sort them into core or exempt with the legacy rules.
  - Write one thread per core unit, anchored on its declaration line when
    that line is in the diff and otherwise on the unit's first changed line.
    Adjacent units in one file that share one explanation get one `range`
    thread from the first unit's declaration line to the last one's.
  - Re-run with `--threads <reviewDir>/threads.json` and confirm that every
    unit still listed is exempt.
- **Shape:** each thread is created with `threads create --input <file>`, a
  JSON array batch written to a scratch file outside the repository. Each item
  carries:
  - `category: "explainer"` and no `severity`;
  - an anchor per [Thread anchors](#thread-anchors);
  - the agent's `author`, `authorRole: "agent"`, and the `body`.
- **Voice:** the author explaining their own diff. Never a question to the
  reader, and no narration of the attached lines. Two to four sentences
  usually, with a worked example for an invariant or an algorithm. The body
  follows `prose.md` and the explainer non-negotiables, which
  `explainers.md` carries as its own copy:
  - no em dashes;
  - proper casing;
  - identifiers in backticks;
  - no labels or headers;
  - no restated code;
  - one concern per thread.
- **Walkthrough citations:** explainers may cite walkthrough sections by
  number and heading. The walkthrough never cites the threads. When a thread
  shows a claim in a walkthrough written by this run to be wrong, correct the
  walkthrough, re-run `mark-glossary-terms.py` and `render-pdf.py`, and cite
  the corrected section. When the walkthrough predates the run, describe the
  code as it is and name the discrepancy in the chat report.
- **Rounds:** a later Prepare run only appends threads for core units that
  are still uncovered. It never replaces, edits, or deletes earlier threads.

### Scripts

All scripts are Python 3.10-compatible, stdlib only, and print `-h`/`--help`
to stdout with exit 0. They send errors with a remediation line to stderr.
They use exit 0 for success, 1 for a validation or runtime error, and 2 for a
usage error, unless noted otherwise.

| Script | Origin | Behavior | Tests (`scripts/tests/`) |
| --- | --- | --- | --- |
| `review_store.py`, `review_store_lib/` | M1, vendored | Canonical helper | Canonical M1 suite, plus the drift test |
| `save-artifact.py` | New | See [save-artifact.py](#save-artifactpy) | `test_save_artifact.py` |
| `render-guide.py` | New | `render_guide_markdown(guide, branch) -> str`. The CLI `render-guide.py <guide.json> --branch <name>` prints the markdown. | `test_render_guide.py` |
| `review-summary.py` | New | See [review-summary.py](#review-summarypy) | `test_review_summary.py` |
| `render-pdf.py` | Legacy, adapted | See [render-pdf.py](#render-pdfpy) | `test_render_pdf.py`, adapted from legacy |
| `list-changed-units.py` | Legacy, adapted | `--threads <threads.json>` replaces `--transcript`, and a missing threads file means no threads. A unit counts as covered only by a thread with `category == "explainer"` whose `line` or `range` anchor names the unit's file and overlaps the unit's lines on the anchor's side (`RIGHT` uses new lines, `LEFT` uses old lines). `file` and `diff` anchors cover nothing. The default base follows the M1 four-step order, and docstrings describe the review protocol's comparison semantics. | `test_list_changed_units.py`, adapted, with new `--threads` cases |
| `blast-radius.py` | Legacy, verbatim | Loads `list-changed-units.py` by file name from its own folder | `test_blast_radius.py`, copied |
| `mark-glossary-terms.py` | Legacy, verbatim | Unchanged | `test_mark_glossary_terms.py`, copied |

Required test cases for the smaller scripts:

- **`render-guide.py`:**
  - golden output for a multi-group guide;
  - a null and a non-null `ticket`;
  - an empty `orient`;
  - pipe escaping in names and tags;
  - group order following the array rather than `n`;
  - exactly one trailing newline.
- **`list-changed-units.py`:**
  - the existing parser cases;
  - `--threads` coverage by `RIGHT` and `LEFT` `line` and `range` anchors;
  - no coverage from `file` or `diff` anchors, or from `finding` and
    `comment` threads;
  - a missing threads file;
  - the M1 default-base order.
- **`blast-radius.py` and `mark-glossary-terms.py`:** the copied legacy tests,
  unchanged apart from their new location.

#### save-artifact.py

```text
python3 <skill-dir>/scripts/save-artifact.py [--repo <path>] --comparison <c> <artifact> <source-path | ->
python3 <skill-dir>/scripts/save-artifact.py [--repo <path>] --comparison <c> --assets-dir
```

- `<artifact>` is one of `guide.json`, `summary.md`, `test-plan.md`, or
  `walkthrough.md`. A request for `guide.md` is refused with exit 2, because
  `guide.md` is only ever derived.
- The script resolves `reviewDir` through the helper's `resolve-dir`. It
  creates every missing directory between the XDG state root and `reviewDir`
  with mode `0700`.
- **For `guide.json`, before installing anything:**
  1. Parse the source.
  2. Refuse a `comparison` that differs from the resolved one.
  3. Stamp `generatedAt` with the current UTC time (`Z`).
  4. Run the helper's `validate guide` on a staged copy.
  5. Run `guide check-coverage` on the staged copy.

  Any failure writes nothing and relays the helper's diagnostics, including
  the `missing` and `extra` lists. On success the script writes `guide.json`,
  then `guide.md` rendered by `render-guide.py` with the `branch` that
  `resolve-dir` returned.
- Markdown artifacts are checked against the structural rules in the
  artifact table.
- Every file is written atomically, the way M1 storage writes:
  1. Write a unique sibling `.<name>.<pid>.<hex>.tmp` file with mode `0600`.
  2. `fsync` it.
  3. Replace the target with `os.replace`.
  4. `fsync` the parent directory, best effort.
- No temporary file survives, including after a failure.
- On success, stdout is `{"written": [<absolute paths>]}`.
- `--assets-dir` creates `<reviewDir>/walkthrough-assets/` with mode `0700`
  and prints its absolute path.

Required test cases:

- directory and file modes;
- validation, coverage, and comparison failures, each leaving no files and no
  temporary files;
- `generatedAt` stamping;
- `guide.md` written in lockstep with `guide.json`;
- direct `guide.md` refused;
- the `summary.md` bullet limit;
- the `test-plan.md` numbered-step rule;
- the walkthrough H1 rule;
- stdin source;
- `--assets-dir`.

Tests run in temporary Git repositories with a temporary `XDG_STATE_HOME`.

#### review-summary.py

```text
python3 <skill-dir>/scripts/review-summary.py [--repo <path>] --comparison <c>
```

Reads `guide.json`, threads (`threads list`), and viewed state (`viewed list`)
through the helper and prints the navigation block below. It writes nothing:
a `VIEWED` entry whose `contentHash` no longer matches disk is shown as
changed by hashing in memory, never by running `viewed refresh`. With no
`guide.json` it prints one line saying no review is prepared and exits 3.

```text
┌─ REVIEW · <branch> vs <comparison> ─────────────────────┐
│  <t> threads (<o> open, <a> awaiting agent) · <f> files │
│  <v>/<r> reviewable files viewed                        │
└─────────────────────────────────────────────────────────┘

**GROUP 1: <name>**  *(<orient>)*
  ├─ `<path>`  [<n> threads] · <tag> ✅
  └─ `<path>`  [<n> threads] · <tag> ⚠️

**GENERATED:** <k> files, review not required

→ Review files: <reviewDir>
```

- "Awaiting agent" counts open threads whose last message is human.
- A file's thread count covers threads anchored to it by `line`, `range`, or
  `file`.
- `✅` marks a file viewed with matching content, `⚠️` marks a file changed
  since it was viewed (`DISMISSED`, or a hash mismatch), and an unviewed file
  has no mark.
- When the per-file roster would exceed 30 lines in total, the script prints
  one line per group instead: file count, thread count, and viewed count.

Required test cases:

- no guide (exit 3);
- counts by state and by open human threads;
- in-memory change detection, asserting that `viewed.json` bytes are
  unchanged;
- generated group collapse;
- the 30-line collapse;
- the final review-directory line.

#### render-pdf.py

```text
python3 <skill-dir>/scripts/render-pdf.py [--repo <path>] [--comparison <c>]
```

1. Resolve `reviewDir` and `pdfName` through the helper.
2. Require `<reviewDir>/walkthrough.md`.
3. Create `<reviewDir>/pdfs/` with mode `0700`.
4. Run `markdown-to-pdf <md> --out <staged> --compact` in a staging directory
   inside `pdfs/`.
5. Replace `<reviewDir>/pdfs/<pdfName>` atomically, with mode `0600`.
6. Print its absolute path.

The script accepts no positional path, no output path, and no converter flags,
so no caller can invent a PDF location. The legacy interactive path prompt is
removed.

Required test cases, with a fake converter on `PATH`:

- success;
- missing converter (exit 1 with remediation);
- missing `walkthrough.md` (exit 1);
- converter failure, leaving the previous PDF intact;
- unknown flag (exit 2);
- help (exit 0).

### Boundaries

`review-prep` never edits source files, commits, pushes, merges, answers or
resolves human comments, or writes `finding` threads.

## Skill 2: `review-critique`

### Trigger description

```yaml
name: review-critique
description: Use when asked to critique a pull request or a local diff as the reviewer, reading the change against the project's own rules and recording each finding, with a severity, as a local review thread. Never edits the code and never posts to the forge.
```

### Targets

| Request | Target | Comparison |
| --- | --- | --- |
| A PR number or URL | The PR head in a review worktree | `origin/<baseRefName>` |
| A local diff, with or without a comparison argument | The current worktree | The argument, or the helper's default |

### Workflow

1. **PR target only:**
   1. Run `python3 <skill-dir>/scripts/get-pr-info.py <number>` and read the
      title, body, `baseRefName`, and `headRefName` before fetching code.
   2. Run `git fetch origin pull/<n>/head`. Follow the user's documented
      worktree convention when one exists.
   3. Otherwise, when `review/pr-<n>` does not exist, run
      `git worktree add <parent-of-repo-root>/<repo-dir-name>-review-pr-<n> -b review/pr-<n> FETCH_HEAD`.
      When it exists with a clean worktree, fast-forward it with
      `git -C <worktree> merge --ff-only FETCH_HEAD`. When it exists and
      cannot fast-forward, or its worktree is dirty, stop and report. Never
      reset or force-move a branch.
   4. Run `git fetch origin <baseRefName>`. The comparison is
      `origin/<baseRefName>`, and every helper call passes `--repo <worktree>`.
   5. Leave the worktree and branch in place after the review, and report
      their path and name. Removing the branch later lets cleanup prune its
      review directory.
2. Resolve the review.
3. **Load the review rules:** the target repository's project instructions,
   contributing guidance, lint configuration, and any code-review skills
   that apply. The skill defines the workflow, not the project's rules. Also
   read `references/review-comment-style.md` and the personal override when
   one exists.
4. Read the full diff for the comparison and the code it calls into. Check
   correctness, edge cases, architecture, data modeling, documented
   conventions, and useful nits.
5. **Dedupe:** run `threads list --category finding`. Drop any candidate that
   an existing finding thread, open or resolved, already raises:
   - same file with overlapping lines and the same problem; or
   - a `diff` or `file` anchor with the same problem.

   Never reopen, reply to, or edit an existing thread.
6. Create the remaining findings in one `threads create --input <file>` batch
   per [Finding threads](#finding-threads).
7. Send the critique report.

### Finding threads

`contracts/findings.md` defines this item shape for `threads create`:

```json
{
  "anchor": {
    "kind": "range",
    "file": "src/lib/parser.ts",
    "side": "RIGHT",
    "start": 42,
    "end": 48,
    "commit": "194f6de1e0a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6",
    "snapshot": "export function parseRow(input: string) {\n  return input.trim();\n}"
  },
  "category": "finding",
  "severity": "high",
  "author": "claude",
  "authorRole": "agent",
  "body": "`parseRow` trusts the length prefix, so a crafted row allocates unbounded memory. Cap it at 64 KiB and reject longer rows with a parse error."
}
```

Every finding carries a non-null severity from this rubric:

| Severity | Use when |
| --- | --- |
| `critical` | Data loss or corruption, a security exposure, a crash or outage on a common path, or an irreversible migration error |
| `high` | Incorrect behavior that users or callers will hit under normal use, or a missing guard on a risky path |
| `medium` | A bug limited to an edge case, a missing test for risky logic, or an architecture or data-model concern with a concrete cost |
| `low` | A maintainability issue, an undocumented convention, or a minor performance cost |
| `nit` | A correction only: naming, a typo, or formatting the tooling misses |

Severity lives only in the `severity` field. The body never repeats it as a
label, which keeps the style reference's "no severity labels" rule. Each body
is paste-ready GitHub text in the reviewer voice, shaped by kind, as carried
from legacy "As the reviewer":

- a nit states the correction only;
- a documented rule violation states the fix and cites the rule;
- an undocumented convention is named without presenting it as a rule;
- a bug states the failure condition and a concrete fix;
- an architecture or data-model concern uses concise bullets.

Findings never cite a walkthrough, guide, or any other review-directory file,
because they are written to be pasted where those files do not exist. One
concern per thread, anchored per [Thread anchors](#thread-anchors).

### Critique report

At most 30 lines of raw markdown:

```text
Critique · <branch, or PR #<n>> vs <comparison>
<n> findings: <c> critical · <h> high · <m> medium · <l> low · <k> nit (<s> skipped as duplicates)
- `<path>:<line>` · <severity> · <one-line claim>
→ Review files: <reviewDir>
```

A PR critique also names the review worktree path and branch. With more than
20 findings, the list keeps critical and high findings and summarizes the rest
as counts.

### Scripts

| Script | Origin | Behavior | Tests |
| --- | --- | --- | --- |
| `review_store.py`, `review_store_lib/` | M1, vendored | Canonical helper | Canonical M1 suite, plus the drift test |
| `get-pr-info.py` | Legacy, adapted | Read-only PR metadata through `gh pr view`, or a REST `GET` fallback. The only change is the REST `User-Agent`, from the legacy skill name to `review-critique-skill`. | New `test_get_pr_info.py` |

`test_get_pr_info.py` mocks the `gh` runner and `urllib.request.urlopen`.
Required cases:

- SSH and HTTPS remote parsing;
- `gh` output normalization;
- REST fallback normalization;
- the token hint on a private-repository failure;
- exit 2 on errors;
- a check that every request is a `GET` with no body.

### Boundaries

`review-critique` never edits, commits, pushes, or merges the reviewed code. It
never writes `explainer` threads, guide files, or walkthroughs. It never
posts to the forge: no `gh pr comment`, `gh pr review`, `gh api` write, or REST
write.

## Skill 3: `review-respond`

### Trigger description

```yaml
name: review-respond
description: Use when answering open human comments on local review threads as the engineer, including answering questions, applying requested fixes under the comparison's commit policy, replying on each thread, updating thread state, and refreshing viewed files.
```

### Workflow

1. Resolve the review.
2. **Discover:** run `threads list --open-human`. These threads are open and
   their last message is human, in any category, so they include human
   replies on agent findings and explainers. When the prompt names thread IDs
   (a viewer may paste them), handle only those. A named ID outside the
   open-human set is reported, not handled.
3. **Read each thread in full:** every message, the anchor, and the code at
   the anchor. For an `outdated` thread, locate the code by `snapshot`. When
   it cannot be found, the reply asks the human to re-anchor or clarify.
4. Classify each thread as a question, a change request, both, or an
   instruction about the thread itself, such as a request to resolve it or
   an acknowledgement that needs no change. Never edit code for a question
   alone.
5. **Fix:** make the change requests under
   [Git policy](#git-policy).
6. **Reply on every handled thread** with
   `threads reply <id> --author <agent> --role agent --stdin`, using
   `references/reply-style.md` and the personal override when present.
   - A question always gets an answer.
   - A completed change request gets at least `Done.`, plus only what the
     reviewer cannot get from their own request and the diff: a decision
     their request left open, a deviation or refusal, a verification result,
     or a consequence they did not ask about.
   - A declined request gets the reason.

   The reply is mandatory, unlike legacy, where `Done.` could be omitted.
   Without an agent reply the thread's last message stays human, and it
   stays in the open-human queue forever.
7. Set thread state per [Thread state](#thread-state).
8. **After any code change,** run `viewed refresh`. When `guide.json` exists,
   also run `guide check-coverage`. Report drift, but never write
   `guide.json`, `guide.md`, `summary.md`, `test-plan.md`, or the
   walkthrough.
9. Send the respond report.

### Git policy

`contracts/git-policy.md` turns M1 SPEC section 5 into a procedure:

1. **Explicit instructions first.** An instruction from the user, or from the
   host's project or user instruction files, that sets or restricts commit
   behavior wins. A rule such as "never commit on `main`" counts as one.
2. **Otherwise, use the comparison's default:**

   | Comparison | Default |
   | --- | --- |
   | `<base-ref>` | Run the project's relevant checks, then create one focused local commit for the round, following the repository's commit message convention when it documents one |
   | `.` or `working` | Leave the edits unstaged, with new files untracked |
   | `staged` | `git add` every file the round modified or created. `git add -N` is not enough. Do not commit. |

3. **Touch only this round's files.** Record `git status --porcelain` before
   the first edit, and commit or stage only paths this round changed. A path
   that already carried uncommitted changes before the round is edited but
   never auto-committed or auto-staged. The reply and the report say so.
4. **When checks fail** on a base-ref comparison and the agent cannot fix
   them, nothing is committed. The edits stay unstaged, and the reply and the
   report state the failure.
5. **Check before replying.** Inspect `git status` before writing replies.
6. **Hard boundaries:** never push, merge, rebase onto a remote, or post or
   mutate anything on the forge.

### Thread state

- Threads stay `open` after the agent's reply. With the reply as the last
  message, the thread leaves the agent's queue but stays visible for the
  human to verify and resolve.
- `threads set-state <id> resolved` runs only when the caller, or that
  thread's latest human message, explicitly asks for it to be resolved or
  closed.
- The agent never reopens a resolved thread and never changes `outdated`.
- This default matters because M1's `--open-human` ignores resolved threads.
  If the agent resolved threads itself, a human follow-up on an
  agent-resolved thread would never reach the agent.

### Respond report

- **One question, no code change:** when exactly one thread was handled and
  it was a question with no code change, the chat response is that reply's
  body and nothing else.
- **Otherwise,** at most 30 lines:

```text
Respond · <branch> vs <comparison>
Addressed <n> · Still awaiting agent <m> · Resolved <k>
Commits: <short-sha> <subject>  |  none: edits left unstaged  |  staged, not committed
Viewed: <d> files moved to changed-since-viewed
Guide: matches the diff  |  out of date (<x> missing, <y> extra): regenerate it before the next review pass
→ Review files: <reviewDir>
```

### Boundaries

`review-respond` never creates threads of any category and never writes
guide files, summaries, test plans, or walkthroughs. It never posts to the
forge. It never acts on threads outside the open-human set.

## Zero-coupling contract

`agent-skills/tests/review-skills/coupling_rules.py` holds these rules. They
apply to every file in each of the three skill folders, including vendored
helper copies, tests, and markdown. Binary files (`.png`) are skipped.
Matching is case-insensitive unless noted.

### Forbidden tokens

| Group | Substrings | Word-boundary patterns |
| --- | --- | --- |
| Viewers and legacy tooling | `difit`, `.difit`, `jpr-review`, `ava-review.nvim`, `JPR_SOCKET`, `-github.json`, `-held.json`, `ensure-command.py` | `\bdif\b`, `\bjpr\b` |
| Viewer transport | `localhost`, `127.0.0.1`, `0.0.0.0`, `comment-imports`, `comparison_update_url`, `.session-`, `AF_UNIX`, `socketserver`, `http.server` | `\bimport socket\b`, `\bfrom socket\b`, `\.sock\b` |
| Remote comment posting | `gh pr comment`, `gh pr review`, `addPullRequestReview`, `addPullRequestReviewComment` | `gh api` followed on the same line by `-X`, `--method`, `-f`, `-F`, `--field`, `--raw-field`, or `--input` |
| Sibling and legacy skills | `diff-review`, `review-protocol`, and the names of the other two M3 skills (each folder may name only itself) | None |
| Typography | U+2014 (em dash) | None |

### Structural rules

- **Python network rule:** an AST check over every `.py` file rejects
  `urllib.request.Request(...)` with a `data` argument or a `method` other
  than `"GET"`, and `urlopen(...)` with a `data` argument.
- **Link closure:** every relative markdown link must resolve to an existing
  file inside the same skill folder, and every `#anchor` must match a heading
  slug in its target. Every `<skill-dir>/scripts/...` or `scripts/...` path
  in markdown must exist in that folder. No link or path may climb above the
  skill root.
- **Standalone install:** each folder, copied alone into an empty temporary
  directory, must pass its own `scripts/tests`, and its
  `scripts/review_store.py --help` and `resolve-dir --raw` must run there,
  against a temporary Git repository and a temporary `XDG_STATE_HOME`.

The spec, the legacy skill, and the cross-folder test files may contain the
forbidden tokens. The three skill folders may not.

A design-time scan confirmed that the canonical helper already passes every
rule, so it can be vendored unchanged. It also confirmed that every carried
legacy file that fails a rule is marked "adapted" in this spec, with the
offending text named: the legacy artifact paths in `render-pdf.py`, its test,
and four walkthrough files; the standalone tool word in the
`list-changed-units.py` docstring; the legacy override paths in both voice
references; and the `get-pr-info.py` `User-Agent`.

## Legacy treatment

### The legacy skill stays

- `agent-skills/public-skills/skills/diff-review/` stays byte-for-byte as it
  is today, including its description.
- Its four tracked symlinks stay as they are.
- The `diff-review` script in the root `package.json`, which launches the
  viewer, stays.
- `AGENTS.md` and `CLAUDE.md` keep naming `/diff-review` in "Finishing a
  plan".

Both the legacy skill and the M3 skills are symlinked in this repository until
M6, so their triggers overlap. The legacy description names difit, so a
request that names difit or `/diff-review` selects legacy. The M3
descriptions name the protocol, so a request that names an M3 skill selects
it. A request that names neither may match either, which is accepted until
M6.

### Modes

| Legacy mode | M3 treatment |
| --- | --- |
| Initial | `review-prep` Prepare. Dropped: viewer launch and binary resolution, the run command and package script, the live-session comparison handoff, transcript mirroring, and answering mid-round comments. |
| PR review | `review-critique`. Dropped: writing guide, walkthrough, and explainer artifacts (D6). |
| Continue | `review-respond`. Dropped: session files, POSTs to the viewer, the GitHub sync record filter (M1 keeps forge comments out of `threads.json`), and regenerating guides after fixes. Changed: a reply on every handled thread is mandatory. |
| Diff guide | `review-prep` Guide. `viewed.json` replaces the reviewed-state file. |
| Summary | `review-prep` Summary through `review-summary.py`. Rounds are dropped, because M1 thread IDs are opaque. The run command becomes the review-directory line. |
| Walkthrough | `review-prep` Walkthrough, now standalone, at the M1 locations |
| Cleanup | `review-prep` Cleanup through `review_store.py cleanup`, XDG only. Dropped: renaming stale stems, session and log file cleanup, and the legacy directory, which M6 owns. |

### Contracts and references

| Legacy file | M3 treatment |
| --- | --- |
| `contracts/transcript.md` | Split. Explainer threads go to `review-prep/contracts/explainers.md`, "As the reviewer" goes to `review-critique/contracts/findings.md`, and "As the engineer" goes to `review-respond/contracts/threads.md`. The difit entry shape, ID rounds, validator, and live-session section are retired. |
| `contracts/guide.md` | `review-prep/contracts/guide.md`, rewritten for M1 `guide.json`, the derived `guide.md`, and `viewed.json` |
| `contracts/reporting.md` | The run command and handoff are retired. The navigation summary becomes `review-summary.py`, and critique and respond get their own reports. |
| `contracts/prose.md` | The shared link-free copy in all three folders |
| `references/review-comment-style.md` | `review-critique`. The explainer paragraph is removed, the link to the reply voice becomes plain text, and the override path moves to XDG config. Non-negotiable 4 gains one sentence: severity belongs in the thread's `severity` field. |
| `references/reply-style.md` | `review-respond`. "Continue-mode voice" becomes "this skill's reply voice", the link to the reviewer voice becomes plain text, and the override path moves to XDG config. |
| `references/pipeline-explanation.md`, `references/screenshot-examples.md` and its PNGs | `review-prep`, verbatim apart from link targets, which already resolve inside `walkthrough/` |
| `walkthrough/*.md` | `review-prep/walkthrough/`, with the substitutions in [Walkthrough](#walkthrough) |

### Scripts

| Legacy script | M3 treatment | Reason |
| --- | --- | --- |
| `validate.py` | Retired | Replaced by `review_store.py validate threads`. It validated the viewer's comment import format. |
| `check-guide-coverage.py` | Retired | Replaced by `review_store.py guide check-coverage`, which `save-artifact.py` runs |
| `ensure-command.py`, `detect-pm.sh` | Retired | Viewer launcher wiring, forbidden by the coupling contract |
| `get-reviewer-name.sh` | Retired | Skills never write human authorship, and agents self-identify |
| `get-pr-info.py` | `review-critique`, adapted (`User-Agent` only) | Read-only PR metadata. The legacy `User-Agent` names the legacy skill, which the coupling contract forbids. |
| `list-changed-units.py` | `review-prep`, adapted | Reads `threads.json` anchors |
| `blast-radius.py`, `mark-glossary-terms.py` | `review-prep`, verbatim | Walkthrough tooling |
| `render-pdf.py` | `review-prep`, adapted | M1 PDF location |
| `test_*.py` | Moved to `scripts/tests/` beside the carried scripts and adapted to the M3 interfaces. Retired scripts take their tests with them. | Each test file loads its script from `Path(__file__).resolve().parents[1]`, and no test fixture contains a forbidden token. |

Legacy personal overrides under the legacy home directory path are not read.
Users copy them once to `${XDG_CONFIG_HOME:-$HOME/.config}/ava-review/`, and
the public skills README states this.

## Wiring

### Symlinks

All four agent skill directories track public-skill symlinks today:
`.agents/skills/`, `.claude/skills/`, `.cursor/skills/`, and
`.opencode/skills/`. Each holds `ava-model-creation`, `avandar-code-review`,
`diff-review`, and `supabase-declarative-schema` as mode `120000` entries.
Running `./agent-skills/symlink-skills-dirs.sh` adds 12 symlinks, one per
skill per directory, each pointing at
`../../agent-skills/public-skills/skills/<name>`, and leaves existing ones
identical. A directory that stops tracking public-skill symlinks before
implementation is skipped, matching the existing wiring.

### README files

- **`agent-skills/public-skills/README.md`** gains one section per M3 skill
  under "Available Skills", each with its purpose, its install command
  (`npx skills add https://github.com/AvandarLabs/avandar/tree/develop/agent-skills/public-skills/skills/<name>`),
  its prerequisites, and the XDG override note for critique and respond.
- **`agent-skills/README.md`** gains one bullet under "Layout" for
  `tests/review-skills/`: internal cross-skill tests, never installed.

### Test runner

`agent-skills/tests/review-skills/run-tests.sh` (`set -euo pipefail`, exports
`PYTHONDONTWRITEBYTECODE=1`) runs, in order:

1. `python3 -m unittest discover -s tests -t .` inside
   `agent-skills/public-skills/review-protocol/tools/`, the canonical M1 suite;
2. `python3 -m unittest discover -s tests -t .` inside each skill's
   `scripts/`, skipping a skill with no `scripts/tests/`;
3. `python3 -m unittest discover -s agent-skills/tests/review-skills -p 'test_*.py'`.

The root `package.json` gains
`"test:review-skills": "bash agent-skills/tests/review-skills/run-tests.sh"`.
It stays out of `scripts/test-runners/run-workspace-tests.sh`, because the
dedicated job owns the Python floor.

Tests never depend on global Git identity. A test that commits passes
`-c user.name=... -c user.email=...` or sets the `GIT_*` identity variables
for its own subprocesses.

### CI

`.github/workflows/pr-develop.yaml` gains:

```yaml
  # Review skills: canonical protocol helper tests, per-skill script tests,
  # vendored-helper drift, shared-prose drift, zero coupling, and link closure.
  # Not gated on check-skip: markdown-only skill edits must still run the
  # coupling and link checks.
  review-skills:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v5
      - uses: actions/setup-python@v5
        with:
          python-version: "3.10"
      - run: bash agent-skills/tests/review-skills/run-tests.sh
```

`ShouldSkipCi` stays unchanged. New `.py` and `.sh` files under
`agent-skills/` already count as unsafe, and this job runs regardless.

### Files touched

| Kind | Paths |
| --- | --- |
| New | `agent-skills/public-skills/skills/review-prep/**`, `review-critique/**`, `review-respond/**`, `agent-skills/tests/review-skills/**`, and 12 symlinks |
| Modified | `agent-skills/public-skills/README.md`, `agent-skills/README.md`, `package.json`, `.github/workflows/pr-develop.yaml` |
| Untouched | `agent-skills/public-skills/skills/diff-review/**`, `agent-skills/public-skills/review-protocol/**`, `apps/difit-wrapper/**`, `AGENTS.md`, `CLAUDE.md`, `skills-lock.json`, `scripts/ci/should-skip-ci/**`, and every other worktree |

## Testing

### Per-skill script tests

Each test lives in its skill's `scripts/tests/` and is listed with its
required cases under the skill's Scripts section. The tests use temporary Git
repositories and a temporary `XDG_STATE_HOME`. They need no network, no real
`markdown-to-pdf`, and no `gh`.

### Cross-folder suite (`agent-skills/tests/review-skills/`)

| Test file | Asserts |
| --- | --- |
| `test_vendored_helper_drift.py` | Each skill's `scripts/review_store.py` and `scripts/review_store_lib/**/*.py` match the canonical set exactly, in path set and in bytes, with `__pycache__` ignored. A negative self-test on temporary copies proves that a one-byte change, an extra file, or a missing file is reported. The failure message names `sync_review_skills.py`. |
| `test_shared_prose_drift.py` | The three `contracts/prose.md` copies are byte-identical to `review-prep`'s, and every link in the file is a same-file `#anchor` |
| `test_zero_coupling.py` | Every [Forbidden token](#forbidden-tokens) and the Python network rule across all files in the three folders. Negative self-tests plant each rule's violation in a temporary folder and assert that it is reported, so the scanner cannot pass by matching nothing. |
| `test_skill_self_containment.py` | `SKILL.md` frontmatter: `name` equals the folder name, and `description` is non-empty, starts with `Use when`, and is at most 1024 characters. Also link closure, anchor validity, script path existence, no path escape, and the standalone-install run per [Structural rules](#structural-rules). |
| `test_wiring.py` | Each of the four agent directories has a symlink per M3 skill with the expected relative target. `agent-skills/public-skills/README.md` names each skill and its install URL. `sync_review_skills.py --check` exits 0. |

### Canonical helper suite

The 24 existing M1 tests run unchanged as step 1 of `run-tests.sh`, which
puts them in CI for the first time.

## Error handling

| Condition | Behavior |
| --- | --- |
| Helper exits 1 (validation, lock timeout, corrupt or newer file) | Stop the step, relay the helper's stderr verbatim, and write nothing further. A lock timeout names the holder PID from the lockfile. Never delete a lockfile by hand. |
| A file with `version > 1` | Stop and tell the user to reinstall the skill with `npx skills add` to get a newer helper |
| `guide check-coverage` fails inside `save-artifact.py` | Nothing is written. Fix the guide from the `missing` and `extra` lists and save again. |
| `markdown-to-pdf` missing | Walkthrough work stops before drafting, with the install remediation |
| `gh` missing for a PR target | `get-pr-info.py` uses the REST fallback. A private repository without `GITHUB_TOKEN` or `GH_TOKEN` stops with the token remediation. |
| `review/pr-<n>` exists and cannot fast-forward | Critique stops and reports the branch and worktree state |
| Respond checks fail on a base-ref comparison | No commit. The edits stay unstaged, and the reply and report state the failure. |
| Respond needs a path that already had uncommitted changes | The path is edited but not auto-committed or auto-staged, and the reply and report say so |
| `review-summary.py` finds no `guide.json` | Exit 3. Summary mode offers Prepare. |

## Acceptance criteria

- The three skill folders exist with the layout above. Each `SKILL.md` has the
  stated name and description and a mode or workflow table. Every mode's
  required reading resolves inside its own folder.
- `bash agent-skills/tests/review-skills/run-tests.sh` and
  `pnpm test:review-skills` exit 0 locally on Python 3.10 or later.
- `python3 agent-skills/tests/review-skills/sync_review_skills.py --check`
  exits 0, and each vendored helper copy is byte-identical to
  `agent-skills/public-skills/review-protocol/tools/`.
- `test_zero_coupling.py` and `test_skill_self_containment.py` pass,
  including their negative self-tests and the standalone-install run of each
  folder.
- Every carried and new script has a passing test file with the cases listed
  in this spec.
- The `review-skills` CI job runs on the pull request, independent of
  `check-skip`, and passes.
- `git diff --stat develop...HEAD -- agent-skills/public-skills/skills/diff-review agent-skills/public-skills/review-protocol apps/difit-wrapper AGENTS.md CLAUDE.md`
  prints nothing.
- `git ls-files -s .agents/skills .claude/skills .cursor/skills .opencode/skills`
  lists `review-prep`, `review-critique`, and `review-respond` as mode
  `120000` entries in each directory.
- **Manual check:** `npx skills add` of each skill folder, from the local
  checkout path or the GitHub tree URL, into a scratch repository installs a
  working copy. In that copy, `python3 <installed>/scripts/review_store.py resolve-dir`
  prints a review directory, and the skill's own tests pass.
- **End-to-end check, in a scratch repository:**
  1. Prepare writes `guide.json`, `guide.md`, `summary.md`, `test-plan.md`,
     `walkthrough.md`, `pdfs/<pdfName>`, and explainer threads under the
     resolved XDG directory, with directories at `0700` and JSON at `0600`.
  2. Critique adds `finding` threads with severities.
  3. A human comment added through `threads create` with `authorRole: human`
     is answered by respond, with the commit policy applied for the
     comparison.
  4. Summary reprints the block without changing any file.
  5. Cleanup prunes the directory of a deleted branch.

## Known gaps and risks

- **No viewer reads the new layout yet.** Until M4 and M5 ship, M3 artifacts
  are visible only as files and through `review-summary.py`. UI reviews keep
  using the legacy skill and viewer.
- **Trigger overlap with the legacy skill.** It lasts until M6. Requests that
  name neither skill may pick either one.
- **`npx skills add` itself is not exercised in CI.** CI covers it with the
  standalone-install simulation. The real install stays a manual acceptance
  step.
- **`origin/<baseRefName>` for PR critiques** puts findings in a different
  scope directory than a viewer opened on its default local base. The
  critique report names the comparison so the viewer can be opened with it.
- **`markdown-to-pdf` is an uncommon dependency.** Walkthrough work in a
  public install fails fast without it.
- **Not yet a required check.** Branch protection must add `review-skills` as
  a required status check for drift to block merges. That setting lives
  outside the repository.
- **Overrides need a manual copy.** Users with legacy personal overrides must
  copy them to the XDG config location once.
