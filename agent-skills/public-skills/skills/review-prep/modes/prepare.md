# Prepare

The default mode: prepare the diff for its reviewer, as the diff's author. The
guide goes up first, because a reviewer reads it first. Explainer threads come
after the walkthrough, because they cite its sections.

1. **Resolve the review** per
   [Resolving the review](../contracts/artifacts.md#resolving-the-review).
   Then read whatever already exists in `reviewDir`: `guide.json`, the threads
   (`python3 <skill-dir>/scripts/review_store.py --comparison <comparison> threads list`),
   `summary.md`, `test-plan.md`, and `walkthrough.md`.
2. **Decide what is stale.**
   - The guide is current when `guide.json` and `guide.md` exist and
     `python3 <skill-dir>/scripts/review_store.py --comparison <comparison> guide check-coverage <reviewDir>/guide.json`
     passes. A current guide skips step 4, and step 5 then writes only files
     that are absent.
   - Units are uncovered when
     `python3 <skill-dir>/scripts/list-changed-units.py <comparison> --threads <reviewDir>/threads.json`
     lists any core unit, per
     [Coverage](../contracts/explainers.md#coverage).
   - When the guide is current, `summary.md`, `test-plan.md`, and
     `walkthrough.md` all exist, and no core unit is uncovered, the review is
     current. Rewrite nothing: if
     `<reviewDir>/pdfs/<pdfName>` is missing, render it with
     `python3 <skill-dir>/scripts/render-pdf.py --comparison <comparison>`,
     then send the navigation summary and stop.
3. **Inspect the diff** for the comparison, per
   [Comparison semantics](../contracts/artifacts.md#comparison-semantics).
4. **Write the guide** per
   [Grouping the diff](../contracts/guide.md#grouping-the-diff), saving it
   through `save-artifact.py`, which also writes `guide.md`:

   ```bash
   python3 <skill-dir>/scripts/save-artifact.py --comparison <comparison> guide.json <scratch-file>
   ```

   - Reuse existing groups and their numbers, and append genuinely new groups
     with the next unused number.
   - When no `guide.json` existed before this step, mark every file in the
     generated group `VIEWED` with
     `python3 <skill-dir>/scripts/review_store.py --comparison <comparison> viewed set <path> VIEWED`,
     skipping any file that already has a `viewed.json` entry.
5. **Write the summary and test plan** through `save-artifact.py` when they
   are absent, per
   [Summary and test plan](../contracts/guide.md#summary-and-test-plan). When
   they exist, rewrite either one only when the regenerated guide shows its
   content is stale.
6. **Write the walkthrough when missing.** When `walkthrough.md` does not
   exist, confirm `command -v markdown-to-pdf` succeeds, then run steps 2 to
   12 of [Walkthrough](walkthrough.md), which end by rendering the PDF. When
   it exists, leave it untouched, per
   [When a walkthrough is written](../SKILL.md#when-a-walkthrough-is-written),
   and render `<reviewDir>/pdfs/<pdfName>` only if the PDF is missing. When
   step 4 regenerated the guide because the diff changed, say in one line of
   the report that the walkthrough may be stale and that an explicit
   walkthrough request regenerates it.
7. **Write explainer threads** per
   [Explainer threads](../contracts/explainers.md#explainer-threads),
   appending threads only for core units that are still uncovered.
8. **Report** per [Prepare report](../contracts/reporting.md#prepare-report).

Prepare never edits source files, commits, pushes, or answers human comments.
When the summary shows threads awaiting an agent response, the report says so
in one line, as a separate step for whoever responds.
