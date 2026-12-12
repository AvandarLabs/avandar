# Archive

Snapshots of finished work: implemented specs and completed roadmaps. They
record why something was designed at one point in time, not how the code works
today. For current behavior read `docs/architecture/` and `docs/nomenclature/`,
which are kept up to date. Do not link to files here from those living docs,
because everything here is eventually pruned.

## What goes here

- A spec, moved here in the PR that implements it.
- A roadmap, moved here in the PR that closes out its last item.

Only unimplemented specs and unfinished roadmaps stay in `docs/specs/` and
`docs/roadmaps/`. Code walkthroughs never pass through this directory (see
`docs/code-walkthroughs/README.md`).

## Pruning rules

For the pruning automation and any agent that tidies this directory:

- **Retention:** 3 months.
- **Age:** read the `YYYY-MM-DD` prefix of the file or directory name. It is
  prunable when that date is more than 3 months before today.
- **Skip:** this `README.md`, and anything without a `YYYY-MM-DD` prefix. Report
  the unprefixed items instead of deleting them.
- **Delete with `git rm`.** History keeps every file. Recover one with
  `git log --diff-filter=D -- docs/archive/<name>` and then
  `git show <sha>^:docs/archive/<name>`.
- **Directories** (a spec with its own assets) are pruned whole, by the date in
  the directory name.
- **After pruning,** search `docs/` and `AGENTS.md` for links to the deleted
  files and fix or report each one.

Why 3 months: in this repo most source files change within a quarter, so an
older spec mostly describes code that has since been rewritten.
