# Walkthrough

Selected only by an explicit walkthrough request, and the only mode that
changes an existing `walkthrough.md`. Prepare runs it when no walkthrough
exists, per [Writing the walkthrough](prepare.md#writing-the-walkthrough).
Read-only with respect to source.

Writing a walkthrough is a controller round, per
[`contracts/orchestration.md`](../contracts/orchestration.md). The controller
runs steps 1 and 9 to 14. The `author` runs steps 2 to 8 in its own
subagent, per [`roles/author.md`](../roles/author.md), and the review passes
and `open-questions` each run in theirs.

**The author's contract.** The author reads these in full before step 2.
Together they are the contract the draft is written to. The controller does
not read them:

- [`walkthrough/planning.md`](../walkthrough/planning.md): the questions the
  plan answers before the draft starts.
- [`walkthrough/structure.md`](../walkthrough/structure.md): what a walkthrough
  is, what it may cite, its sections in order, and the rules that apply
  throughout.
- [`walkthrough/purpose.md`](../walkthrough/purpose.md) and
  [`walkthrough/manual-testing.md`](../walkthrough/manual-testing.md): the two
  parts the author writes besides the strands.
- [`contracts/prose.md`](../contracts/prose.md): the reader new to this code
  and factual prose, which every piece of prose the skill writes follows.
- [`walkthrough/writing.md`](../walkthrough/writing.md): flow, the cold-read
  test, and how much to explain.
- [`walkthrough/figures.md`](../walkthrough/figures.md): diagrams and
  screenshots.
- [`walkthrough/code-and-citations.md`](../walkthrough/code-and-citations.md):
  code excerpts, multi-step algorithms and pipelines, and citations.
- In the small pass tier only, the three files for the sections no pass
  writes in that pass tier:
  [`walkthrough/background-context.md`](../walkthrough/background-context.md),
  [`walkthrough/pass-background.md`](../walkthrough/pass-background.md), and
  [`walkthrough/glossary.md`](../walkthrough/glossary.md).

1. **Controller.** Resolve the review per
   [Resolving the review](../contracts/artifacts.md#resolving-the-review). No
   guide is required: a walkthrough can be the first file written for a
   comparison. Confirm `command -v markdown-to-pdf` succeeds before
   dispatching anything; when it fails, stop and give the remediation in
   [Prerequisites](../SKILL.md#prerequisites). Pick the pass tier, per
   [Pass tiers](#pass-tiers). Make the scratch directory, begin the round
   with that pass tier, and write the intent brief, per
   [Running a dispatch](../contracts/orchestration.md#running-a-dispatch) and
   [What each role is told](../contracts/orchestration.md#what-each-role-is-told).
   Then dispatch the author for steps 2 to 8, saying whether a walkthrough is
   being regenerated and which pass tier the round runs. In this mode it
   writes no guide, summary, or test plan.
2. Start from what the review directory already holds, then go past it.
   `guide.json`, the review threads, `summary.md`, `test-plan.md`, and the
   current `walkthrough.md` when one is being regenerated are optional
   orientation inputs, and whichever exist are a prepared map of this
   diff: read them first to orient, and to avoid re-deriving conclusions an
   earlier round already reached. None of it is required content, none of it
   is authoritative, and none of it is cited, per
   [The walkthrough stands alone](../walkthrough/structure.md#the-walkthrough-stands-alone). Verify
   anything you carry forward against the code, and treat a disagreement
   between an artifact and the code as a finding worth stating.
3. Read the full diff, then read the surrounding code the diff calls into and
   is called from. The walkthrough describes the system as it now stands, so
   unchanged collaborators are in scope for understanding even though they are
   out of scope for review.
4. Write the plan, per [`walkthrough/planning.md`](../walkthrough/planning.md):
   written answers to its questions about the change's architecture, UI and
   data design, lifecycles, algorithms, and decisions, the form they call
   for (full or short, per
   [Choosing the form](../walkthrough/planning.md#choosing-the-form)), and the
   strand list they lead to. Write it at the plan path the brief names; it is
   an input to the draft, never cited by it.
5. When regenerating, copy any reused images into the scratch
   `walkthrough-assets/`. Capture the changed states of user-visible changes,
   per [Screenshots](../walkthrough/figures.md#screenshots), and per
   [Captures across roles](../contracts/orchestration.md#captures-across-roles)
   leave the app running and write the app notes, because a later role may
   owe another capture and starts without your session.
6. Where a decision's rationale is not recoverable from the code or the intent
   brief, say so in the decision rather than inventing one. Write no open
   question, and no Open questions heading, lead-in, or statement that
   there are none, not even as a placeholder: the
   [`open-questions` role](../roles/open-questions.md) adds the section,
   after the content review, per
   [Open questions](../walkthrough/structure.md#open-questions). Report each
   choice that may still be open, as a candidate for it.
7. Write the draft at the draft path the brief names, in the form the plan
   chose, opening with the
   [prepared-date line](../walkthrough/structure.md#prepared-date) and then the
   [Blast radius](../walkthrough/structure.md#blast-radius) callout under the
   title, and including Purpose per [Purpose](../walkthrough/purpose.md) and
   Appendix A. Manual testing per [Manual testing](../walkthrough/manual-testing.md), each
   appendix after its page-break line per
   [Sections](../walkthrough/structure.md#sections) or
   [The short form](../walkthrough/structure.md#the-short-form), with the
   plan's strands in the plan's order. In the full pass tier, write the
   Background technical context heading and `## Appendix B. Glossary` with a one-line
   placeholder each, so section numbers are final from the first draft;
   steps 9 and 10 fill them, and when regenerating they replace the old
   content of both rather than edit it. Open questions gets no placeholder,
   per step 6, so Sources takes its final number only when step 12 adds
   that section. When regenerating, carry no part of the old Open
   questions section into the draft: step 12 decides it again. In the small pass tier, write both
   sections yourself, per [Pass tiers](#pass-tiers): Background technical
   context by the three steps of
   [`walkthrough/pass-background.md`](../walkthrough/pass-background.md) and
   the contract in
   [`walkthrough/background-context.md`](../walkthrough/background-context.md),
   and Appendix B per [`walkthrough/glossary.md`](../walkthrough/glossary.md),
   then run `python3 <skill-dir>/scripts/mark-glossary-terms.py <draft-path>`.
   When regenerating, keep each section's
   number where its content still fits, because earlier explainer threads cite
   those numbers; where the current section order forces a renumber, make it
   and return the old and new number of every section whose number changed.
   Do not touch the review threads, `guide.json`, `guide.md`, `viewed.json`,
   or any source file. When a
   strand is a pipeline or a multi-pass algorithm, read
   [`references/pipeline-explanation.md`](../references/pipeline-explanation.md)
   before writing that section.
8. Take the capture inventory, per
   [Screenshots](../walkthrough/figures.md#screenshots): starting from the
   plan's UI design answer, list every UI element the draft names, and capture, crop, or letter each one that is not
   exempt and has no capture yet, per
   [Crop and letter the capture](../walkthrough/figures.md#crop-and-letter-the-capture).
   Re-take any capture of a named element that is a bare full-window
   screenshot, under the same file name. A capture skipped for any reason short of a block, per
   [Screenshots](../walkthrough/figures.md#screenshots), is a capture still
   owed.
9. **Background context pass,** full pass tier only. Dispatch it per
   [Dispatching a review pass](#dispatching-a-review-pass) with
   [`walkthrough/pass-background.md`](../walkthrough/pass-background.md). It
   writes the section and reports the units it included and the ones it left
   out, with reasons. Judge the cut against the Prerequisites list the author
   returned: a needed unit left out becomes an `accept` row in the decision
   file step 10 writes.
10. **Clarity pass,** full pass tier only. Dispatch it per
    [Dispatching a review pass](#dispatching-a-review-pass) with
    [`walkthrough/pass-clarity.md`](../walkthrough/pass-clarity.md). It edits
    nothing, and reports proposals, heading renames and moves, questions, the
    UI elements it could not picture, and the glossary rows. Decide on every
    item and dispatch the reviser, per
    [Applying the clarity pass](#applying-the-clarity-pass). In the small pass
    tier the author already wrote both sections in step 7, so dispatch
    neither pass and go straight to step 11. `dispatch-record.py start`
    refuses a background or clarity dispatch in a small-tier round.
11. **Content review.** Dispatch it per
    [Dispatching a review pass](#dispatching-a-review-pass) with
    [`walkthrough/pass-content-review.md`](../walkthrough/pass-content-review.md).
    The snapshot `dispatch-record.py start` takes for it is the
    pre-content-review copy. It checks the draft for accuracy against the
    code, fixes what it finds, and reports each change with its evidence.
    Decide on every change, per
    [Deciding on a result](../contracts/orchestration.md#deciding-on-a-result).
    When you rejected any, dispatch a reviser with a decision file of
    `restore` rows and the snapshot's path. Otherwise run
    `python3 <skill-dir>/scripts/mark-glossary-terms.py <draft-path>` yourself
    and go on.
12. **Open questions.** Dispatch the `open-questions` role per
    [`roles/open-questions.md`](../roles/open-questions.md), with the inputs
    [What each role is told](../contracts/orchestration.md#what-each-role-is-told)
    lists, at the effort
    [Subagent model and effort](../contracts/orchestration.md#subagent-model-and-effort)
    gives it. Dispatch it in either pass tier, with or without candidates:
    whether there is anything to ask is its call, per
    [Open questions](../walkthrough/structure.md#open-questions). Either
    way it leaves the section in the draft, holding its questions or the
    statement that there are none. Decide on
    each `O` item it reports, and dispatch a reviser with the ones you accept.
13. **Style check,** always the last pass. Dispatch it per
    [Dispatching a review pass](#dispatching-a-review-pass) with
    [`walkthrough/pass-style-check.md`](../walkthrough/pass-style-check.md).
    It applies the closing checks, loops on the rendered PDF until every
    diagram is visually legible, and runs the marking script after its last
    edit. Do not skip it because the draft looks finished: looking finished
    to its author is the condition the phase exists to test. When it reports
    items outside its remit, such as a Background figure that splits across
    two pages, a missing or bare capture under check 6, or a plan answer under
    check 11 that is missing from the draft, decide them and dispatch a
    reviser with their decision file. An unfinished open question, a
    missing Open questions section, and a section holding both questions
    and the statement that there are none go to a new
    `open-questions` dispatch instead. Then run
    [The style confirmation](#the-style-confirmation) when the record says one
    is owed. Only a capture that is genuinely blocked stays out, with its
    one-sentence reason in the document. A coverage gap or a judgment call it
    reports goes into the step 14 report instead.

    Then publish. If the draft links local captures, run
    `python3 <skill-dir>/scripts/save-artifact.py --comparison <comparison> --assets-dir`,
    list the draft's links with `grep -o 'walkthrough-assets/[^)]*' <draft-path>`,
    and copy each linked image into the returned directory. Reuse a published
    image only when its bytes match. An image whose name is already published
    with other bytes gets a fresh name: copy it under that name and change
    only its link in the draft. Verify each link has a complete image at its
    destination. Immediately before the save below, refresh the prepared-date
    line with `python3 <skill-dir>/scripts/prepared-date.py --update <draft-path>`,
    which rewrites only that line to the local calendar day of this run:
    month, day, and year, with no time of day. Then publish the draft through
    `python3 <skill-dir>/scripts/save-artifact.py --comparison <comparison> walkthrough.md <draft-path>`.
    After that succeeds, run
    `python3 <skill-dir>/scripts/render-pdf.py --comparison <comparison>` to
    render the published walkthrough, and stop the app the app notes name.
14. **Report** from the subagents' returns, without reading the walkthrough:
    the plan's path, the form it chose and why, and every answer it cut. Then
    report the walkthrough's size beside the diff's in one line, so a
    walkthrough out of proportion to its change is visible: its words (from
    `wc -w <reviewDir>/walkthrough.md`) and printed pages (the last style
    run's preview count, labeled as the preview's), its strand count, and the
    summary line of
    `python3 <skill-dir>/scripts/list-changed-units.py <comparison>`,
    which counts the diff's changed units, files, and lines without tests or
    generated files. Then report the pass tier and the passes it ran, the
    section count (from `grep -c '^## ' <draft-path>`), which units the
    background context pass (or the author, in the small pass tier) included,
    what the clarity pass proposed and what you rejected (full pass tier
    only), what the content review changed and what you rejected, how many open
    questions `open-questions` asked (none means it wrote the statement
    that there are none) and which candidates it dropped, what the
    style check changed and whether its confirmation ran, the captures added
    and any left out as blocked, any section the deletion test shortened or
    removed, and any phase that did not complete.
    When a regeneration changed the number of a section that an existing
    explainer thread cites, list those threads by thread ID: match each old
    number as `§<number>` not followed by a digit or by a period and a digit
    in `python3 <skill-dir>/scripts/review_store.py --comparison <comparison> threads list`.
    Then give the dispatch table, per
    [The record](../contracts/orchestration.md#the-record), and end the
    response with a table naming the walkthrough and its co-located PDF. One
    row is expected; the table is there so the paths stand out at the end of
    a long reply.

    ```markdown
    | Walkthrough | Markdown | PDF |
    | --- | --- | --- |
    | <the document's H1 title> | `<absolute reviewDir>/walkthrough.md` | `<absolute reviewDir>/pdfs/<pdfName>` |
    ```

Contents:

- [Review passes](#review-passes)
- [Pass tiers](#pass-tiers)
- [Dispatching a review pass](#dispatching-a-review-pass)
- [Applying the clarity pass](#applying-the-clarity-pass)
- [The style confirmation](#the-style-confirmation)

## Review passes

A drafted walkthrough of a normal or large diff goes through four review
passes, each dispatched to its own subagent, one at a time and in this order. A
small diff runs only passes 3 and 4, per [Pass tiers](#pass-tiers). Each pass
reads the document the previous one left, and each is done by a reader who did
not choose the words.

| Order | Pass | Question it answers | What it changes |
| --- | --- | --- | --- |
| 1 | Background context (full pass tier only) | What code does a reader need to know to follow this change? | Writes the Background technical context section |
| 2 | Clarity (full pass tier only) | Can an engineer new to this code follow it? | Nothing. It reports proposals and the glossary; the controller decides and a reviser applies them |
| 3 | Content review | Is every claim true of the code? | Edits claims, reporting each change with its evidence. A reviser restores any the controller rejects |
| 4 | Style check | Does the document meet the walkthrough contract? | Edits style only. Always last |

Between the content review and the style check, step 12 dispatches the
`open-questions` role in either pass tier. It is not a review pass: it decides
what to ask the reviewer and writes it.

The background section and the glossary are new claims about the code, and the
clarity rewrites restate existing claims in new words, so the content review
runs after both and checks all of them. Content runs before style because a
heading polished to state a claim that turns out to be false is worse than the
vague heading it replaced, and because a sentence cut as a tell may have been
the only place a caveat was recorded.

## Pass tiers

Every pass re-reads the whole diff, so the number of passes scales the cost of
a walkthrough. Read the summary line of
`python3 <skill-dir>/scripts/list-changed-units.py <comparison>`, which counts
files and changed lines without tests, lockfiles, or generated files.

| Pass tier | When | Passes |
| --- | --- | --- |
| Small | Fewer than 400 changed lines (added plus removed) across fewer than 12 files, by that summary line | 3. Content review, then 4. Style check |
| Full | Anything else | All four, in order |

The controller picks the pass tier in step 1 from that one summary line,
which is a script's count, not a reading of the diff, and passes it to
`dispatch-record.py begin` as `--pass-tier small` or `--pass-tier full`. In
the small pass tier the author writes Background technical context and
Appendix B. Glossary itself, per step 7, so the walkthrough keeps every
section its contract requires. The content review then checks those sections
against the code as it would check a pass's output. A pass tier is not a
routing [tier](../contracts/orchestration.md#roles): it decides which passes
run, not which model runs them.

## Dispatching a review pass

Dispatch each pass to a fresh subagent, one at a time, per
[Running a dispatch](../contracts/orchestration.md#running-a-dispatch), which
sets the record and the brief, on the model and effort
[Subagent model and effort](../contracts/orchestration.md#subagent-model-and-effort)
gives the pass. Its role's inputs are:

- the branch and comparison the walkthrough describes, so it can read the diff
  itself rather than trusting the prose,
- for the style check, the absolute path of the plan, which its last closing
  check reads, and on a confirmation the sections that changed,
- the absolute path of its pass file under `walkthrough/`, told to read that
  file and every file it lists under **Read first**, in full, before doing
  anything else.

The pass file states what the subagent may change and what it reports. Do not
widen its authority in the dispatch, and do not give it anything
[What each role is told](../contracts/orchestration.md#what-each-role-is-told)
keeps from it.

## Applying the clarity pass

Read every proposal, heading rename, move, question, and UI element the pass
could not picture, and accept, correct, or reject each, per
[Deciding on a result](../contracts/orchestration.md#deciding-on-a-result).
Put the background units step 9 owes into the same decision file, so one
reviser applies both.

Then dispatch the reviser, per [`roles/reviser.md`](../roles/reviser.md), with
the decision file, the clarity pass's report, the plan, the intent brief, and
the app notes. It applies the accepted rows, takes a capture for each accepted
UI element, answers the accepted questions in the text or the figures, writes
the glossary into Appendix B, checks the draft against the plan, and runs the
marking script. A rejection is a normal outcome, and the content review that
follows checks the result against the code.

## The style confirmation

The style check stays the last pass. When the draft changed after it, because
a reviser or `open-questions` acted on the items it reported, dispatch the
style check once more as a confirmation run. `dispatch-record.py start` knows it is the confirmation,
refuses it when nothing changed, and prints the sections that changed; pass
those to the style check. It renders the whole document and applies its other
closing checks to those sections only.

Run at most one confirmation per round. Anything it still reports goes into
the step 14 report as open, not into another loop: `start` refuses a second
confirmation.
