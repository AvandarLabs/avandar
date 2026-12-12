# Code walkthroughs

A walkthrough explains one specific change: how it was made and why, so a
reviewer or a later agent can follow the diff. It is not an architecture review
of a whole feature or product. Those live in `docs/architecture/`, which is kept
up to date.

Files are named `YYYY-MM-DD_<milestone>-<plan-slug>.md`. The milestone and its
hyphen are omitted when there is none. Keep rendered PDFs out of Git.

## Pruning rules

For the pruning automation and any agent that tidies this directory:

- **Retention:** 30 days.
- **Age:** read the `YYYY-MM-DD` prefix of the file name. It is prunable when
  that date is more than 30 days before today.
- **Skip:** this `README.md`, and anything without a `YYYY-MM-DD` prefix. Report
  the unprefixed items instead of deleting them.
- **Delete directly with `git rm`.** Walkthroughs do not go through
  `docs/archive/`. History keeps every file. Recover one with
  `git log --diff-filter=D -- docs/code-walkthroughs/<name>` and then
  `git show <sha>^:docs/code-walkthroughs/<name>`.
- **After pruning,** search `docs/` and `AGENTS.md` for links to the deleted
  files and fix or report each one.

Why 30 days: in this repo about three quarters of the source files change
within a month, so a walkthrough of a specific diff goes stale quickly. The PR
description and `git log` keep the why for longer.
