# Diff guide and viewed state

The guide is a complete, stable partition of the current diff into review
groups. `guide.json` is the only guide file anyone writes, and `guide.md` is
rendered from it. Viewed state lives in `viewed.json`; viewed and remaining
counts are computed from it on demand, never stored in the guide.

Contents:

- [Grouping the diff](#grouping-the-diff)
- [The structured guide](#the-structured-guide)
- [The rendered guide](#the-rendered-guide)
- [Viewed state](#viewed-state)
- [Regenerating the guide](#regenerating-the-guide)
- [Summary and test plan](#summary-and-test-plan)

## Grouping the diff

Every file in the diff appears exactly once in `guide.json`. Group files by
one cohesive concern, and order groups so earlier groups give context for
later ones. Prefer small groups when a natural seam exists, but do not split a
cohesive change merely to reduce its file count.

A group's `n` is its stable identity for the life of the review. Preserve
every existing group's number, and give a genuinely new group the next unused
number. The array order is the review order, which may differ from `n`.

Put generated and non-reviewable files, such as lockfiles, generated types,
and compiled catalogs, in one final group with `kind: "generated"` and the
name `Generated: review not required`. Write no explainer threads for them.

## The structured guide

```json
{
  "version": 1,
  "comparison": "develop",
  "generatedAt": "2026-12-06T12:00:00Z",
  "groups": [
    {
      "n": 1,
      "kind": "bug",
      "ticket": "PP-39",
      "name": "mixed-media child ordering",
      "orient": "One-line orientation for the reviewer.",
      "files": [{ "path": "src/a.ts", "tag": "assigns sibling order at save" }]
    },
    {
      "n": 2,
      "kind": "generated",
      "ticket": null,
      "name": "Generated: review not required",
      "orient": "",
      "files": [{ "path": "pnpm-lock.yaml", "tag": "lockfile" }]
    }
  ]
}
```

- `comparison` equals the resolved comparison; `save-artifact.py` refuses any
  other value.
- `generatedAt` is stamped by `save-artifact.py`, which replaces whatever the
  source holds.
- `kind` is a short label such as `feature`, `bug`, `refactor`, or
  `generated`. `ticket` is a tracker reference or `null`. `orient` is one line,
  or empty.
- Each `path` is an exact repository-relative path, and each `tag` states the
  file's role in at most six words.
- The paths partition the diff exactly. `save-artifact.py` runs the helper's
  `guide check-coverage` on a staged copy and refuses a guide that misses a
  diff file or names one outside the diff, printing the `missing` and `extra`
  lists.

## The rendered guide

`save-artifact.py` writes `guide.md` every time it writes `guide.json`, by
rendering it with `scripts/render-guide.py` and the branch name that
`resolve-dir` returned:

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

The ` · <ticket>` part is omitted when `ticket` is null, and the orient
paragraph when `orient` is empty. Pipes in table cells are escaped as `\|`.
`guide.md` carries no thread counts or status columns: viewers compute those
live, and any copy would go stale the moment a reviewer or another tool writes
threads or viewed state.

## Viewed state

`viewed.json` holds an entry for each file someone has marked, in one of three
states:

| State | Meaning |
| --- | --- |
| `VIEWED` | Viewed, with the file's content hash at that moment |
| `UNVIEWED` | Explicitly not viewed |
| `DISMISSED` | Viewed earlier, and the file has changed since |

Write it only through the helper:

```bash
python3 <skill-dir>/scripts/review_store.py --comparison <comparison> viewed set <path> VIEWED
python3 <skill-dir>/scripts/review_store.py --comparison <comparison> viewed set <path> UNVIEWED
python3 <skill-dir>/scripts/review_store.py --comparison <comparison> viewed refresh
```

`viewed refresh` moves every `VIEWED` file whose content changed to
`DISMISSED`. A file with no entry is not viewed.

- When the guide is first written for a comparison, so no `guide.json`
  existed before, mark every file in the generated group `VIEWED`, skipping
  any file that already has an entry, so generated files never inflate the
  remaining count.
- Reviewable files are the files outside the generated group. Answer "what is
  viewed?" and "what remains?" from `viewed.json` and the guide at the moment
  someone asks, never from a stored count.

## Regenerating the guide

Guide mode, and Prepare when the diff changed, regenerate the guide the same
way:

1. Re-derive the complete file roster from the diff.
2. Reuse existing groups and their numbers, and append only genuinely new
   groups with the next unused number. Drop a group only when none of its
   files remain in the diff.
3. Save `guide.json` through `save-artifact.py`, which re-renders `guide.md`
   and refuses a guide that does not partition the diff.
4. Run `viewed refresh`, so files changed since they were viewed show as
   `DISMISSED`.

## Summary and test plan

Write `summary.md` and `test-plan.md` for a new review. Rewrite either one
only when the regenerated guide shows its content is stale.

The summary is one to three lines, each a `- ` bullet holding one high-level
sentence about the diff. No file inventories and no test steps.

The test plan is a numbered list of concrete manual steps. Include exact
paths, clicks, and commands. Put commands in fenced code blocks, and literal
text the user must copy in blockquotes or another isolated markdown block.
