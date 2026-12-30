# Reporting

What each mode sends in chat. Every report is raw markdown, follows
[the prose rules](prose.md), and never pastes JSON, the guide, or a file
table. The navigation summary and its notes run at most 30 lines; a
walkthrough report and its dispatch table are separate parts after them.

When a report recommends something or offers a choice, it says what each option
takes, with the action labels in
[Open questions](../walkthrough/structure.md#open-questions): nothing, work
before merging, or work after merging.

## Navigation summary

Prepare ends with the navigation summary, and Summary mode prints only it:

```bash
python3 <skill-dir>/scripts/review-summary.py --comparison <comparison>
```

Send its output as it is, without a fence. Its shape:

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
- `✅` marks a file viewed with matching content, `⚠️` a file changed since it
  was viewed, and an unviewed file has no mark.
- When the per-file roster would pass 30 lines, the script prints one line per
  group instead: file count, thread count, and viewed count.
- Exit code 3 means no `guide.json` exists for the comparison.

## Prepare report

Send the navigation summary. Then add one line for each of these that
applies:

- the guide was regenerated because the diff changed, so the walkthrough may
  be stale, and an explicit walkthrough request regenerates it;
- open threads are awaiting a response to human comments, which is a separate
  step for whoever responds;
- an explainer thread found a discrepancy in a walkthrough this run did not
  write.

When this run wrote the walkthrough, follow the summary with the walkthrough
report from step 14 of [Walkthrough](../modes/walkthrough.md), which gives the
dispatch table from
[The record](orchestration.md#the-record) just before its closing table of
paths. Its words come from `wc -w` on the published walkthrough, and its pages
from the last style run's preview, labeled as the preview's.

## Guide report

One or two lines: viewed files out of reviewable files, fully viewed groups,
and files changed since they were viewed (`DISMISSED`). Do not paste the guide.

## Cleanup report

Name the `repoBucket` and every removed directory, or say that nothing was
stale.
