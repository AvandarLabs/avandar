# Summary

Summary mode is explicit-only and read-only.

1. Resolve the review per
   [Resolving the review](../contracts/artifacts.md#resolving-the-review).
2. Run
   `python3 <skill-dir>/scripts/review-summary.py --comparison <comparison>`
   and output only its block, per
   [Navigation summary](../contracts/reporting.md#navigation-summary).
3. Exit code 3 means no review is prepared for the comparison: report that in
   one line and offer Prepare.

Summary mode writes nothing: no artifacts, no `viewed.json`, no threads, and
no source files.
