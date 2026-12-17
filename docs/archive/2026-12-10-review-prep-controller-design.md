# Review Prep Controller (Design)

## Intent

A `review-prep` round that writes a walkthrough today makes the session that
runs the skill do the heavy work itself: it reads the diff, writes the guide,
the summary, the test plan, the walkthrough plan, the captures, and the draft,
applies the clarity pass's proposals, and writes the explainer threads. Only
the four walkthrough review passes run in subagents, on the session's model.

Every turn the session takes after that work resends everything the work
pulled into its context. This change makes the session a **controller** for
every round that writes a walkthrough: it resolves paths, runs the skill's
scripts, decides on what the passes propose, publishes, and reports. Fresh
subagents, each in a named role, write every artifact and apply every
accepted decision. The saving comes from keeping the controller's context
small, not from choosing a cheaper controller: its model is whatever the user
runs.

The design is ported from an unmerged branch that did the same for the legacy
monolithic review skill. See [Provenance](#provenance).

## Evidence

Five complete `review-prep` Prepare rounds from 2026-12-08 to 2026-12-10, read
from the Claude Code session logs. Each ran in a fresh agent dispatched by the
plan-finishing step, so the controller started at 51k to 65k tokens, and every
agent, passes included, ran Claude Opus 5.5 at max effort. Dollar figures
price the logged tokens at the same assumed list prices the earlier branch
used: $4 input and $20 output per million, cache reads at 0.1 times input,
one-hour cache writes at 2 times. On a flat plan they stand for allowance
drawn.

| Round | Controller requests | Controller context | Controller | Passes | Total | Controller share | Controller after the first pass | Style runs | Extra style runs |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| fs-m1 | 134 | 64k to 466k | $22.72 | $44.37 | $67.09 | 34% | $14.47 | 2 | $7.50 |
| fs-m2 | 191 | 64k to 538k | $36.45 | $45.29 | $81.74 | 45% | $23.30 | 1 | $0 |
| fs-m10 | 207 | 64k to 684k | $45.55 | $68.31 | $113.86 | 40% | $28.60 | 3 | $12.60 |
| fs-m3 | 239 | 65k to 854k | $67.13 | $92.89 | $160.03 | 42% | $35.20 | 4 | $26.05 |
| ava-729 | 187 | 51k to 689k | $53.64 | $50.04 | $103.68 | 52% | $36.55 | 2 | $5.93 |

- The controller was 34% to 52% of every round. The earlier branch measured
  48% to 63% on its old rounds. Cache reads of its own context were 70% to 85%
  of the controller's cost.
- The rounds did not start in a long session, so the cost is not inherited
  context. The controller grew its context by 400k to 790k tokens inside the
  round, by reading the diff and the code and writing the draft. Every turn
  after the first pass paid for all of it: $14.47 to $36.55 per round.
- Four of five rounds ran the full style check more than once, because step
  12 tells the session to rerun it after each fix.

**Projection.** The authoring work moves to an `author` subagent at about the
same cost. The controller's later turns drop to about 25 at 65k to 110k
context, about $2.50 on a one-hour cache. The reviser and thread writer add
$8 to $16 (the earlier branch measured $6.48 for both at medium effort). One
scoped style confirmation, about $1, replaces the extra full runs (the earlier
branch measured $0.75). Saved per round is the controller after the first
pass, less $2.50 and the reviser and thread writer, plus the extra style runs
less $1 where any ran. That projects 4% to 16% saved on the two smaller
rounds and 19% to 31% on the three larger ones, before any change of effort.
A controller turn that misses the cache after a long wait costs about 12
times a warm one, so a few misses take most of the saving on a small round.
The earlier branch measured one round under its design: 21% cheaper than its
nearest comparison. The port is worth building. The effort defaults in
[Roles and tiers](#roles-and-tiers) would save more, unmeasured.

## Decisions

| ID | Decision | Choice |
| --- | --- | --- |
| D1 | Which rounds are controller rounds | Every round that writes a walkthrough: Walkthrough mode, and a Prepare that finds no walkthrough. A Prepare that only refreshes the guide, the summary, the test plan, or the threads stays inline as today, and so do Guide, Summary, and Cleanup. |
| D2 | Roles | `author`, `background`, `clarity`, `reviser`, `content-review`, `style`, `thread-writer`. The four passes keep their pass files. Three new briefs live under `roles/`. |
| D3 | How models are chosen | Three tiers (author, reader, verifier) with effort guidance and no model names. The user's own instructions and routing rules pick models; by default every role runs on the session's model. |
| D4 | Reuse | Every dispatch is a fresh subagent. No subagent takes two roles or is continued into a second dispatch. |
| D5 | What the controller reads | Each subagent's return and report file, the skill's script output, and the few lines a disputed decision turns on. Never the diff, the draft, or a published artifact in full. |
| D6 | Who applies decisions | The controller decides every reported item. A `reviser` applies them. The controller edits no prose. |
| D7 | Retries | At most 3 attempts per role in a row: the tier route, a retry with the failure added to the brief, then one escalation. At most 14 dispatches per round. Then stop and report. |
| D8 | Inline fallback | Refused in a controller round unless the user's own words in the conversation authorize it. A frontend that cannot spawn subagents stops the round and says so. |
| D9 | Style check | Stays the last pass before publishing. At most one scoped confirmation per round, only when the draft changed after it. Anything the confirmation still reports goes in the report as open. The reviser checks the draft against the plan before the style check, so the style check's plan check rarely fails. |
| D10 | Record of the round | A small `scripts/dispatch-record/dispatch-record.py` that enforces D4, D7, D8, and D9, snapshots and restores the draft around every dispatch, and prints the report's dispatch table. It keeps no routing table, usage, or cost. |
| D11 | Publishing | Mechanical, by the controller, after the last pass: copy the linked captures, save, render. It touches image links only. |
| D12 | Scope of the change | `review-prep` only. No file in another skill changes. |

## Non-goals

- **No PR reviewer role.** Critiquing a pull request belongs to the reviewer
  skill, not to `review-prep`.
- **No change to the reviewer and responder skills.** Critique is one heavy
  read-and-reason step, and responding needs the session's context and its
  authority to edit code. Neither has a bulk authoring phase to move out.
- **No per-frontend model table.** Model names go stale, and a public skill
  cannot know a user's plan. The earlier branch's five-frontend table and its
  benchmark evidence stay in its history.
- **No usage ledger.** The session logs already hold usage, and this design
  was measured from them. The record keeps only what the rules need.
- **No change to the shared prose rules** in `contracts/prose.md`, which two
  other skills vendor.

## Design

### The controller boundary

| Inline operation | Examples |
| --- | --- |
| Resolve | `review_store.py resolve-dir`, the scratch directory, the draft and plan paths |
| Decide what is stale | `guide check-coverage`, file existence |
| Run the skill's scripts | `dispatch-record.py`, `mark-glossary-terms.py`, `render-pdf.py`, `review-summary.py`, `list-changed-units.py` |
| Write dispatch inputs | The intent brief and the decision files |
| Decide | Accept, correct, reject, or restore each reported item, from the report and the few lines it turns on |
| Publish | Copy the linked captures, `save-artifact.py walkthrough.md`, `render-pdf.py` |
| Clean up | Stop an app server a role reported leaving running |
| Report | The navigation summary, the walkthrough report, the dispatch table |

The controller aims for two turns per dispatch: one shell command that runs
the last role's acceptance check, records it, and starts the next dispatch,
then the launch. It waits with the launcher's own blocking call or
notification, never a polling loop.

### Roles and tiers

| Role | Tier | Brief | Writes |
| --- | --- | --- | --- |
| `author` | author | `roles/author.md` | `guide.json`, `summary.md`, `test-plan.md` when stale or absent, initial viewed state, the walkthrough plan, captures, the scratch draft with its Blast radius callout |
| `background` | author | `walkthrough/pass-background.md` | The Background technical context section |
| `clarity` | reader | `walkthrough/pass-clarity.md` | Nothing. Proposals and glossary rows in its report |
| `reviser` | author | `roles/reviser.md` | The controller's decisions, including captures and answers, the glossary, the plan check, the marking |
| `content-review` | verifier | `walkthrough/pass-content-review.md` | Accuracy corrections, each with evidence |
| `style` | reader | `walkthrough/pass-style-check.md` | Style-only edits |
| `thread-writer` | author | `roles/thread-writer.md` | Explainer threads, and a correction to a walkthrough this round wrote |

The reviser is on the author tier because some of its rows add claims after
the content review: an answered question, a missing plan answer. The reader
tier is left with the two passes that change no claim.

| Tier | Model | Effort | Escalation |
| --- | --- | --- | --- |
| author | The session's own | `high` | One step up |
| reader | The session's own, or a cheaper model the user's rules name for this tier | `high` | One step up |
| verifier | The session's own | One step above `high` | One step up |

- **Precedence:** an instruction the user gave in the conversation, then a
  routing the user's own rule files define for these roles or tiers, then
  the table above. A policy written for another workflow's roles, such as a
  plan's implementers and reviewers, does not apply. The controller never
  swaps in a stronger model on its own judgment.
- **Effort scale:** a step is one level on the launcher's own scale, capped
  at its top. When the controller can see its session's effort and it is
  lower than the table's, use the session's. Where a launcher encodes effort
  in the model id, choosing the same model's variant at that effort counts
  as setting the effort.
- **A launcher without the setting** launches with what it has. The record
  notes the setting as not settable, and then the content review runs at the
  author's effort and an escalation is only a fresh attempt. The report says
  so.
- A model the runtime did not confirm is reported as requested, never as what
  ran.

The effort defaults are the one quality change in this design. Today every
role inherits the session's effort, which the plan-finishing step sets to
max. The earlier branch found medium matched the quality of the rounds it
replaced for authoring, and kept the content review one step above the author.
`high` keeps a margin above that.

### What each role is told

The **intent brief** is what only the controller has: what the session knows
about the change that the code does not say. At most 40 lines in a scratch
file, labeled as unverified session knowledge: what the change is for, each
decision with the alternative rejected and why, what was left out, and what
the user wants a reviewer to look at. When the session knows nothing beyond
the code, the author's brief says so.

| Role | Receives beyond the common brief | Never receives |
| --- | --- | --- |
| `author` | The intent brief, which artifacts to write, whether a walkthrough is being regenerated | |
| `background`, `clarity`, `content-review` | Nothing | The intent brief, the plan, another role's report |
| `style` | The plan. On a confirmation, the sections that changed | The intent brief, another role's report |
| `reviser` | The decision file, the report it refers to, the plan, the intent brief, the app notes, and for `restore` rows the pre-content-review copy | |
| `thread-writer` | The intent brief, whether this round wrote the walkthrough | |

The common brief names the repository root, the skill directory, the branch
and comparison, the review directory, the scratch directory, the draft path,
and the role's report file, and asks for a return of at most 25 lines: status,
what was written, counts, and each item to decide with its id.

**Captures across roles.** The author takes the first captures, leaves the
app running when more may be owed, and writes app notes to scratch: the
command that starts it, the URL, the process to stop, and how to reach each
captured state. A reviser that owes a capture reuses the running app or
starts it from the notes, and reports whether it left it running. The
controller stops it after publishing.

### Rounds

**Prepare with no walkthrough:** `author` (stale guide, summary, and test
plan, then the plan, captures, and draft), `background`, `clarity`, `reviser`,
`content-review`, a `reviser` only when a correction was rejected, `style`, a
`reviser` only when the style check reported items outside its remit, one
style confirmation only when the draft changed after the style check, then
publish, then `thread-writer`, then report. Seven to ten dispatches.

**Walkthrough:** the same, with the author writing only the plan, captures,
and draft, and no thread writer.

**Prepare with a walkthrough,** Guide, Summary, and Cleanup: unchanged and
inline. `modes/guide.md` stops pointing at Prepare's step numbers and names
the contracts it follows instead.

The thread writer runs after publishing, as threads do today, so every thread
cites the headings a reader will see. When it finds a wrong claim in the
walkthrough this round wrote, it corrects the claim in the record's draft,
which publishing left identical to the published file, and runs the marking
script. The record's snapshot covers that edit, and the controller publishes
again after a `done`. That fix is factual, on the author tier, and gets no
style run.

**Stopping early.** When a role runs out of attempts or the round reaches its
cap, the controller stops and tells the user what failed, the evidence, and
their choices: name a model to retry with, authorize inline work, or finish
without that phase. When the stop comes after the style check finished, it
still publishes the draft as it stands, since every failed dispatch was
restored and every `done` one passed its check, and the report names the
sections no style run has seen. A row the last reviser could not apply goes
into the report as open.

### Decisions and ids

Each pass gives every item it returns an id: `B` for a background unit left
out, `P`, `H`, `Q`, and `U` for the clarity pass's proposals, heading changes,
questions, and UI elements it could not picture, `R` for a content review
change, and `S` for a style item outside its remit. The controller writes a
decision file, one row per item: `accept`, `correct` (with what must be true),
`reject`, or `restore` (a rejected content change, word for word from the
pre-content-review copy).

- **`B`:** the author returns the plan's Prerequisites answer as a list of
  modules. A left-out unit on that list, or one a later section depends on,
  is accepted back in.
- **`P` and `H`:** accept a rewrite that keeps the claim, correct one the
  controller knows is imprecise, reject one that changes what the change is
  for. An `[adds fact]` tag is checked by the reviser against the code.
- **`Q`:** accept when the code or the intent brief answers it, and the
  reviser writes the answer. When neither does, `correct` it into an Open
  question, since the rationale is not recoverable.
- **`U` and `S`:** accept a capture or a missing plan answer unless the
  capture is genuinely blocked.
- **The glossary** always goes to the first reviser: it writes Appendix B
  from the clarity rows and runs the marking script.

The reviser returns `applied` or `not applied` with a reason for every row,
the heading moves it made, and the captures it took. A row not applied is
decided again, into the next reviser's file, not retried. After a content
review with no rejected change, the controller runs the marking script
itself.

**Renumbering.** When a walkthrough is regenerated, the author returns the old
and new number of every section whose number changed, including sections a
move shifted, and each reviser does the same for its moves. The controller
lists the threads that cite an old number by matching `§<old number>` not
followed by a digit or by a period and a digit, and reports them by thread
ID.

### Failures and acceptance

A dispatch fails when the subagent returns `BLOCKED`, crashes, returns nothing
usable, or fails its role's acceptance check. `dispatch-record.py` restores
the draft to its snapshot from the dispatch's start, so a retry never sees a
half-applied edit and a later failure never undoes an earlier pass.

| Role | Acceptance check |
| --- | --- |
| `author` | Only what its brief asked for: `guide check-coverage` passes for a guide, `summary.md` and `test-plan.md` exist when asked, every file in the guide's generated group has a viewed entry when the brief says no guide existed at the round's start (none passes), the plan and draft exist, and the draft's first non-blank line starts with `# ` |
| `background` | The draft changed, and the report lists the units included and the units left out with `B` ids and reasons |
| `clarity` | The draft is unchanged (the record refuses `done` otherwise), and the report has its five parts with ids |
| `reviser` | `mark-glossary-terms.py --check` passes, and the report gives a result for every decision id |
| `content-review` | Every reported change has an `R` id, the text before and after, and its evidence |
| `style` | `mark-glossary-terms.py --check` passes, and the report gives the preview page count and the preview path |
| `thread-writer` | Every unit `list-changed-units.py --threads` still lists is named in the report with its exemption |

### `dispatch-record.py`

```text
dispatch-record.py begin   --record <file> --mode prepare|walkthrough --draft <file>
dispatch-record.py start   --record <file> --role <role> [--launch-model M] [--launch-effort E]
                           [--inline-authorization "<the user's words>"]
dispatch-record.py finish  --record <file> --id <id> --outcome done|blocked|failed
                           --agent-id <id> [--note T]     (--agent-id optional only inline)
dispatch-record.py summary --record <file>
```

- **`start`** snapshots the draft beside the record and prints the dispatch
  id, the role's tier, the attempt, the route (`tier`, `retry`, or
  `escalation`), the brief's absolute path, and the snapshot's path. It
  refuses, exit 1, when another dispatch is open, the role has failed 3 times
  in a row, the round has 14 dispatches, or a pass's predecessor has not
  finished `done` (background after author, clarity after background, content
  review after a reviser that finished after the clarity pass, style after
  content review). The first reviser is never optional: it always writes the
  glossary, and the content review exists to check its rewrites.
- **The confirmation.** A `style` start after a style check finished `done`
  is the confirmation. It is refused when a confirmation already finished
  `done`, or when the draft's hash equals its hash when the style check
  finished. Otherwise `start` prints the headings of the sections whose text
  differs from the copy kept when the style check finished. A failed
  confirmation can be retried like any attempt.
- **`finish`** takes `--agent-id`: the launcher's id, or the dispatch id when
  it gives none. It is optional only for an inline dispatch. A reused id, or
  `done` for a clarity pass that changed the draft, closes the dispatch as
  failed and restores the snapshot, exit 1, so a retry can start. Any
  `blocked` or `failed` outcome restores the snapshot.
- **Inline.** A `start` with `--inline-authorization` records the user's
  words, and the summary prints them. There is no other way to record inline
  work.
- **`summary`** prints the dispatch table for the report, the dispatch count
  against the cap, whether a confirmation is owed, ran, or was not needed, and
  labels launch settings as requested.

Standard library only, Python 3.10.

### Publishing

After the last pass, the controller lists the draft's capture links with
`grep`, copies each image into the directory `save-artifact.py --assets-dir`
prints, publishes the draft, and renders the PDF. Captures get a file name not
already published when they are taken, so publishing never edits a link
unless a name collides, and then only that link.

### Reporting

The Prepare report keeps its order: the navigation summary, its one-line
notes, then the walkthrough report from step 13. The dispatch table and the
confirmation line go just before step 13's closing table of paths, which
stays last. `contracts/reporting.md` changes so that its 30-line limit
applies to the summary and its notes; the walkthrough report and the
dispatch table are separate parts. The
walkthrough's words come from `wc -w` on the published file, and its pages
from the last style run's preview count, labeled as the preview's.

## Files

| File | Change |
| --- | --- |
| `contracts/orchestration.md` | New. The controller contract: boundary, roles and tiers, briefs, captures across roles, decisions and ids, failures and acceptance, inline refusal, the record |
| `roles/author.md`, `roles/reviser.md`, `roles/thread-writer.md` | New role briefs |
| `scripts/dispatch-record/` (`dispatch-record.py` and its `dispatch_rules.py` and `draft_sections.py` modules), `scripts/tests/test_dispatch_record.py` | New |
| `scripts/tests/test_controller_contract.py` | New. The contract's tables agree with the script, every brief exists, no pass addresses a "parent" (as a word), independent readers never receive the intent brief, and no skill file names a model (product names allowed) |
| `SKILL.md` | The Read table splits Prepare into a walkthrough-writing row, which reads the contract instead of the authoring contracts, and an inline row; it names `roles/`; "steps 2 to 12" becomes the controller round |
| `modes/prepare.md`, `modes/walkthrough.md` | The walkthrough-writing path becomes dispatches, decisions, the scoped confirmation, publishing, and the thread writer |
| `modes/guide.md` | Names the guide contracts instead of Prepare's step numbers |
| `walkthrough/pass-*.md`, `walkthrough/glossary.md` | "The parent" becomes the controller or the reviser; every returned item gets an id; the style check learns the confirmation run. `modes/walkthrough.md` keeps its 13 step numbers, so the step references in `figures.md` and `planning.md` stay valid unchanged |
| `contracts/reporting.md` | The 30-line limit covers the summary and its notes; the dispatch table, and where the counts come from |
| `contracts/explainers.md` | A correction to a walkthrough this round wrote goes into the record's draft, and the controller publishes it |
| `agent-skills/public-skills/README.md` | One paragraph on the controller and its tiers |

No new file names the legacy skill or a sibling skill, and no comment cites a
decision ID from this spec.

## Testing

Red then green for each script behavior: `test_dispatch_record.py` covers the
happy path for both modes, every refusal, the retry and escalation ladder,
snapshot restore on failure, agent id reuse, the clarity guard, the
confirmation rules including the changed sections and a failed confirmation,
inline authorization, and the summary. `test_controller_contract.py` pins the
prose to the script and the model-name rule. Both run in the skill's own
suite, so the standalone install test runs them from a copied folder.
`pnpm test:review-skills` and `sync_review_skills.py --check` stay green.

## Risks

| Risk | Mitigation |
| --- | --- |
| A fresh author lacks the session's reasons | The intent brief carries them, labeled unverified, and the author reports every disagreement with the code |
| Startups and cache misses on a small round | Only walkthrough rounds dispatch. Seven to ten startups at about $0.50 to $1.50 each are inside the projection |
| A frontend with no subagents | A walkthrough round stops and says so, and the plan-finishing step already falls back to a separate agent. Inline Prepare work is unaffected |
| Effort below today's max lowers quality | The tiers are overridable per user, and where the launcher sets effort above `high` the content review stays one step above the author. On a launcher whose scale tops out at `high`, or has none, it runs at the author's effort, and the record shows it |
| The controller still reads a large report | Reports carry ids and short quotes; the controller reads lines of the draft only for a disputed item |
| An app server left running | The author's notes name it, and the controller stops it after publishing |

## Provenance

Ported from the local branch `feat/diff-review-controller`, which was never
pushed and was deleted after this port. Its tip was
`4b6add45c44b3bd67ba952fb60e56e4f4b1d1b32`, findable through the reflog of the
repository it lived in. Its nine commits, newest first:

| Commit | Subject |
| --- | --- |
| `4b6add45c` | refactor(diff-review): rename the reviewer role to pr-reviewer |
| `61941b5a7` | docs(diff-review): record the first measured round and correct the controller turn estimate |
| `58c7c58a1` | docs(diff-review): say where the ledger cannot check freshness, and which route uses the accepted loss |
| `06b1162d8` | docs(diff-review): note the frontends whose PR reviewer route is below the bug-hunting target |
| `5ffe7ce47` | docs(diff-review): use the passes' own ids in the decision file example |
| `a71970b72` | docs(diff-review): state the noise band, the reviewer target, and the ledger's refusals |
| `4256016e4` | fix(diff-review): close a refused dispatch and cap the style confirmation in the ledger |
| `07ffc8666` | fix(diff-review): close gaps found by pressure-testing the controller contract |
| `9ff2cef2b` | feat(diff-review): make the active session a controller with routed subagent roles |

What it taught this design: a refused agent id must close its dispatch so a
retry can start; a second style confirmation needs a hard stop, not a rule; a
reviser row not applied is a decision, not a failure; a launcher without a
model option records what it passed; and independent readers must never see
what the user asked reviewers to look at.
