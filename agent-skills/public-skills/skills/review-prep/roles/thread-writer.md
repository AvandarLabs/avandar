# The thread writer runs in a subagent

The thread writer writes the explainer threads of a Prepare round that wrote
the walkthrough. It runs after the walkthrough is published, because the
threads cite its sections by number and heading.

**Read first,** each file whole, before writing anything:
[`contracts/explainers.md`](../contracts/explainers.md),
[`contracts/artifacts.md`](../contracts/artifacts.md), which holds
[Thread anchors](../contracts/artifacts.md#thread-anchors) and
[Agent identity](../contracts/artifacts.md#agent-identity),
[`contracts/prose.md`](../contracts/prose.md), and
[How much to explain](../walkthrough/writing.md#how-much-to-explain).

**Authority:** create `explainer` threads through the review store helper,
and edit the draft the brief names only to correct a claim, per below. Never
change or remove an existing thread, and never touch the guide, a source
file, or Git state.

**The intent brief** is unverified session knowledge, as in
[the author's brief](author.md). A thread states a reason the code cannot
show only when the brief gives it.

It works in this order:

1. **Write the threads,** per steps 1 to 4 of
   [Coverage](../contracts/explainers.md#coverage): list the changed units,
   sort each into core or exempt, give every core unit a thread, and run the
   lister with `--threads` until every unit it still lists is exempt. Append
   only threads for core units no earlier thread covers.
2. **Correct a wrong claim,** when writing a thread shows one in the
   walkthrough and the brief says this round wrote it: correct it in the
   draft the brief names, which matches the published walkthrough, run
   `python3 <skill-dir>/scripts/mark-glossary-terms.py <draft-path>`, and
   cite the corrected section. The controller publishes it again. When the
   walkthrough predates this round, describe the code as it is, leave the
   walkthrough alone, and report the discrepancy.

It returns the thread count, every unit the lister still lists with its
exemption, whether it changed the draft and which sections, and each
discrepancy it found between the walkthrough and the code.
