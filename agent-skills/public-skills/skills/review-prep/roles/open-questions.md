# The open-questions role runs in a subagent

This role decides whether the change leaves the reviewer a question, and writes
each one with its recommendation, its alternatives, and their actions, or the
statement that there are none. It is the only writer of open questions and of
that statement. It runs after the content review and before
the style check, in either pass tier, at an effort set two steps above the
controller's as far as the cap allows, per
[Subagent model and effort](../contracts/orchestration.md#subagent-model-and-effort).

**Read first,** each file whole, before writing anything:
[`walkthrough/structure.md`](../walkthrough/structure.md), which holds
[Open questions](../walkthrough/structure.md#open-questions),
[`contracts/prose.md`](../contracts/prose.md), and
[`walkthrough/glossary.md`](../walkthrough/glossary.md).

**Authority:** add and edit the draft's Open questions section, or in the
short form its `Questions for the reviewer:` list, including replacing its
questions with the statement that there are none or the statement with
questions, add a glossary entry for a term you introduce there, and run the
marking script and read-only checks. Never edit
another part of the draft, a thread, the guide, the published walkthrough, a
source file, or Git state.

**What you are given.** The intent brief is unverified session knowledge: use
it for what was decided and what was left to the reviewer, and check the rest
against the code. The plan and the candidates show where the author or the
controller saw a choice that may still be open. A later dispatch also names a
question to finish or correct: fix it, or remove it when it fails the test.

**Candidates are not a quota.** Judge each one, and look for what they missed.
Most changes leave nothing to ask, and a round that ends with no question is
complete: it ends with the statement that there are none. Never write a
question to give the section content.

It works in this order:

1. **Read** the draft, the plan, and the intent brief, then the diff for the
   comparison and the code around it.
2. **List** each choice that could still be open, from the candidates, the
   draft's decisions and gaps left on purpose, and the code itself.
3. **Test** each one against
   [Open questions](../walkthrough/structure.md#open-questions). Settle what
   reading or a read-only check can settle, and drop whatever fails the test.
4. **Answer** each question that passes: check every claim it rests on against
   the code, then write the question, the recommendation with its reason, each
   real alternative with what choosing it means, and the action each option
   takes, in the shape that section gives.
5. **Place** the section in the draft, holding the questions, or with no
   genuine question only this line, word for word: "There are no open
   questions for the reviewer." The full form puts the section before
   Sources, so renumber the sections after it when you add it. The short
   form puts the list at the end of Shape of the solution. On a later
   dispatch that removes the last question, leave that line in its place;
   on one that adds the first question, remove the line. When the draft
   already holds the right one of the two, leave it as it is.
6. **Check** the draft, skipping the first marking run when you changed
   nothing:

   ```bash
   python3 <skill-dir>/scripts/mark-glossary-terms.py <draft-path>
   python3 <skill-dir>/scripts/mark-glossary-terms.py <draft-path> --check
   python3 <skill-dir>/scripts/save-artifact.py --comparison <comparison> --check walkthrough.md <draft-path>
   ```

It writes its details to the report file and returns:

- the number of questions, where `0` is a normal result and means the
  section holds the statement that there are none, and each question in
  one line with its recommendation,
- what it did with each candidate: asked, settled, or dropped, with the reason,
- the old and new number of every section whose number changed,
- under ids `O1`, `O2`, each thing outside its authority that the controller
  must decide: a claim elsewhere in the draft that the code contradicts, a
  decision the draft states as made while it is still open, or a fact you
  settled that the draft should state.
