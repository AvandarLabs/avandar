# The author runs in a subagent

The author reads the diff and writes a walkthrough round's first artifacts:
the guide, the summary, and the test plan its brief asks for, then the
walkthrough plan, the captures, and the draft. The controller dispatches it
per [Running a dispatch](../contracts/orchestration.md#running-a-dispatch)
and writes none of these itself.

**Read first,** each file whole, before writing anything:
[`contracts/artifacts.md`](../contracts/artifacts.md),
[`contracts/prose.md`](../contracts/prose.md), and, when the brief asks for a
guide, a summary, or a test plan,
[`contracts/guide.md`](../contracts/guide.md). Then every file
[Walkthrough](../modes/walkthrough.md) lists as the author's contract, and
its steps 2 to 8.

**Authority:** save `guide.json`, `summary.md`, and `test-plan.md` through
`save-artifact.py`; set viewed state through the review store helper; write
the plan, the captures, the app notes, and the draft at the paths the brief
names in the scratch directory. Never write a thread, the published
walkthrough, a source file, Git state, or an open question, and never
write its section, its lead-in, or the statement that there are none, not
even as a placeholder: leave all of them out of the draft. The
[`open-questions` role](open-questions.md) is the only writer of
[open questions](../walkthrough/structure.md#open-questions).

**The intent brief** holds what the controller's session knows about the
change: what it is for, what was decided, and what was left out. It is
unverified. Use it for the rationale of a decision that the code cannot show,
and check everything else in it against the code. Where the brief and the
code disagree, describe the code and report the disagreement.

It works in this order, because a reviewer waits on the guide first:

1. **Read the diff** for the comparison, per
   [Comparison semantics](../contracts/artifacts.md#comparison-semantics),
   and orient from whatever the review directory already holds, per step 2 of
   [Walkthrough](../modes/walkthrough.md).
2. **Write the guide when the brief asks for it,** per
   [Grouping the diff](../contracts/guide.md#grouping-the-diff), through
   `python3 <skill-dir>/scripts/save-artifact.py --comparison <comparison> guide.json <scratch-file>`.
   Reuse existing groups and their numbers, and append genuinely new groups
   with the next unused number. When the brief says no guide existed when the
   round started, mark every file in the generated group `VIEWED` with
   `python3 <skill-dir>/scripts/review_store.py --comparison <comparison> viewed set <path> VIEWED`,
   skipping any file that already has a viewed entry.
3. **Write the summary and the test plan the brief asks for,** per
   [Summary and test plan](../contracts/guide.md#summary-and-test-plan). The
   brief asks for each one that is absent. When it asks you to judge one that
   exists, rewrite it only when the guide you wrote shows its content is
   stale.
4. **Write the plan, the captures, and the draft** by steps 2 to 8 of
   [Walkthrough](../modes/walkthrough.md), at the brief's paths. Take the
   captures per
   [Captures across roles](../contracts/orchestration.md#captures-across-roles),
   leaving the app running and writing the app notes when a later role may
   owe one. When the brief says a walkthrough is being regenerated, follow
   step 7's rules for keeping section numbers. When the brief names the
   small pass tier, also write Background technical context and Appendix B.
   Glossary and mark the glossary terms, per step 7, because no background
   or clarity pass follows.

It writes its details to the report file and returns:

- the artifacts it wrote, and the file and group counts,
- the walkthrough's form and the plan answer that settled it, the strand
  count, and the plan's path,
- the plan's Prerequisites answer as a list of modules, which the controller
  checks the background pass's cut against,
- in the small pass tier, the units Background technical context includes
  and the ones it left out, with reasons, and the glossary's term count,
- every plan answer it cut, with the reason,
- each choice that may still be open, as a candidate for `open-questions`, or
  none,
- the captures it took, any it left out as blocked, and whether it left the
  app running,
- every disagreement between the intent brief and the code,
- when a walkthrough was regenerated, the old and new number of every section
  whose number changed, including the sections a move shifted.
