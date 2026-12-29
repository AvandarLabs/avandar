# Walkthrough contract

The walkthrough is the as-built design document for one change: the theory of
the change, written to be read before any code. It is indexed by idea, not by
file. It explains the change's architecture, its design (the UI, the data model,
and how data flows), and its algorithms. It does not explain every unit the
diff touches: that is the explainer threads' job, per
[Explainer threads](../contracts/explainers.md#explainer-threads), and a
walkthrough that goes file by file or unit by unit is longer and no more
useful. The guide answers "where do I go next", a thread answers "why is this
line like this", and the walkthrough answers "what is this change, and why is
it shaped this way".

The walkthrough is always `<reviewDir>/walkthrough.md`, in the review directory
beside every other review file (see
[the review directory and its artifacts](../contracts/artifacts.md)). After
the review passes finish in scratch, publish it through
`python3 <skill-dir>/scripts/save-artifact.py --comparison <comparison> walkthrough.md <draft-path>`,
with its co-located PDF rendered automatically to `<reviewDir>/pdfs/<pdfName>`
via `python3 <skill-dir>/scripts/render-pdf.py --comparison <comparison>`
(`--compact`). Keep preview PDFs in scratch. Keep the published walkthrough
and its companion PDF as local files.

Contents:

- [The walkthrough stands alone](#the-walkthrough-stands-alone)
- [Prepared date](#prepared-date)
- [Blast radius](#blast-radius)
- [Sections](#sections)
- [Open questions](#open-questions)
- [The short form](#the-short-form)
- [Rules](#rules)

## The walkthrough stands alone

The walkthrough is published with the pull request, for reviewers who have the
repository and nothing else. Everything in the review directory lives outside
the repository, so none of it exists for them, and neither does anything else
local to the author's checkout. The walkthrough therefore never cites:

- the diff guide, its group numbers, the review threads, the summary, the
  test plan, or any other file in the review directory,
- a gitignored or untracked file, such as a local log, a scratch plan, or a
  verification transcript,
- a local-only path, such as a worktree's absolute location.

It may cite files tracked in the repository at the compared revision, commands
the reader can run, and external sources with URLs. Its own screenshots under
`<reviewDir>/walkthrough-assets/` are part of the document rather than a
reference, and travel with it into the printed PDF. Local artifacts are inputs
to writing it, never references in it: carry over what they established, as a
claim verified against the code, and drop the pointer. A sentence that exists
only to point at a local artifact, such as "the authoritative navigation is in
the guide", comes out whole.

**The walkthrough does not know the explainer threads exist.** The PDF is
emailed, printed, and attached to the pull request, and none of its readers
has the threads, which live in the author's local review session. So it never
mentions them, never sends the reader to them, and never says what it leaves
to them. References run one way: a thread may cite a walkthrough section, and
no section cites a thread.

## Prepared date

Every walkthrough, in either form, names the day it was prepared on the first
line after its H1 title and before the Blast radius callout. That day is the
local calendar day this walkthrough run finishes: the day the script below is
run, immediately before publish. The line carries the month, the day, and the
year, and no time of day. Do not take it from git, from the diff, or from an
older copy of the walkthrough. The line is smaller than the body, and it keeps
the body's space under it, so it sits with the title and stays clear of the
callout. Generate it, never type it:

```bash
python3 <skill-dir>/scripts/prepared-date.py
```

Paste the script's output as its own line. It prints the local calendar date
inside an inline `<small>`, which `markdown-to-pdf` sets two points under the
body size:

```markdown
<small>Prepared December 11, 2026</small>
```

A blank line follows it, then the Blast radius callout. The line takes no
heading and nothing cites it. GitHub strips `<small>`, so the same words read
there at ordinary size.

## Blast radius

Every walkthrough, in either form, places a Blast radius callout after the
prepared-date line and before section 1: the table alone, with no heading
or label. It tells the reader how big the change is before they read a word of
it. Generate it, never type it:

```bash
python3 <skill-dir>/scripts/blast-radius.py <comparison-key>
```

Paste the script's output as it is, and run it again whenever the walkthrough
is regenerated, so the counts match the compared revision. It prints a quoted
HTML table inside `<small>` lines, which `markdown-to-pdf` 0.18.0 and later
print as a shaded box in smaller type and GitHub prints as a block quote. The
table only lays out the counts: `border="0"` tells `markdown-to-pdf` to draw no
grid lines and no header fill. GitHub ignores the attribute and keeps its own
table borders:

```markdown
<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>63</td><td>Insertions (+)</td><td>8,368</td></tr>
> <tr><td>Added</td><td>33</td><td>Deletions (-)</td><td>1,571</td></tr>
> <tr><td>Deleted</td><td>2</td><td>Net change</td><td>+6,797</td></tr>
> </table>

</small>
```

The counts are git's own, the ones `git diff --shortstat` prints. A changed
file is any file the diff touches, so the total includes the added and deleted
ones. An insertion is a `+` line and a deletion a `-` line, and an edited line
counts once as each, so neither number alone says how much code was
rewritten. Net change is insertions minus deletions: how many lines the
codebase grew, or shrank when negative. Lockfiles, tests, and generated files
are counted, unlike in `list-changed-units.py`, because they are part of what
the change touches. Two kinds of file count nothing at all: anything under
the repository's top-level `docs/` directory, and any file a gitignore rule
matches, even one that is tracked because it was force-added. The callout is
not a section: it takes no number and no
heading, and nothing cites it.

## Sections

A walkthrough is always written, in one of two forms, and the plan chooses
which, per [Choosing the form](planning.md#choosing-the-form). This section
describes the full form; [The short form](#the-short-form) describes the other.
In the full form, use these headings in this order, numbered, omitting any that
would be empty.
Purpose, Background technical context, Open questions, and both appendices are never omitted. The list gives the order, not literal numbers: each
strand takes its own top-level number, and the sections after the strands
number on from the last one. Once the walkthrough is handed over, numbers are
stable for the life of the review so the reviewer can annotate a printout and
cite `§5.2` back to you; before that, the review passes may renumber.

Headings are factual navigation, not titles. A correct, specific, boring
heading beats an elegant one every time; this is a reference document a
reviewer navigates under time pressure, not an article they read for pleasure.
Name the concrete subject and the condition in plain language, and never use
wordplay, suspense, alliteration, or a phrase whose meaning only resolves after
reading the section.

Three failure modes. The last two survive review because they read well:

- **Vague:** the heading names a topic but not a claim, so it cannot be
  distinguished from three neighbouring sections.
- **Literary:** the heading is memorable and says nothing checkable. A heading
  built on a metaphor ("as a durable transition"), an abstract noun phrase
  ("Claim, then settle"), or a value judgement ("Visibility replaces a
  boolean") names the author's framing rather than the mechanism.
- **Insider:** the heading states a precise claim, but only to a reader who
  already knows this code's informal vocabulary. `Executed results need
  evidence before they can inherit identity` is checkable to its author; a
  reviewer cannot tell what was executed, what the evidence proves, or whose
  identity is inherited. The fix is in
  [Writing for a reader new to this code](../contracts/prose.md#writing-for-a-reader-new-to-this-code).

| Avoid | Use |
| --- | --- |
| `The 404 that means two things` | `Ambiguous 404 when getting a file from Drive` |
| `A view's scope is the whole view` | `Picker views cannot combine Drive scopes` |
| `Dashboard publication as a durable transition` | `Publishing a dashboard writes storage objects and the row in two steps` |
| `Claim, then settle` | `A publish claims a revision, uploads objects, then commits visibility` |
| `Visibility replaces a boolean` | `is_public becomes a three-state visibility column` |

The test: read the heading alone and say what the section will assert. If the
answer is "something about publishing", rename it. A heading may be a full
clause and may run past twenty words when grounding it for a new reader takes
that; length is not the constraint, and a shorter heading that has stopped
being specific or clear is worse.

A strand's top-level heading states the one claim that unites its
subsections, and never chains the subsections' claims one by one: those claims
are the subsection headings. A heading that lists three or four findings joined
by commas and "and" cannot be read at a glance, so it fails as navigation
however accurate each clause is. When no single claim unites the subsections,
name the area and the change in plain words and let the subsection headings
carry the specifics.

1. **Purpose.** Why the change exists, as one paragraph, then what it
   changes, as one short bullet per strand of work. No file names, no module
   names. See [Purpose](purpose.md).
2. **Background technical context.** A directory tree of the code the reader
   needs to know about, then a table with one or two sentences per model or
   module. See [Background technical context](background-context.md).
3. **Shape of the solution.** The mental model: the moving parts and how data
   flows between them, as prose plus at least one mermaid diagram (in the full
   form; see [The short form](#the-short-form) for the other). When the
   change has more than one strand, say here how they relate, including "these
   two are independent" when that is the truth.
4. **One section per strand of work,** named after the concern rather than the
   kind of thing it contains. Use numbered subsections (`4.1`, `4.2`) for the
   pieces inside a strand, so the reviewer can cite one.

   When a section explains one specific defect and its resolution, add `The
   Problem` and `The Solution` one heading level below it:

   ```markdown
   ### 4.1 Ambiguous 404 when getting a file from Drive

   #### The Problem

   State the failure condition and evidence.

   #### The Solution

   State the implemented correction and why it closes the failure.
   ```

   Do not add these headings to sections that do not describe a solved problem.

   **Do not file sections by artifact kind.** "Components", "Algorithms and
   invariants", "Helpers" are category buckets, and a bucket strands its
   contents: the reader who meets a SQL projection algorithm under
   "Algorithms" has to reconstruct for themselves why it is in this change at
   all. A section named for the concern carries that connection for free.

   **Filing by strand changes where things go, never how deeply they are
   covered.** Inside a strand, cover every one of these that applies, at the
   depth a section dedicated to it would have had:

   - **Each unit that carries design weight:** what it is responsible for, why
     it is a separate unit rather than folded into its caller, who calls it,
     what it depends on, and what it deliberately does not know about. Skip
     units whose name and signature already explain them.
   - **Each algorithm whose logic is not evident on one read:** the excerpt it
     lives in (see [Code alongside the prose](code-and-citations.md#code-alongside-the-prose)), one
     concrete worked example giving actual inputs, the intermediate states and
     the output, the invariant the code maintains, and what breaks when that
     invariant is violated. Add a mermaid flowchart for branching logic and a
     mermaid state diagram for anything with lifecycle states. When the
     algorithm runs in several ordered steps or spans several tools, structure
     the section per
     [Explaining a multi-step algorithm or pipeline](code-and-citations.md#explaining-a-multi-step-algorithm-or-pipeline).
   - **Each constraint the strand has to respect,** including the failure mode
     it closes or is exposed to, and what the code can and cannot prove as a
     result. These are the paragraphs a reviewer most often disagrees with, so
     they earn their space.
   - **Each behaviour-preserving rewrite:** the argument a reader can check on
     paper for why the two forms agree. Which conditions correspond, what the
     boundary cases map to, what the empty or no-match case returns in each. A
     test count or a property-check result is evidence that the argument holds;
     it is not the argument, and a reviewer cannot re-derive it from a number.
   - **Provenance and destination** for a value that crosses a boundary: where
     it comes from and who consumes it, both named in backticks. "Closure state
     written by a callback" leaves the reader unable to find either end;
     "`selectBundle` discovers it during init and every later `ensureExtension`
     call reads it" is checkable against the code.
   - **The layout,** where the directory or module structure is itself a design
     decision. A dependency graph is welcome. Where an artifact is written is
     also a decision: name the path and the reason for that place.

   Filing by strand makes coverage easy to lose: an item that had its own
   section under an artifact-based layout has no obvious home under a
   strand-based one, and it fails by disappearing silently rather than by
   leaving an empty heading. Auditing this list is part of
   [Closing checks](pass-style-check.md#closing-checks).
5. **Interface changes.** Any user-visible change, with evidence. See
   [Screenshots](figures.md#screenshots).
6. **Decisions.** One bullet per real decision: what was chosen, the
   alternative that was rejected, why, and what evidence would reverse it.
   Lead with the choice as one bold sentence that a reviewer skimming the list
   can parse on its own, per
   [Writing for a reader new to this code](../contracts/prose.md#writing-for-a-reader-new-to-this-code). A
   decision with no rejected alternative is not a decision, it is narration:
   cut it, or say plainly that the choice was arbitrary. When nothing records
   why a choice was made, say that in place of the reason. Cite precedent per
   [Citations](code-and-citations.md#citations).
7. **Deliberately not handled.** Scope boundaries and known gaps, so the
   reviewer does not spend attention rediscovering them.
8. **Open questions.** The genuine questions for the reviewer, or the
   statement that there are none, per [Open questions](#open-questions).
9. **Sources.** The numbered reference list, present whenever the body cites
   anything.

Then, after the last numbered section, two appendices. They are lettered rather
than numbered, so adding either never shifts a section number:

- **Appendix A. Manual testing.** Numbered steps the reviewer can follow to
  exercise the change themselves. See [Manual testing](manual-testing.md).
- **Appendix B. Glossary.** Every term the reader will meet that is not
  general software-engineering vocabulary, defined in plain words and
  numbered, with each use in the text pointing to it. See
  [Glossary](glossary.md).

Each appendix starts on a new page. Markdown has no page break, so put a line
holding only `<div style="page-break-before: always"></div>` directly before each
appendix heading, with a blank line on each side. It is the CSS page-break
idiom: `markdown-to-pdf` 0.14.0 and later and HTML-based converters break the
page there, and GitHub shows nothing. The appendices are the only place a page
break goes: never add one to move a figure or a section onto a fresh page.

There is no reading-order or navigation section. Mapping sections to code is
the explainer threads' job, per [Explainer threads](../contracts/explainers.md#explainer-threads), because
the walkthrough stands alone.

## Open questions

Only the [`open-questions` role](../roles/open-questions.md) writes this
section, and in the short form the `Questions for the reviewer:` list,
including the statement below that there are no questions. The author, the
controller, the reviser, and the review passes never add a question, a
recommendation, an alternative, the section itself, or that statement, and
never pre-fill any of them as a placeholder. The author leaves the section
out of the draft, and the role adds it after its review.

This section is always present in a finished walkthrough, in either form,
so its presence shows the reader that the open-questions phase ran. A
walkthrough with no genuine question is complete, so never look for a
question to fill the section. With no genuine question, the section holds
only this line, word for word:

There are no open questions for the reviewer.

The section holds either numbered questions or that line, never both. A
later dispatch that removes the last question leaves the line in its
place, and one that adds the first question removes the line. In the full
form the section sits before Sources, so adding it renumbers the sections
after it, and changing only its contents renumbers nothing. In the short
form the list sits at the end of Shape of the solution and takes no
number of its own. `save-artifact.py` refuses to publish a walkthrough
with no such section, with an empty one, or with both questions and the
statement.

A question is genuine when both of these hold:

- **It is still open.** The code does not answer it, and nobody has decided it.
  A choice already made belongs in Decisions, however close the call was.
- **The reviewer's answer can change something:** the code, the scope, or
  whether the change merges as it is.

| Not an open question | What to do with it |
| --- | --- |
| A reason nobody recorded, such as why a retry stops at three | Say in the decision that the reason is not recorded |
| Something the author can settle by reading the code or running a check | Settle it, and state the result |
| A gap left on purpose | Put it in Deliberately not handled |
| A point the reviewer is likely to misread or ask about first | Explain it in its strand |

Give the reviewer everything needed to answer: the question in bold, the
recommended answer with its reason, and each real alternative with what
choosing it would mean.

Then say what action the recommendation, and every alternative, takes. "Keep
the index" does not say whether anyone has to do anything to keep it. Give the
action its own nested bullet, which opens with one of these exact labels:

| Label | The option needs | Write after it |
| --- | --- | --- |
| `**No action required.**` | Nothing. Merging the change as it is chooses this option | What the change already does |
| `**Required before merging:**` | Work that blocks the merge until it is done | Who does what: the edit and its file, the check to run, or the answer to get |
| `**Required after merging:**` | Work that is still owed once the change has merged | Who does what: the ticket to file, or the command to run and where |

An option that needs work both before and after has a bullet for each.
Only one option can need no action, because merging as it is chooses only one.
When no option needs any, the answer changes nothing, so it is not an open
question.

A question missing any of this is unfinished: complete it or drop it, because
`save-artifact.py` refuses to publish it.

In the full form, the section opens by saying that these choices are not
settled, and what merging without an answer chooses:

```markdown
## 8. Open questions

These choices are not settled. Merging this change as it is chooses the option
marked "No action required".

1. **Should an upload stop retrying after three failures?**
   - **Recommendation:** Stop after three. A file the server rejects fails
     every time, and stopping is what shows the user the error.
     - **No action required.** The change already stops after three.
   - **Alternative:** Stop after three, and add a Retry button later, so the
     user does not have to find the file again.
     - **Required after merging:** The reviewer files a ticket for the button.
   - **Alternative:** Retry until the upload succeeds. It would survive a long
     network outage, but a rejected file would never show an error.
     - **Required before merging:** The author removes the limit in
       `uploadFile.ts`.
```

With no genuine question, the full form holds only the statement:

```markdown
## 8. Open questions

There are no open questions for the reviewer.
```

In the short form, the lead-in holds the same statement in place of the
numbered list:

```markdown
Questions for the reviewer:

There are no open questions for the reviewer.
```

## The short form

A change whose plan has nothing that needs a section of its own still gets a
walkthrough: the short form, which has only the sections such a change needs,
numbered 1 to 3. It opens with the same
[prepared-date line](#prepared-date) and the same
[Blast radius](#blast-radius) callout.

1. **Purpose:** the problem paragraph, then the diff summary, per
   [Purpose](purpose.md#in-the-short-form).
2. **Background technical context,** as in the full form, holding only the
   units Shape of the solution relies on that the diff does not show. The
   changed files are the diff, not background, so they get no row unless
   Shape depends on knowing what one of them is. One unit is a complete
   section when one is all the reader needs.
3. **Shape of the solution:** how the change works and why it is shaped that
   way, in as little as one paragraph, with a code excerpt only where the
   paragraph cannot carry the mechanism. After it, each under a plain
   lead-in line, the first three only where they apply and the last one
   always:
   - `Interface change:` the user-visible change, with its capture, or with
     the wireframe that stands in for a blocked one;
   - `Decisions:` a bulleted list, each decision in at most two sentences in
     all: the choice, in bold, then the alternative it rejected and why;
   - `Not handled:` a bulleted list, each scope boundary in one sentence;
   - `Questions for the reviewer:` a numbered list in the shape
     [Open questions](#open-questions) sets, for each question that passes
     its test, or the statement that there are none when no question does.
     The question, the recommendation, and each alternative take one or
     two sentences each, besides the action.

   A decision whose rejected alternative nobody would choose is narration, and
   comes out. A figure belongs here only when it shows what the prose cannot.
   An item that cannot be said at its length is either a strand, which means
   the plan chose the wrong form, or detail for an explainer thread.

Then Appendix A. Manual testing and Appendix B. Glossary, as in the full form,
each on its own page.

There is no floor. No section is padded to look complete, and none grows to
match its full-form counterpart: the rules in
[`contracts/prose.md`](../contracts/prose.md) and the deletion test in
[How much to explain](writing.md#how-much-to-explain) set every passage's
length, in either form. A short-form walkthrough of a page or two is the
expected result for a small change.

## Rules

- Length is earned per passage and is never capped. It tracks the number of
  ideas in the change, never its file count and never a word count. See
  [How much to explain](writing.md#how-much-to-explain).
- Quote code as evidence for a claim, never as a tour: see
  [Code alongside the prose](code-and-citations.md#code-alongside-the-prose).
- Every rationale must stand on its own without the old code in view. "We used
  to do X" fails; "do not do X, because Y" passes.
- Name the uncertain calls. Where the author was unsure, or the decision was
  close, say so in the decision: that is where reviewer attention pays best.
- Never restate the diff, never narrate file by file, and never explain a
  function whose name already does.
- Ground the code's informal vocabulary in what a user does or sees, and never
  trade clarity for brevity. See
  [Writing for a reader new to this code](../contracts/prose.md#writing-for-a-reader-new-to-this-code).
- Never hand-wrap a code excerpt to fit the page. `markdown-to-pdf` 0.8.0 and
  later break a long line at the measured column budget and mark the
  continuation with `\u21b3`, so a manual break only adds a wrap the source does
  not have. Quote the line as it is written.
- No em dashes.
