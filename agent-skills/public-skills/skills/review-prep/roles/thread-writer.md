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

**Authority**. Write new explainers only to the `pendingThreads` scratch
file in the brief. Edit the draft only to correct a claim. Never run
`threads create`, change the review store, or touch the guide, a source
file, or Git state.

**The intent brief** is unverified session knowledge, as in
[the author's brief](author.md). A thread states a reason the code cannot
show only when the brief gives it.

It works in this order:

1. **Write the threads,** per steps 1 to 4 of
   [Coverage](../contracts/explainers.md#coverage): list the changed units,
   sort each into core or exempt, and check existing coverage with
   `--threads <reviewDir>/threads.json`. Write one JSON array of new
   explainers for uncovered core units to `pendingThreads`, or `[]` if
   none are owed. Run the same check with `--pending-threads <pendingThreads>`
   added until every remaining unit is exempt.
2. **Correct a wrong claim,** when writing a thread shows one in the
   walkthrough and the brief says this round wrote it: correct it in the
   draft the brief names, which matches the published walkthrough, run
   `python3 <skill-dir>/scripts/mark-glossary-terms.py <draft-path>`, and
   cite the corrected section. Only after acceptance does the controller republish
   the corrected draft and append the batch. When the
   walkthrough predates this round, describe the code as it is, leave the
   walkthrough alone, and report the discrepancy. Never add, change, or remove
   an open question, its section, or the statement that there are none, per
   [Open questions](../walkthrough/structure.md#open-questions): report a wrong
   claim in that section instead.

It returns the thread count, every unit the lister still lists with its
exemption, whether it changed the draft and which sections, and each
discrepancy it found between the walkthrough and the code.
