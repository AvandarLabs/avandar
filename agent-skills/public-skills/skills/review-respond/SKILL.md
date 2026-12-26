---
name: review-respond
description: Use when answering open human comments on local review threads as the engineer, including answering questions, applying requested fixes under the comparison's commit policy, replying on each thread, updating thread state, and refreshing viewed files.
---

# Review Respond

Answer open human comments on local review threads as the engineer whose diff
is under review. Every thread lives in the review directory that
`scripts/review_store.py` resolves under the XDG state directory. This skill
answers questions, applies requested fixes under the comparison's commit
policy, replies on every thread it handles, and refreshes viewed files after a
code change.

This skill never creates threads of any category, and never writes guide
files, summaries, test plans, or walkthroughs. It never posts to the forge,
and it never acts on threads outside the open-human set.

## Prerequisites

Resolve paths such as `scripts/...` relative to this skill's directory,
written below as `<skill-dir>`. It needs `python3` 3.10 or later and `git`.
When either is missing, stop before writing anything and give the exact
remediation. POSIX only (macOS and Linux).

Before replying, read [Threads](contracts/threads.md),
[Git policy](contracts/git-policy.md), [the prose rules](contracts/prose.md),
and [the reply voice](references/reply-style.md) in full.

## Workflow

1. **Resolve the review** once:

   ```bash
   python3 <skill-dir>/scripts/review_store.py [--repo <path>] [--comparison <c>] resolve-dir
   ```

   The comparison is `.`, `working`, `staged`, or a base ref. With none, the
   helper uses the first of `develop`, `origin/develop`, `main`, and
   `origin/main` that exists, else `main`. Use the returned `comparison` and
   `reviewDir` in every later call, and never build a review path by hand.
2. **Discover** the threads to handle, per
   [Discovery](contracts/threads.md#discovery).
3. **Read each thread in full**, per
   [Reading a thread](contracts/threads.md#reading-a-thread).
4. **Classify** each thread, per
   [Classification](contracts/threads.md#classification). Never edit code for
   a question alone.
5. **Fix** the change requests under [Git policy](contracts/git-policy.md).
6. **Reply on every handled thread**, per
   [Replies](contracts/threads.md#replies).
7. **Set thread state**, per [Thread state](contracts/threads.md#thread-state).
8. **After any code change,** run
   `python3 <skill-dir>/scripts/review_store.py --comparison <comparison> viewed refresh`.
   When `<reviewDir>/guide.json` exists, also run
   `python3 <skill-dir>/scripts/review_store.py --comparison <comparison> guide check-coverage <reviewDir>/guide.json`.
   Report drift, but never write `guide.json`, `guide.md`, `summary.md`,
   `test-plan.md`, or the walkthrough.
9. **Report** per [Respond report](contracts/threads.md#respond-report).

## When a step fails

| Condition | Behavior |
| --- | --- |
| The helper exits 1 (validation, lock timeout, corrupt or newer file) | Stop, relay the helper's stderr verbatim, and write nothing further. Never delete a lock file by hand. |
| A file with `version` greater than 1 | Stop and tell the user to reinstall this skill with `npx skills add` to get a newer helper. |
| The project's checks fail on a base-ref comparison | Commit nothing. The edits stay unstaged, and the reply and the report state the failure. |
| A needed path already had uncommitted changes | Edit it, but never auto-commit or auto-stage it. The reply and the report say so. |
