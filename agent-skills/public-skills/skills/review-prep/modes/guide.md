# Guide

Mark or unmark files viewed, regenerate the guide, or report viewed state.
Guide mode never edits source files, commits, writes threads, or touches the
walkthrough.

1. **Resolve the review** per
   [Resolving the review](../contracts/artifacts.md#resolving-the-review).
   When `guide.json` is absent, inspect the diff per
   [Comparison semantics](../contracts/artifacts.md#comparison-semantics),
   write the guide per
   [Grouping the diff](../contracts/guide.md#grouping-the-diff) and the
   summary and test plan per
   [Summary and test plan](../contracts/guide.md#summary-and-test-plan), as
   [Prepare](prepare.md) does inline, and skip the walkthrough and explainer
   threads.
2. **Apply the request** through the helper, per
   [Viewed state](../contracts/guide.md#viewed-state):
   - mark a file viewed:
     `python3 <skill-dir>/scripts/review_store.py --comparison <comparison> viewed set <path> VIEWED`;
   - mark a group viewed: the same command for each file in the group;
   - unmark a file: the same command with `UNVIEWED`.
3. Run `python3 <skill-dir>/scripts/review_store.py --comparison <comparison> viewed refresh`.
4. When `guide check-coverage <reviewDir>/guide.json` fails, regenerate the
   guide per
   [Regenerating the guide](../contracts/guide.md#regenerating-the-guide),
   preserving group numbers.
5. Rewrite `summary.md` or `test-plan.md` only when stale. Never touch the
   walkthrough.
6. **Report** per [Guide report](../contracts/reporting.md#guide-report).
