---
name: review-prep
description: Use when preparing a branch or working-tree diff for code review, including writing the diff guide, summary, manual test plan, explainer threads, or an as-built walkthrough with a compact PDF, managing the guide and viewed files, reprinting the review summary, or pruning review state left by deleted branches. Writes only tool-agnostic review files under the XDG state directory.
---

# Review Prep

Prepare a diff for review as its author. This skill writes the review files a
reviewer reads before and beside the code: the diff guide, a summary, a manual
test plan, an as-built walkthrough with its PDF, and one explainer thread per
core unit. Every file lives in the review directory that
`scripts/review_store.py` resolves under the XDG state directory, never in the
repository.

This skill never edits source files, commits, pushes, merges, answers or
resolves human comments, or writes `finding` threads.

## Prerequisites

Resolve paths such as `scripts/...` relative to this skill's directory,
written below as `<skill-dir>`.

| Need | Required | Check |
| --- | --- | --- |
| Every mode | `python3` 3.10 or later, and `git` | `python3 --version` and `git --version` |
| Walkthrough mode, and Prepare when the walkthrough or its PDF is missing | `markdown-to-pdf` on `PATH` | `command -v markdown-to-pdf` |
| Walkthrough captures | Browser automation, optional | None |
| Any round that writes a walkthrough | A launcher that can start fresh subagents | None |

When a required tool is missing, stop before writing anything and give the
exact remediation: install Python 3.10 or later, or install `markdown-to-pdf`
by cloning [its repository](https://github.com/jpsyx/markdown-to-pdf) and
running `./install.sh` there, then confirm `command -v markdown-to-pdf`
succeeds. A round that writes a walkthrough and cannot start subagents stops
and says so, per
[No inline fallback](contracts/orchestration.md#no-inline-fallback). POSIX
only (macOS and Linux).

## Select a mode

| Request or state | Mode |
| --- | --- |
| Explicit cleanup request | Cleanup |
| Explicit summary reprint | Summary |
| Explicit walkthrough request, including `walkthrough` as the first argument | Walkthrough |
| Mark or unmark files or groups viewed, regenerate the guide, or report viewed state | Guide |
| Anything else | Prepare |

The optional comparison argument is `.`, `working`, `staged`, or a base ref. A
first argument of `walkthrough`, `guide`, `summary`, or `cleanup` names the
mode, and the comparison, if any, follows it: `walkthrough` uses the default
comparison, and `walkthrough main` compares against `main`.

## Read the files for the mode

Once the mode is selected, read every file in its row, in full, before acting.
A file points to another's rules rather than repeating them, so a skipped file
is a skipped rule. A link to a file outside the row, such as a review pass's
file, names a rule another phase applies: follow it when a step tells you to
read that file, not before. In a round that writes a walkthrough, the
authoring contracts are the subagents' to read, not yours: each role's brief
lists them.

| Mode | Read |
| --- | --- |
| Prepare, walkthrough exists | [`modes/prepare.md`](modes/prepare.md), [`contracts/artifacts.md`](contracts/artifacts.md), [`contracts/guide.md`](contracts/guide.md), [`contracts/explainers.md`](contracts/explainers.md), [`contracts/reporting.md`](contracts/reporting.md), [`contracts/prose.md`](contracts/prose.md) |
| Prepare, no walkthrough yet | [`modes/prepare.md`](modes/prepare.md), [`contracts/orchestration.md`](contracts/orchestration.md), [`contracts/artifacts.md`](contracts/artifacts.md), [`contracts/reporting.md`](contracts/reporting.md), [`modes/walkthrough.md`](modes/walkthrough.md) |
| Walkthrough | [`modes/walkthrough.md`](modes/walkthrough.md), [`contracts/orchestration.md`](contracts/orchestration.md), [`contracts/artifacts.md`](contracts/artifacts.md), [`contracts/reporting.md`](contracts/reporting.md) |
| Guide | [`modes/guide.md`](modes/guide.md), [`contracts/artifacts.md`](contracts/artifacts.md), [`contracts/guide.md`](contracts/guide.md), [`contracts/reporting.md`](contracts/reporting.md) |
| Summary | [`modes/summary.md`](modes/summary.md), [`contracts/artifacts.md`](contracts/artifacts.md), [`contracts/reporting.md`](contracts/reporting.md) |
| Cleanup | [`modes/cleanup.md`](modes/cleanup.md), [`contracts/reporting.md`](contracts/reporting.md) |

```text
SKILL.md        mode selection, prerequisites, when a walkthrough is written
modes/          one procedure per mode
contracts/      the review directory and its files, the guide and viewed
                state, explainer threads, chat reports, the optional PDF
                profile, the prose rules every artifact follows, and the
                controller and its subagents
roles/          the briefs of the author, reviser, thread writer, and
                open-questions subagents
walkthrough/    the walkthrough's contract, one file per part, and one file
                per review pass for the subagent that runs it
references/     a worked pipeline explanation and worked screenshot examples
scripts/        the review store helper, the artifact writer, the guide
                renderer, the summary printer, the PDF renderer, the
                changed-unit lister, the blast radius counter, the prepared-date
                line, the glossary marker, and the dispatch record, each with
                its tests in scripts/tests/
```

## When a walkthrough is written

A walkthrough is written by default, once, and changed only on request:

- **No walkthrough yet:** Prepare writes one, after the guide, summary, and
  test plan, as a controller round, per
  [Writing the walkthrough](modes/prepare.md#writing-the-walkthrough). Guide,
  Summary, and Cleanup never write one.
- **A walkthrough exists:** only Walkthrough mode changes it, and Walkthrough
  mode is selected only by an explicit request. No other mode regenerates or
  edits it, even after a code change has made it stale, because producing one
  costs more than every other artifact combined. When a code change makes it
  stale, say so in one line of the chat report, and name an explicit
  walkthrough request as the way to regenerate it.
