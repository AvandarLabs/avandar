---
name: review-prep
description: Use when preparing a branch or working-tree diff for code review, including writing the diff guide, summary, manual test plan, explainer threads, or an as-built walkthrough with a compact PDF, managing the guide and viewed files, reprinting the review summary, or pruning review state left by deleted branches. Writes only tool-agnostic review files under the XDG state directory.
---

# Review Prep

Prepare a diff for review as its author, writing only the review files that
`scripts/review_store.py` resolves under the XDG state directory.
