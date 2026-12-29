# The style check runs in a subagent

The last review pass, per [Review passes](../modes/walkthrough.md#review-passes), dispatched once the
content review's changes have been accepted or rejected. No other pass runs
after it: only its own confirmation run, when a later fix changes prose,
headings, or diagrams, per
[The style confirmation](../modes/walkthrough.md#the-style-confirmation).
It reads the document against the walkthrough contract and fixes what it
finds, so the pass is done by a reader who did not choose the words. The
controller dispatches it with the walkthrough's path, the branch and
comparison, and this file's path.

**Read first,** each file whole, before changing anything: this file, which ends with
the [Closing checks](#closing-checks), then every contract file it checks
against: [`structure.md`](structure.md), [`purpose.md`](purpose.md),
[`background-context.md`](background-context.md),
[`manual-testing.md`](manual-testing.md), [`glossary.md`](glossary.md),
[`figures.md`](figures.md), [`code-and-citations.md`](code-and-citations.md),
[`writing.md`](writing.md), and [`contracts/prose.md`](../contracts/prose.md).

**Authority:** edit the scratch draft and render preview PDFs in scratch.
The controller publishes the walkthrough and its companion PDF after this
pass.

**On a confirmation run** the controller names the sections that changed
since the last style check, per
[The style confirmation](../modes/walkthrough.md#the-style-confirmation). Run
the diagram loop on the whole document, because a change moves every later
page break, and closing check 10. Apply the other closing checks to the named
sections only.

It runs the marking script after its last edit and before its last render, per
closing check 10, and returns the list of changes it made and anything it
judged out of scope.

**Its remit is style, never substance.** It may rewrite a heading, cut a tell,
retitle a caption, add a missing diagram key, reflow a diagram, and correct a
highlight spec. It may not change a technical claim, add or remove a decision,
an open question, the Open questions section, or the statement that there
are none, or alter the meaning of any sentence. Nor may it shorten a
heading or sentence by dropping a qualifier or a phrase that grounds a term for
a new reader: clarity outranks brevity, per
[Writing for a reader new to this code](../contracts/prose.md#writing-for-a-reader-new-to-this-code).
When a passage reads badly because the underlying claim is unclear, it reports
that rather than guessing at a fix.

Contents:

- [The diagrams are checked visually, in a loop](#the-diagrams-are-checked-visually-in-a-loop)
- [Closing checks](#closing-checks)

## The diagrams are checked visually, in a loop

Every rule in [Diagrams](figures.md#diagrams) is about what a reader sees, and none of
them can be verified by reading mermaid source. Overlapping labels, a node whose
text breaks mid-identifier, an edge label sitting on top of an edge: all of them
are invisible in the fence and obvious on the page. So the subagent renders and
looks.

The loop:

1. Confirm the referenced images exist in `walkthrough-assets/` next to
   the scratch draft. Render a preview PDF in scratch:

   ```sh
   markdown-to-pdf <draft-path> --out <scratch-preview-path> --compact
   ```

   Use a new preview path for each render. The published artifacts remain
   in the review directory for the controller to update after review.
2. Find the pages that carry diagrams, for example by searching each
   caption's text with `pdftotext -f N -l N <pdf> -`, rasterize them with
   `pdftoppm -r 80 -png -f N -l N <pdf> <prefix>` into a scratch directory
   outside the review directory, and **look at each image**.
3. Judge each diagram against three things, all of them visual:
   - **No overlap.** No label over another label, over a node, or over an edge.
   - **No awkward break.** A label must not break mid-word, mid-identifier, or
     leave a single word stranded on its own line.
   - **Legible type.** Diagram labels a little under body text, never so small
     that the reader would lean in.
4. Fix what failed and go back to step 1. Keep looping until every diagram
   passes or a diagram has gone three rounds without improving, then report
   how many rounds it took and which diagrams still fail.

**Only two levers are permitted, and the diagram's text content is not one of
them.** The wording of every node and edge label is the author's and must
survive the check word for word; only where a line breaks inside it may move.
What may change:

- **Type size**, via a `%%{init: {'themeVariables': {'fontSize': '20px'}}}%%`
  line, up or down from mermaid's default of 16px. A diagram scaled to fit the
  page height prints at the same size whatever this says, so for a tall
  diagram the layout lever is the one that works.
- **Layout**: `TD` versus `LR`, where a line breaks inside a label (`<br/>`),
  the label wrapping width (`wrappingWidth`), node ordering, splitting one
  diagram into two, or spacing through `nodeSpacing` and `rankSpacing`.

If a diagram cannot be made legible by those two levers alone, the subagent
says so and leaves it, rather than rewriting a label to make the problem go
away.

## Closing checks

Ten passes over the finished draft, before handing it over. Each catches a
class of defect that reading the document top to bottom does not.

This subagent runs them, and only after the content review has settled, per
[Review passes](../modes/walkthrough.md#review-passes). The author of a
document is the worst reader of it: having just chosen every
sentence, they read the intent rather than the text, and the tells in
[Factual prose](../contracts/prose.md#factual-prose) are exactly what an author cannot see in their
own draft.

1. **Find every fact the document states twice, and confirm the copies agree.**
   A walkthrough is full of deliberate duplication, and every instance of it is
   somewhere a later edit can go stale silently. There is no lint for this: the
   document stays valid Markdown and reads fine, and only the two copies
   disagree. Known instances, all of which have bitten:

   - A count in the prose against what the section actually lists. "Two
     unrelated corrections rode along" above a section listing four.
   - A highlight spec against the printed snippet. Count the snippet's lines and
     confirm each number in the spec lands on the line you mean; an off-by-one
     shades the wrong line and nothing else will tell you.
   - A claim that carried a citation, after the sections moved. A shrinking
     Sources list is the symptom.
   - The section number on each Purpose bullet against the sections
     delivered, and one bullet per strand.
   - A section cross-reference (`§4.2`) against where that content now lives.
   - The Glossary against the body: an entry for a term the body no longer
     uses, which the marking script reports, or a term the body leans on with
     no entry.
   - The Background tree against the table under it: every unit in the tree
     has a row, and every row's subject is in the tree. A function named
     inside a row is not a unit and needs no node.

2. **Audit the coverage,** per the checklist in item 4 of
   [Sections](structure.md#sections): walk it against every strand and confirm where each
   item landed, saying so when an item does not apply. In
   [the short form](structure.md#the-short-form), walk it against Shape of
   the solution instead, and confirm each item after its explanation keeps
   the length [the short form](structure.md#the-short-form) sets: a decision
   in at most two sentences, a scope boundary in one, and each part of a
   question in one or two, besides its action. Shorten an item that runs
   longer without dropping its claim, or report it when it cannot be
   shortened. Cut a decision that only restates a question, or that rejects an
   alternative nobody would choose.

3. **Read only the headings and each section's first sentence.** If that alone
   does not tell the story of the change, the structure is wrong, and no detail
   inside the sections will fix it. For a section covering a pipeline or a
   multi-step algorithm, confirm it opens on the structural fact rather than on
   step one, and that each guarantee it claims has its own heading, per
   [Explaining a multi-step algorithm or pipeline](code-and-citations.md#explaining-a-multi-step-algorithm-or-pipeline).

4. **Cover the caption box and read each diagram cold,** per
   [A diagram must stand alone](figures.md#a-diagram-must-stand-alone). Every node and
   edge label must resolve without the surrounding prose. Any label that is a
   single word, an acronym, or a bare identifier requires a row in the diagram
   key; a missing key is a defect, not a stylistic preference. Then confirm the
   box itself per [The caption box](figures.md#the-caption-box): directly under
   the fence, caption sentence first, then the key table. Then check the shape per
   [Size a diagram by its shape](figures.md#size-a-diagram-by-its-shape-not-by-shrinking-its-type):
   a diagram wider than it is tall wastes the page and prints small type. Then
   check the budget per
   [A figure never spans two pages](figures.md#a-figure-never-spans-two-pages): a long
   key shrinks the drawing it exists to explain.

5. **Audit the writing contract.** Read the headings and every bold lead-in
   without the body, and confirm each names a checkable claim that a new
   reader can parse without the glossary, rather than a topic, a metaphor, or
   a glossary term standing in for a description. Rewording one for that
   reason is style; the claim it states must not change.
   Check every solved-problem section for `The Problem` and `The Solution`,
   every repository code excerpt for its project-relative file label AND its
   enclosing signature, and every paragraph and caption against
   [Factual prose](../contracts/prose.md#factual-prose). Then read the draft once more, sentence by
   sentence, looking only for the tells in that table. They cluster at the
   start of sections and in the sentence before a diagram, but a tell buried
   mid-paragraph is just as much a defect; the clustering is where to expect
   more of them, not where to stop looking. A label attached to an
   enumeration's lead-in clause is easy to skip on a skim read precisely
   because it sits mid-sentence rather than as the sentence's main claim.

6. **List every UI element the document names,** and confirm each
   non-obvious one has its zoomed-in or annotated capture, per
   [Name a UI element, show the UI element](figures.md#name-a-ui-element-show-the-ui-element),
   and that no capture of a named element is a bare full-window screenshot,
   per [Crop and letter the capture](figures.md#crop-and-letter-the-capture).
   A sentence saying a capture was not taken counts as a miss unless it names
   a block, per [Screenshots](figures.md#screenshots). Report every miss
   rather than fixing it, each under an id, `S1`, `S2`: this pass cannot drive
   the app, so a reviser takes the capture, and a confirmation run follows
   when that adds or changes a caption or other prose.

7. **Run the deletion test on every section,** per
   [How much to explain](writing.md#how-much-to-explain): name what a reviewer would get
   wrong if the section were not there. A section that cannot produce that
   answer is narration and comes out, whatever its subject. Run it on the
   longest sections first, where the answer is least likely to cover the whole
   length. The Open questions section is exempt, per
   [Open questions](structure.md#open-questions): it stays even when it
   holds only the statement that there are none, because that statement is
   the reader's evidence that the phase ran.

8. **Check the opening sections and the appendices against their contracts.**
   Purpose and Background technical context come first, in that order, and
   after the last numbered section come Appendix A. Manual testing and
   Appendix B. Glossary, in that order, each heading directly after its page-break line, per
   [Sections](structure.md#sections). In
   [the short form](structure.md#the-short-form), the only numbered sections
   are Purpose, Background technical context, and Shape of the solution.
   The Open questions section stands in its place, before Sources in the
   full form and as its lead-in at the end of Shape of the solution in
   [the short form](structure.md#the-short-form), per
   [Open questions](structure.md#open-questions). Report a missing Open questions section
   under an id, and never write it or the statement that there are none:
   a new `open-questions` dispatch supplies it. When the section holds
   that statement, leave the line word for word, and confirm no numbered
   question stands with it. Report a section holding both under an id.
   Renumbering the section's heading to keep the sequence is style.
   Rewording the statement is not. Every open question has a
   recommendation and an alternative, each ending with its action, per
   [Open questions](structure.md#open-questions). Report one that does
   not, under an id, because supplying any of them adds a claim.
   Purpose is one problem paragraph and one bullet per strand (in the short
   form, one per change, with no section numbers), and every bullet passes
   [Purpose](purpose.md): it leads with a verb, says what changes rather than
   how, and fits one sentence of about 25 words. Read the bullets alone and
   confirm a reviewer could say what the change does without reading further.
   No glossary definition uses a term that would itself need defining, per
   [Glossary](glossary.md). No Background row runs past two sentences, per
   [Background technical context](background-context.md). Both tables
   and the whole of Manual testing sit inside a `<small>` wrapper. The
   prepared-date line is the first non-blank line after the title, in the
   form `scripts/prepared-date.py` prints: month, day, and year, and no time
   of day. The
   [Blast radius](structure.md#blast-radius) callout sits after that line
   and before section 1, exactly as `scripts/blast-radius.py` prints it. Every Manual testing step is runnable as
   written, setup comes first, and each fixed defect has its before-and-after,
   per [Manual testing](manual-testing.md).

9. **Confirm the document stands alone,** per
   [The walkthrough stands alone](structure.md#the-walkthrough-stands-alone). Search it for
   `ava-review`, `guide`, `group`, `review threads`, `test plan`, `thread`,
   `explainer`, and absolute paths, and remove every pointer to something a
   reader of the pull request cannot open. A sentence that mentions the
   explainer threads, or leaves something to them, comes out whole. There is
   no reading-order section.

10. **Confirm the glossary markers and scratch preview are current,** per
    [Marking glossary terms in the text](glossary.md#marking-glossary-terms-in-the-text).
    Run `mark-glossary-terms.py` after the last edit, then again with
    `--check`, which must pass. Act on every entry it reports as unused. Skim
    the markers on everyday words and confirm each marks the glossary's
    meaning; where one does not, qualify the entry's term or reword the
    sentence, then run the script again. Once `mark-glossary-terms.py --check`
    passes, render one final scratch preview from the marked draft and
    return its page count and path to the controller.

11. **Check the draft against the plan,** when the controller gave you its path,
    per [Planning the walkthrough](planning.md). Every lifecycle it lists has
    a `stateDiagram-v2`, every decision it lists appears in Decisions with its
    rejected alternative and the evidence that would reverse it, and every
    other answer it did not cut lands in a strand. In the short form, the
    document has the short form's sections, every answer the plan did not cut
    lands in Shape of the solution, and a decision needs only its choice and
    the alternative it rejected. Report each miss rather
    than fixing it, each under an id: restoring a dropped answer adds a claim,
    which is outside this pass's remit.
