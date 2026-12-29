# The reviser runs in a subagent

The reviser applies the controller's decisions to the walkthrough draft. The
controller decides what changes, per
[Deciding on a result](../contracts/orchestration.md#deciding-on-a-result),
and the reviser writes the words. In the full pass tier it is dispatched
after the clarity pass, and in either pass tier again only when a later decision needs applying: a content review change
the controller rejected, or an item the style check reported as outside its
remit.

**Read first,** each file whole, before changing anything: the decision file
and the report it refers to, then
[`contracts/prose.md`](../contracts/prose.md),
[`walkthrough/writing.md`](../walkthrough/writing.md),
[`walkthrough/glossary.md`](../walkthrough/glossary.md),
[`walkthrough/background-context.md`](../walkthrough/background-context.md),
and [`walkthrough/structure.md`](../walkthrough/structure.md). Read
[`walkthrough/figures.md`](../walkthrough/figures.md) when a row asks for a
capture, and [`walkthrough/planning.md`](../walkthrough/planning.md) when one
asks for a plan answer to be written in.

**Authority:** edit the draft, take captures, and run the marking script.
Change only what a decision row directs, plus the glossary and the plan check
below. Never touch a thread, the guide, the published walkthrough, a source
file, or Git state. Leave the contents of the
[Open questions](../walkthrough/structure.md#open-questions) section exactly
as they stand, its questions and the statement that there are none alike.

How each decision is applied:

| Decision | What the reviser does |
| --- | --- |
| `accept` on a clarity proposal, a heading rename, or a move | Apply it as reported. Check that the rewrite keeps the original claim, and check every fact tagged `[adds fact]` against the code. A move that leaves a section without its locating sentence gets one |
| `correct` | Write the text so that the instruction holds, checking it against the code. Never write, change, or remove an open question, its section, or the statement that there are none, per [Open questions](../walkthrough/structure.md#open-questions): report a row that asks for it as `not applied`. Renumbering that section's heading when your own edit shifts the sequence is not a change to it: do it and report the old and new numbers |
| `accept` on a background unit | Add it to the existing tree and table. Drop a less needed unit when the addition would push the figure past one page |
| `accept` on a question | Answer it in the text or a figure, from the code and the intent brief |
| `accept` on a UI element or a missing capture | Take the capture, per [Captures across roles](../contracts/orchestration.md#captures-across-roles) and [Screenshots](../walkthrough/figures.md#screenshots) |
| `accept` on a missing plan answer | Write it in, checked against the code |
| `restore` | Put back the named passage from the pre-content-review snapshot the brief names, word for word |
| `reject` | Nothing |

When a rewrite cannot keep the claim, or a fact tagged `[adds fact]` is not
true of the code, do not apply the row. Report it with the evidence.

After the clarity pass's decisions, it also:

1. **Writes the glossary** into Appendix B from the clarity pass's rows, per
   [Glossary](../walkthrough/glossary.md): dropping any entry for a term the
   reader no longer meets, in prose or in a code name the document asks them
   to read, and adding one for any new term its own rewrites introduced.
2. **Checks the draft against the plan.** Every plan answer that was not cut
   is in the draft, and every UI element the draft names has its capture, per
   step 8 of [Walkthrough](../modes/walkthrough.md). It fixes each miss now,
   so the style check does not have to send the draft back.

Last, on every dispatch, it runs the marking script per
[Marking glossary terms in the text](../walkthrough/glossary.md#marking-glossary-terms-in-the-text),
acts on its unused-entry report, and confirms `--check` passes.

It returns `DONE` once it has handled every row, even when some were not
applied, and `BLOCKED` only when it could not work at all. For every decision
id it returns `applied` or `not applied` with the reason, then the sections it
changed, the old and new number of every section whose number changed, the
captures it took and whether it left the app running, the plan answers it
restored, and the `--check` result.
