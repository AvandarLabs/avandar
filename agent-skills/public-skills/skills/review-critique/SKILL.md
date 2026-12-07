---
name: review-critique
description: Use when asked to critique a pull request or a local diff as the reviewer, reading the change against the project's own rules and recording each finding, with a severity, as a local review thread. Never edits the code and never posts to the forge.
---

# Review Critique

Critique a pull request or a local diff as its reviewer. Each finding becomes a
local `finding` thread, with a severity, in the review directory that
`scripts/review_store.py` resolves under the XDG state directory, and the
critique ends with a short chat report. It writes nothing else: no guide,
summary, test plan, or walkthrough.

This skill never edits, commits, pushes, or merges the reviewed code. It never
writes `explainer` threads, guide files, or walkthroughs. It never posts to the
forge: no pull request comments, reviews, or reactions, and no API write of any
kind.

## Prerequisites

Resolve paths such as `scripts/...` relative to this skill's directory,
written below as `<skill-dir>`.

| Need | Required | Optional |
| --- | --- | --- |
| Every critique | `python3` 3.10 or later, and `git` | None |
| A pull request target | `git` access to `origin` | `gh`. Without it, `scripts/get-pr-info.py` falls back to the GitHub REST API, and a private repository then needs `GITHUB_TOKEN` or `GH_TOKEN`. |

When a required tool is missing, stop before writing anything and give the
exact remediation. POSIX only (macOS and Linux).

Before writing any finding, read [Finding threads](contracts/findings.md),
[the prose rules](contracts/prose.md), and
[the reviewer voice](references/review-comment-style.md) in full.

## Targets

| Request | Target | Comparison |
| --- | --- | --- |
| A pull request number or URL | The pull request head in a review worktree | `origin/<baseRefName>` |
| A local diff, with or without a comparison argument | The current worktree | The argument, or the helper's default |

The comparison argument is `.`, `working`, `staged`, or a base ref:

| Comparison | Diff |
| --- | --- |
| `.` | `git diff HEAD` plus untracked files |
| `working` | `git diff` plus untracked files |
| `staged` | `git diff --staged` |
| `<base-ref>` | `git diff <base-ref>...HEAD` |

## Workflow

1. **Pull request target only:**
   1. Identify the GitHub repository configured as `origin`. For a pull
      request URL, confirm it names that repository before extracting the
      number. Bind metadata discovery to the same repository as the fetch
      using `GH_REPO`, then read the title, body, `baseRefName`, and
      `headRefName`:

      ```bash
      GH_REPO=github.com/<owner>/<repo> python3 <skill-dir>/scripts/get-pr-info.py <number>
      ```

   2. Run `git fetch origin pull/<number>/head`. Follow the user's documented
      worktree convention when one exists.
   3. Otherwise, when the branch `review/pr-<number>` does not exist, run
      `git worktree add <parent-of-repo-root>/<repo-dir-name>-review-pr-<number> -b review/pr-<number> FETCH_HEAD`.
      When it exists with a clean worktree, fast-forward it with
      `git -C <worktree> merge --ff-only FETCH_HEAD`. When it exists and
      cannot fast-forward, or its worktree is dirty, stop and report the
      branch and worktree state. Never reset or force-move a branch.
   4. Fetch the base into its remote-tracking ref with
      `git fetch origin "refs/heads/<baseRefName>:refs/remotes/origin/<baseRefName>"`. The comparison is
      `origin/<baseRefName>`, and every helper call passes `--repo <worktree>`.
   5. Leave the worktree and branch in place after the review, and report
      their path and name. Deleting the branch later lets its review directory
      be pruned as stale.
2. **Resolve the review** once:

   ```bash
   python3 <skill-dir>/scripts/review_store.py [--repo <path>] [--comparison <c>] resolve-dir
   ```

   With no comparison, the helper uses the first of `develop`,
   `origin/develop`, `main`, and `origin/main` that exists, else `main`. Use
   the returned `comparison` and `reviewDir` in every later call, and never
   build a review path by hand.
3. **Load the review rules:** the target repository's project instructions,
   contributing guidance, lint configuration, and any code-review skills that
   apply. This skill defines the workflow, not the project's rules. Also read
   [the reviewer voice](references/review-comment-style.md), and the personal
   override at
   `${XDG_CONFIG_HOME:-$HOME/.config}/ava-review/review-comment-style.md` when
   it exists. When `XDG_CONFIG_HOME` is set but not absolute, use
   `$HOME/.config`. The override wins on any conflict.
4. **Read the full diff** for the comparison, and the code it calls into.
   Check correctness, edge cases, architecture, data modeling, documented
   conventions, and useful nits.
5. **Dedupe** against existing findings, per
   [Dedupe](contracts/findings.md#dedupe).
6. **Create** the remaining findings in one batch, per
   [Finding threads](contracts/findings.md):

   ```bash
   python3 <skill-dir>/scripts/review_store.py [--repo <path>] --comparison <comparison> threads create --input <scratch-file>
   ```

7. **Report** per [Critique report](contracts/findings.md#critique-report).

## When a step fails

| Condition | Behavior |
| --- | --- |
| The helper exits 1 (validation, lock timeout, corrupt or newer file) | Stop, relay the helper's stderr verbatim, and write nothing further. Never delete a lock file by hand. |
| A file with `version` greater than 1 | Stop and tell the user to reinstall this skill with `npx skills add` to get a newer helper. |
| `gh` is missing for a pull request target | `scripts/get-pr-info.py` uses the REST fallback. A private repository without `GITHUB_TOKEN` or `GH_TOKEN` stops with the token remediation. |
| `review/pr-<number>` exists and cannot fast-forward | Stop and report the branch and worktree state. |
