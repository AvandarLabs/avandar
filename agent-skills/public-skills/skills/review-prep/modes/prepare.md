# Prepare

The default mode: prepare the diff for its reviewer, as the diff's author. The
guide goes up first, because a reviewer reads it first. Explainer threads come
after the walkthrough, because they cite its sections.

A Prepare that finds no walkthrough writes one, and is then a controller
round: follow [Writing the walkthrough](#writing-the-walkthrough) after step
2. Any other Prepare runs every step below in this session.

1. **Resolve the review** per
   [Resolving the review](../contracts/artifacts.md#resolving-the-review).
2. **Decide what is stale.**
   - The guide is current when `guide.json` and `guide.md` exist and
     `python3 <skill-dir>/scripts/review_store.py --comparison <comparison> guide check-coverage <reviewDir>/guide.json`
     passes. A current guide skips step 5, and step 6 then writes only files
     that are absent.
   - When `walkthrough.md` does not exist, confirm
     `command -v markdown-to-pdf` succeeds, then follow
     [Writing the walkthrough](#writing-the-walkthrough) instead of steps 3
     to 9.
   - Units are uncovered when
     `python3 <skill-dir>/scripts/list-changed-units.py <comparison> --threads <reviewDir>/threads.json`
     lists any core unit, per
     [Coverage](../contracts/explainers.md#coverage).
   - When the guide is current, `summary.md` and `test-plan.md` exist, and no
     core unit is uncovered, the review is current. Rewrite nothing: if
     `<reviewDir>/pdfs/<pdfName>` is missing, render it with
     `python3 <skill-dir>/scripts/render-pdf.py --comparison <comparison>`,
     then send the navigation summary and stop.
3. **Read what already exists** in `reviewDir`: `guide.json`, the threads
   (`python3 <skill-dir>/scripts/review_store.py --comparison <comparison> threads list`),
   `summary.md`, `test-plan.md`, and `walkthrough.md`.
4. **Inspect the diff** for the comparison, per
   [Comparison semantics](../contracts/artifacts.md#comparison-semantics).
5. **Write the guide** per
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
6. **Write the summary and test plan** through `save-artifact.py` when they
   are absent, per
   [Summary and test plan](../contracts/guide.md#summary-and-test-plan). When
   they exist, rewrite either one only when the regenerated guide shows its
   content is stale.
7. **Leave the walkthrough untouched,** per
   [When a walkthrough is written](../SKILL.md#when-a-walkthrough-is-written),
   and render `<reviewDir>/pdfs/<pdfName>` only if the PDF is missing. When
   step 5 regenerated the guide because the diff changed, say in one line of
   the report that the walkthrough may be stale and that an explicit
   walkthrough request regenerates it.
8. **Write explainer threads** per
   [Explainer threads](../contracts/explainers.md#explainer-threads),
   appending threads only for core units that are still uncovered.
9. **Report** per [Prepare report](../contracts/reporting.md#prepare-report).

## Writing the walkthrough

A controller round, per
[`contracts/orchestration.md`](../contracts/orchestration.md): the session
writes none of the artifacts.

1. **Begin.** Pick the pass tier, per
   [Pass tiers](walkthrough.md#pass-tiers). Make the scratch directory, begin
   the round with `--mode prepare` and that `--pass-tier`, and write the
   intent brief, per
   [Running a dispatch](../contracts/orchestration.md#running-a-dispatch) and
   [What each role is told](../contracts/orchestration.md#what-each-role-is-told).
2. **Dispatch the author,** per [`roles/author.md`](../roles/author.md). Ask
   it for the guide when step 2 found it stale or absent, for `summary.md` and
   `test-plan.md` when absent, and to judge an existing one against a guide
   it regenerated. Tell it whether a guide existed when the round started
   and which pass tier the round runs.
   The same dispatch writes the plan, the captures, and the draft, by steps 2
   to 8 of [Walkthrough](walkthrough.md).
3. **Run steps 9 to 13 of [Walkthrough](walkthrough.md):** the review
   passes the pass tier runs and the `open-questions` dispatch, each in its own
   subagent, your decision on each result, the style confirmation when one is
   owed, and publishing.
4. **Dispatch the thread writer,** per
   [`roles/thread-writer.md`](../roles/thread-writer.md), telling it that
   this round wrote the walkthrough. Give it the `pendingThreads` path from
   `start`. Check coverage with the pending batch per
   [Acceptance checks](../contracts/orchestration.md#acceptance-checks).
   Continue only when `finish` returns `done` and `acceptedThreads`. A wrong
   claim it reports in the
   [Open questions](../walkthrough/structure.md#open-questions) section,
   in a question or in the statement that there are none, goes to a new
   `open-questions` dispatch.
   If the draft changed, publish it again and render the PDF per step 13 of
   [Walkthrough](walkthrough.md) before appending the accepted batch once.

   ```bash
   python3 <skill-dir>/scripts/review_store.py --comparison <comparison> threads create --input <acceptedThreads> >/dev/null
   ```

   Skip the command for an empty batch. If publication fails, stop and
   report the failed step and accepted batch path. Check the store before
   retrying an interrupted append to avoid duplicates.
5. **Report** per [Prepare report](../contracts/reporting.md#prepare-report).

Prepare never edits source files, commits, pushes, or answers human comments.
When the summary shows threads awaiting an agent response, the report says so
in one line, as a separate step for whoever responds.
