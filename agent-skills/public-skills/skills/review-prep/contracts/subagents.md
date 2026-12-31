# The controller and its subagents

A round that writes a walkthrough is a **controller round**: Walkthrough mode,
and a Prepare that finds no walkthrough. In it the active session is the
controller. It resolves paths, runs the skill's scripts, dispatches
subagents, decides on what they report, publishes, and reports. Subagents
write every artifact, apply every accepted decision, and run every review
pass.

Writing a walkthrough means reading the diff, the code around it, and every
draft. Done in the session, all of that stays in its context, and every later
turn resends it. A fresh subagent pays only for the work in front of it, and
its context ends with its dispatch.

**A subagent here is a native one:** started with your frontend's own subagent
tool, as a child of this session. An agent started through Orca
(`orca orchestration worker-start`) is a whole new primary session. It loads
every rule and skill again, so a round of them costs far more.

Contents:

- [What the controller does and never does](#what-the-controller-does-and-never-does)
- [Roles](#roles)
- [Subagent model and effort](#subagent-model-and-effort)
- [Running a dispatch](#running-a-dispatch)
- [What each role is told](#what-each-role-is-told)
- [Captures across roles](#captures-across-roles)
- [Deciding on a result](#deciding-on-a-result)
- [Acceptance checks](#acceptance-checks)
- [When a dispatch fails](#when-a-dispatch-fails)
- [No inline fallback](#no-inline-fallback)
- [The record](#the-record)

## What the controller does and never does

The controller never writes or edits the prose of an artifact: the guide, the
summary, the test plan, the walkthrough plan, the walkthrough, or an
explainer thread. It never reads the diff, the draft, or a published
artifact in full. It does these itself, because each is deterministic or is
its own judgment:

| Inline operation | Examples |
| --- | --- |
| Resolve | `review_store.py resolve-dir`, the scratch directory and the paths in it |
| Decide what is stale | `guide check-coverage`, whether each artifact exists |
| Run the skill's scripts | `dispatch-record.py`, `mark-glossary-terms.py`, `list-changed-units.py`, `prepared-date.py --update`, `save-artifact.py`, `render-pdf.py`, `review-summary.py` |
| Write dispatch inputs | The intent brief and the decision files |
| Decide | Accept, correct, reject, or restore each reported item |
| Publish | Copy the linked captures, save the draft and render the PDF per step 13 of [Walkthrough](../modes/walkthrough.md). Append accepted explainers per [Prepare](../modes/prepare.md#writing-the-walkthrough) |
| Clean up | Stop an app a role reported leaving running |
| Report | The navigation summary, the walkthrough report, the dispatch table |

Read a subagent's return and its report file, never the artifact it wrote.
Reading the few lines of the draft or the code that a disputed decision turns
on is fine; reading a whole file to be sure is the cost this contract
removes.

**Keep turns few.** Aim for two per dispatch: one shell command that runs the
last role's acceptance check, records it, and starts the next dispatch, then
the launch. Wait for a subagent with the launcher's own blocking call or
completion notice, never with a polling loop.

## Roles

| Role | Tier | Brief | Writes |
| --- | --- | --- | --- |
| `author` | author | `roles/author.md` | The guide, summary, and test plan it is asked for, initial viewed state, the plan, captures, and the draft |
| `background` | author | `walkthrough/pass-background.md` | The Background technical context section |
| `clarity` | reader | `walkthrough/pass-clarity.md` | Nothing. Proposals and glossary rows in its report |
| `reviser` | author | `roles/reviser.md` | The controller's decisions, captures, the glossary, the plan check |
| `content-review` | verifier | `walkthrough/pass-content-review.md` | Accuracy corrections, each with its evidence |
| `open-questions` | author | `roles/open-questions.md` | The Open questions section: the reviewer's questions, or the statement that there are none |
| `style` | reader | `walkthrough/pass-style-check.md` | Style-only edits |
| `thread-writer` | author | `roles/thread-writer.md` | Explainer threads, and a correction to a walkthrough this round wrote |

**Every dispatch is a fresh subagent.** Never continue an earlier subagent,
and never give one subagent two roles. The four passes exist because a
reader who did not choose the words sees what the author cannot, and a
reused subagent is not that reader.

A tier says what the role needs and how a failed attempt escalates. It
does not pick the model: each role's model and effort come from
[Subagent model and effort](#subagent-model-and-effort).

| Tier | What the work needs | Escalation |
| --- | --- | --- |
| author | Reads unfamiliar code and writes prose that a later pass checks, or that adds a claim after the content review | One effort step up |
| reader | Follows a written procedure on prose and changes no claim | One effort step up |
| verifier | The factual gate: finds what the draft says that the code does not | One effort step up |

## Subagent model and effort

Every dispatch MUST pass an explicit model and effort. Never let a subagent
inherit the controller's settings: the controller may be running a
high-cost model at max effort, and every dispatch would silently multiply
that cost. Never use max effort for any dispatch, an escalation included, with
one exception: `open-questions` on Muse Code, as below.

Resolve each dispatch's settings in this order:

1. **The user's instruction.** An instruction the user gave in this
   conversation, or a routing the user's own rule files define for these
   roles. A policy written for another workflow's roles, such as the
   implementers and reviewers of a plan, does not apply.
2. **The harness picks models itself** (for example GitHub Copilot auto
   mode): omit the model and effort parameters entirely, and record the
   model as `inherit`.
3. **Otherwise, use these defaults.** `background`, `clarity`, and `style`
   take the first column, and `content-review` the second:

| Frontend | Background, clarity, and style passes | Content review pass |
| --- | --- | --- |
| Claude Code | `model="sonnet"`, `effort="medium"` | `model="opus"`, `effort="high"` |
| Codex | `model="gpt-6.1-terra"`, `reasoning_effort="medium"` | `model="gpt-6.2-sol"`, `reasoning_effort="high"` |
| Cursor | `grok-4.7[reasoning_effort=high,fast=false]` | `grok-4.7[reasoning_effort=xhigh,fast=false]` |
| Antigravity | `gemini-4-neon-medium` | `gemini-4-neon-high` |
| Muse Code | Muse Wonder Full, `high` | Muse Wonder Full, `high` |
| Any other | that frontend's mid-tier model, medium effort | the review agent's own model, high effort |

The `author`, `reviser`, and `thread-writer` roles have no row above: launch
them on the controller's own model, named explicitly, at `high` effort.

The `open-questions` role has no row either, because it has to reason above the
controller. Launch it on the controller's own model, named explicitly, **two
effort steps above the controller's effort**, capped one level below max. **On
Muse Code the cap is max,** because only max there reasons close to the level
of other frontier models. From `medium` that is `xhigh`. From `high` or above
it is `xhigh`, and `max` on Muse Code. When you cannot see the session's
effort, use the cap.

- **Never swap in a stronger model on your own judgment.**
- **The effort scale is the launcher's own.** A step is one level on it,
  capped one level below max, or at max for `open-questions` on Muse Code.
  A controller running at a lower effort never lowers a role's effort to match
  the session's: the controller follows a procedure, and the roles do the
  reading and writing. Where the launcher encodes effort in the model's id, the
  same model's variant at that effort counts as setting the effort, not as
  another model.
- **A launcher without a setting** launches with what it has. Pass what you
  actually used to `dispatch-record.py start` as `--launch-model` and
  `--launch-effort`, leaving out a setting the launcher does not have, and
  record a model you did not choose as `inherit`. Without an effort setting,
  or at a setting already at its cap, an escalation is only a fresh attempt:
  say so in the report. Without an effort setting, also say that
  `open-questions` could not be raised above the controller.
- **Never claim a model the runtime did not confirm.** A launch setting is a
  request, and the report says "requested", not "ran on".

## Running a dispatch

Make one scratch directory outside the repository for the round: the
session's scratch directory where the tool provides one, otherwise a new
`mktemp -d` directory. Everything the round keeps outside the review
directory lives there:

```text
<scratch>/
  dispatch-record.json  the round's record, with each dispatch's snapshot beside it
  intent.md             the intent brief
  plan.md               the walkthrough plan
  walkthrough.md        the draft
  walkthrough-assets/   the draft's captures
  app-notes.md          how to start the app and reach each captured state
  decisions-<n>.md      the decision files
  <id>-<role>.md        each dispatch's report
```

Begin the round once:

```bash
python3 <skill-dir>/scripts/dispatch-record/dispatch-record.py begin --record <scratch>/dispatch-record.json \
  --mode <prepare|walkthrough> --pass-tier <small|full> --draft <scratch>/walkthrough.md
```

Then, for each dispatch:

1. **Start.** `dispatch-record.py start --record <record> --role <role>`
   prints the dispatch id, the tier, the attempt, the route (`tier`, `retry`,
   or `escalation`), the brief's absolute path, and the snapshot of the draft
   it took. A refusal, exit 1, is a stop condition, never something to work
   around.
2. **Launch** a native subagent on the role's model and effort, per
   [Subagent model and effort](#subagent-model-and-effort), one effort step
   up on the escalation route, with the brief below. Use an Orca worker only
   after the native tool returned an error for this launch, or on a frontend
   whose native tool cannot run the model. Keep that error for `finish`.
3. **Finish.** Run the role's [acceptance check](#acceptance-checks), then
   `dispatch-record.py finish --record <record> --id <id> --outcome <done|blocked|failed> --agent-id <agent>`,
   where `<agent>` is the id the launcher gave the subagent, or the dispatch
   id where it gives none. Give a failure's reason with `--note`. A failed or
   blocked outcome restores the draft and discards that attempt's pending
   threads. For an Orca worker `finish` refuses `done` without
   `--orca-reason "<the native tool's error>"`. Only a successful thread-writer finish returns `acceptedThreads`
   for publication. Always use the new `pendingThreads` path on a retry.

**The brief** is short, because the brief file carries the rules:

```text
You are the <role> for one review-prep round. Read <brief path> in full
first, with every file it lists under "Read first". It states what you may
change and what you return. Do not go beyond it.

- Repository root: <absolute path>
- Skill directory: <absolute path>
- Branch and comparison: <branch> vs <comparison>
- Review directory: <reviewDir>
- Scratch directory, outside the repository: <absolute path>
- Walkthrough draft: <scratch>/walkthrough.md
- Report file: <scratch>/<id>-<role>.md
- <the role's inputs, from the table in "What each role is told">

Return at most 25 lines: STATUS (DONE or BLOCKED), what you wrote, the
counts your brief asks for, each item the controller must decide with its
id, and the report file's path. Details go in the report file.
```

A retry adds the failure and the context the last attempt lacked to the same
brief. It never adds a hint about what to find.

## What each role is told

The **intent brief** is what only the controller has: what this session knows
about the change that the code does not say. Write it once, before the first
dispatch, in at most 40 lines in `<scratch>/intent.md`, labeled as unverified
session knowledge: what the change is for in product terms, each decision
made with the alternative rejected and why, what was deliberately left out,
what the user wants a reviewer to look at, and any choice the user has left to
the reviewer, with what the user said about it. When the
session knows nothing beyond the code, say so in the author's brief in place of
the path.

| Role | Receives, beyond the common brief | Never receives |
| --- | --- | --- |
| `author` | The intent brief, which artifacts to write, whether a guide existed when the round started, whether a walkthrough is being regenerated, and the pass tier | |
| `background`, `clarity`, `content-review` | Nothing more | The intent brief, the plan, another role's report |
| `open-questions` | The intent brief, the plan, and the candidates: each choice the author's report or your `Q` decisions named as possibly still open. A later dispatch also gets the question to finish or correct | Another role's report |
| `style` | The plan. On a confirmation, the sections that changed | The intent brief, another role's report |
| `reviser` | The decision file, the report it refers to, the plan, the intent brief, the app notes, and for `restore` rows the pre-content-review snapshot | |
| `thread-writer` | The intent brief, whether this round wrote the walkthrough, and the `pendingThreads` path from `start` | |

The "never receives" column protects the independent readers. A content
reviewer that has read the author's intent checks the draft against the
intent instead of the code. Never add a summary of an earlier pass, a hint
about what to look for, or wider authority to a pass's brief. What the user
asked reviewers to look at goes into the intent brief, for the author, and
into your own decisions, never to an independent reader.

## Captures across roles

The author takes the first captures. When more may be owed, it leaves the app
running and writes `app-notes.md`: the command that starts the app, its
address, the process to stop, and how to reach each captured state (the
seeded user, the clicks). A reviser that owes a capture reuses the running
app, or starts it from the notes when it no longer answers, and reports
whether it left it running. A capture is saved under a file name not already
in the published `walkthrough-assets/`, so publishing never has to rename it.
After publishing, stop the process the notes name.

## Deciding on a result

Deciding is the controller's work and cannot be delegated. Read the report,
then write one row per reported item into a new decision file:

```markdown
| Id | Decision | Instruction | Reason |
| --- | --- | --- | --- |
| P3 | accept | | |
| P4 | correct | Keep "per workspace": the limit is not global | The proposal dropped the scope |
| P7 | reject | | The original is the claim the change exists to make |
| Q2 | correct | Say that no reason is recorded for stopping after three retries | Neither the code nor the intent brief says |
| R2 | restore | | The correction contradicts the measured result |
```

- **Ids** are the ones the roles give: `B` for a background unit left out,
  `P`, `H`, `Q`, and `U` for the clarity pass's proposals, heading changes,
  questions, and UI elements it could not picture, `R` for a content review
  change, `O` for an item `open-questions` reports outside its authority, and
  `S` for a style check item outside its remit.
- **`accept`** applies the item as reported. **`correct`** states what must be
  true and leaves the wording to the reviser. **`reject`** drops it.
  **`restore`** puts back, word for word, the pre-pass text of a change the
  content review made.
- **`B`:** accept a left-out unit back in when it is on the plan's
  Prerequisites list the author returned, or a later section depends on it.
- **`P` and `H`:** accept a rewrite that keeps the claim, correct one you know
  is imprecise, and reject one that changes what the change was for. The
  reviser checks every `[adds fact]` against the code.
- **`Q`:** accept when the code or the intent brief answers it, and the
  reviser writes the answer. When neither does, correct it to say so in the
  text, because a rationale the code does not hold is never invented. When the
  choice itself looks still open, also name it as a candidate for
  `open-questions`. Never write an open question, a recommendation, or an
  alternative yourself, in a decision row or anywhere else, and never write
  the statement that there are none: the
  [`open-questions` role](../roles/open-questions.md) is their only writer, per
  [Open questions](../walkthrough/structure.md#open-questions).
- **`U` and `S`:** accept a missing capture or a missing plan answer unless
  the capture is genuinely blocked. An unfinished open question, a missing
  Open questions section, and a section holding both questions and the
  statement that there are none are not reviser rows: dispatch
  `open-questions` again with the item that names it.
- **`O`:** accept what the code supports, for the reviser to apply.
- **`R`:** read every change and its evidence. The subagent read the code more
  recently, you know what the change was for, and neither alone is a good
  judge of a disputed claim.

A rejection is a normal outcome, and an item accepted without reading it
defeats the pass that produced it. Where a decision turns on the code, read
the few lines it turns on, or reject the item as unverified. Do not start a
review of your own. The reviser applies the file, and the controller applies
nothing. A row the reviser returns as `not applied` is decided again, into the
next reviser's decision file. A row the last reviser could not apply goes into
the report as open.

## Acceptance checks

A check that fails makes the outcome `failed`, whatever the subagent said.

| Role | Check before `finish --outcome done` |
| --- | --- |
| `author` | Only what its brief asked for: `guide check-coverage` passes for a guide, `summary.md` and `test-plan.md` exist when asked, every file in the guide's generated group has a viewed entry when no guide existed at the round's start (a group with no files passes), the plan exists, and the draft exists with a first non-blank line starting with `# ` and the prepared-date line as its next non-blank line. In the small pass tier, `mark-glossary-terms.py <draft> --check` also passes |
| `background` | The record shows the draft changed, and the report lists the units included and the units left out, each left-out unit with a `B` id and a reason |
| `clarity` | The record shows the draft unchanged, which `finish` enforces, and the report has its five parts with ids |
| `reviser` | `mark-glossary-terms.py <draft> --check` passes, and the report gives a result for every decision id |
| `content-review` | Every reported change has an `R` id, the text before and after, and its evidence |
| `open-questions` | `mark-glossary-terms.py <draft> --check` and `save-artifact.py --comparison <comparison> --check walkthrough.md <draft>` pass, and the report gives the question count, zero included, what it did with each candidate, and, at zero, that the section holds the statement that there are none |
| `style` | `mark-glossary-terms.py <draft> --check` and `save-artifact.py --comparison <comparison> --check walkthrough.md <draft>` pass, and the report gives the preview's page count and path |
| `thread-writer` | `list-changed-units.py <comparison> --threads <reviewDir>/threads.json --pending-threads <pendingThreads>` succeeds, every remaining unit has a reported exemption, and `mark-glossary-terms.py <draft> --check` passes when it changed the draft |

## When a dispatch fails

A dispatch fails when the subagent returns `BLOCKED`, crashes, returns nothing
usable, or fails its acceptance check. Record it with `finish`, which restores
the draft from the dispatch's snapshot, and take the next attempt:

| Attempt | What changes |
| --- | --- |
| 1 | The role's model and effort |
| 2 | A fresh subagent on the same route, with the failure and the missing context added to the brief |
| 3 | A fresh subagent one effort step up, with the same additions |
| After 3 | `start` refuses. Stop the phase |

Each role gets at most 3 attempts in a row, and a round at most 14 dispatches.
At either limit, stop and tell the user what failed, the evidence, and their
choices: name a model to retry with, authorize inline work, or finish the
round without that phase. When the stop comes after the style check finished,
publish the draft as it stands, because every failed dispatch was restored and
every finished one passed its check, and name in the report the sections no
style run has seen. A phase left out is named in the report, for example
"the walkthrough has not been style-checked". A round cannot publish a walkthrough
without a completed `open-questions` dispatch: the style check waits for
it, `save-artifact.py` refuses a walkthrough with no Open questions
section, and nobody else may write the section or the statement that
there are none. When that role fails every attempt, the round stops
before publishing and the walkthrough stays in scratch. Finishing the
round without that phase then means finishing without a walkthrough: the
artifacts already saved stand, and the report names the walkthrough as
unpublished because its open-questions phase did not complete.

## No inline fallback

Never do a role's work because dispatching was inconvenient. Inline work is
recorded only with `start --inline-authorization "<the user's own words>"`,
and only the user's words in this conversation authorize it. A brief that says
to run without stopping for prompts does not.

| Thought | What to do |
| --- | --- |
| "The diff is tiny, writing it myself is faster" | Dispatch. A small unit is a cheap dispatch |
| "It failed twice, I can see the fix" | Run attempt 3, then stop and report |
| "The launcher has no model or effort option" | Launch with what it has and record what you passed |
| "I run as an Orca worker, or my brief says workers or orchestration, so I start Orca workers" | Dispatch native subagents. Only the native tool's error changes that |
| "This tool cannot spawn subagents" | Stop. Say the walkthrough round needs subagents, and work inline only if the user authorizes it |
| "It is only three accepted edits" | Put them in a decision file. The reviser applies them |
| "I know why that decision was made, I will add the sentence" | Put it in the intent brief or a `correct` row |
| "I will read the whole draft to be sure" | Read the report. Read specific lines only for a disputed item |
| "A stronger model would do this better" | Use the route. A different model comes from the user |
| "I can already see what to ask the reviewer" | Name it as a candidate. `open-questions` writes the question and its options |
| "There is nothing to ask, I will write that and move on" | Dispatch `open-questions`. Only it writes the statement that there are none, after its review |

## The record

`dispatch-record.py` keeps the round's record in the scratch directory. It
refuses a second open dispatch, a fourth attempt in a row, a fifteenth
dispatch, a dispatch before its predecessor (the content review waits for a
reviser that finished after the clarity pass, or in the small pass tier for
the author; `open-questions` waits for the content review; and the style check
waits for a completed `open-questions` dispatch), a
background or clarity pass in a small-tier round, a reused agent id, a clarity
pass that edited the draft, and a style confirmation that is not owed or has
already run. End the report's dispatch section with its output:

```bash
python3 <skill-dir>/scripts/dispatch-record/dispatch-record.py summary --record <scratch>/dispatch-record.json
```

It is the report's account of models and settings. Do not restate it in
prose.
