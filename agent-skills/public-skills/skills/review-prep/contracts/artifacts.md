# The review directory and its artifacts

Every file this skill writes lives in one review directory, outside the
repository, that the review store helper resolves from the repository, the
current branch, and the comparison. This file says how to resolve it, what
each comparison diffs, which files live there, and how each one is written.

Contents:

- [Resolving the review](#resolving-the-review)
- [Comparison semantics](#comparison-semantics)
- [Artifact table](#artifact-table)
- [Writing files](#writing-files)
- [Agent identity](#agent-identity)
- [Thread anchors](#thread-anchors)
- [When a step fails](#when-a-step-fails)

## Resolving the review

1. Take the optional comparison argument: `.`, `working`, `staged`, or a base
   ref. A first argument of `walkthrough`, `guide`, `summary`, or `cleanup`
   names the mode, and the comparison, if any, follows it.
2. Run the helper once:

   ```bash
   python3 <skill-dir>/scripts/review_store.py [--repo <path>] [--comparison <c>] resolve-dir
   ```

   With no comparison, the helper uses the first of `develop`,
   `origin/develop`, `main`, and `origin/main` that exists, and otherwise the
   literal `main`.
3. Use the returned `comparison` explicitly in every later helper call, script
   call, and Git command in the run, and the returned `reviewDir` and
   `pdfName` as the only artifact locations. Never build a review path by
   hand.

Run every command from the repository root, or pass the same `--repo <path>`
to every helper and script call. The directory has this shape, with
`$XDG_STATE_HOME` defaulting to `~/.local/state` when it is unset or not
absolute:

```text
$XDG_STATE_HOME/ava-review/<repo-key>/<branch-key>/<scope-key>/
```

## Comparison semantics

| Comparison | Diff |
| --- | --- |
| `.` | `git diff HEAD` plus untracked files |
| `working` | `git diff` plus untracked files |
| `staged` | `git diff --staged` |
| `<base-ref>` | `git diff <base-ref>...HEAD` |

## Artifact table

| File | Writer | Contract |
| --- | --- | --- |
| `guide.json` | `scripts/save-artifact.py` | [The structured guide](guide.md#the-structured-guide) |
| `guide.md` | `scripts/save-artifact.py`, rendered from `guide.json` by `scripts/render-guide.py` | Never written directly. [The rendered guide](guide.md#the-rendered-guide) |
| `summary.md` | `scripts/save-artifact.py` | One to three lines, each starting with `- `, and nothing else. Each bullet is one high-level sentence, with no file inventories or test steps. |
| `test-plan.md` | `scripts/save-artifact.py` | A numbered list of concrete manual steps with exact paths, clicks, and commands. Commands go in fenced blocks, and literals to copy go in isolated blocks. At least one line starts with a number, a period, and a space. |
| `walkthrough.md` | `scripts/save-artifact.py` publishes the final draft after all review passes finish in scratch | [The walkthrough contract](../walkthrough/structure.md). The first non-blank line starts with `# `. The next non-blank line is the prepared-date line. |
| `walkthrough-assets/` | Copy approved scratch captures into the directory `scripts/save-artifact.py --assets-dir` prints | Linked relatively from `walkthrough.md` as `walkthrough-assets/<name>.png` |
| `pdfs/<pdfName>` | `scripts/render-pdf.py` | `markdown-to-pdf --compact` output, formatted by the repository's [PDF profile](pdf-profile.md) when one applies, replaced atomically |
| `threads.json` | The helper (`threads create`) | This skill writes `explainer` threads only, per [Explainer threads](explainers.md#explainer-threads) |
| `viewed.json` | The helper (`viewed set`, `viewed refresh`) | [Viewed state](guide.md#viewed-state) |

## Writing files

- Write `guide.json`, `summary.md`, `test-plan.md`, and `walkthrough.md`
  only through `scripts/save-artifact.py`. It resolves the review directory
  itself, creates missing directories with mode `0700`, and writes each file
  atomically with mode `0600`:

  ```bash
  python3 <skill-dir>/scripts/save-artifact.py --comparison <comparison> <artifact> <source-path>
  ```

  Pass `-` as `<source-path>` to read the content from stdin. Keep any
  scratch source file outside the repository.
- Never write `guide.md` directly. `save-artifact.py` refuses it and renders
  it from `guide.json` every time `guide.json` is saved.
- Write threads and viewed state only through the helper's `threads` and
  `viewed` commands. Never edit `threads.json` or `viewed.json` by hand, and
  never delete a lock file.
- Never read or write a dot-prefixed directory under the XDG state root:
  those belong to review viewers.

## Agent identity

- Every message this skill writes uses `authorRole: "agent"` and an `author`
  set to the running agent's own lowercase product name (`claude`, `codex`,
  `gemini`, `cursor`, and so on), or `agent` when the agent cannot tell.
- Never write a message with `authorRole: "human"`, and never edit or delete
  an existing message or thread. The helper offers no edit or delete
  operation.
- Never supply a thread `id` or a `messageId`: the helper generates both.

## Thread anchors

- **`line` and `range`:** anchor on lines that are part of the diff, so every
  viewer can show the thread.
  - `side: "RIGHT"` for added or modified lines, and `side: "LEFT"` only for a
    removed line.
  - `snapshot` holds the exact anchored source lines on that side.
  - `commit` is the full `git rev-parse HEAD` object ID for a base-ref
    comparison, and `null` for `.`, `working`, and `staged`, whose line
    numbers come from the working tree or the index rather than a commit.
- **`file`:** for a concern about a whole file.
- **`diff`:** for a concern about the change as a whole that has no line.

## When a step fails

| Condition | Behavior |
| --- | --- |
| The helper exits 1 (validation, lock timeout, corrupt or newer file) | Stop the step, relay the helper's stderr verbatim, and write nothing further. A lock timeout names the holder PID from the lock file. Never delete a lock file by hand. |
| A file with `version` greater than 1 | Stop and tell the user to reinstall this skill with `npx skills add` to get a newer helper. |
| `guide check-coverage` fails inside `save-artifact.py` | Nothing is written. Fix the guide from the `missing` and `extra` lists and save again. |
| `markdown-to-pdf` is missing | Walkthrough work stops before drafting, with the install remediation. |
| `review-summary.py` finds no `guide.json` | Exit 3. Summary mode offers Prepare. |
