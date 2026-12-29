# Explainer threads

**Explainer threads cover the code; the walkthrough covers the design.** The
walkthrough explains a change's architecture, its UI and data design, and its
algorithms, and deliberately does not go unit by unit. Explaining each unit is
the explainer threads' job, so every core unit of the diff gets one. This
skill writes them as the author explaining their own diff: never as a
reviewer leaving findings, and never as an engineer answering a comment.

Contents:

- [Coverage](#coverage)
- [Thread shape](#thread-shape)
- [What a thread says](#what-a-thread-says)
- [Non-negotiables](#non-negotiables)
- [Citing the walkthrough](#citing-the-walkthrough)
- [Rounds](#rounds)

## Coverage

1. List the units:

   ```bash
   python3 <skill-dir>/scripts/list-changed-units.py <comparison>
   ```

   A unit is one top-level declaration in one file, with the comment above
   it.
2. Sort each into core or exempt:
   - **Core:** it carries architecture, data flow, a data model or a stored
     shape, UI behavior, a business rule or invariant, or an algorithm, and a
     reader seeing it cold would need something its name, signature, and body
     do not make evident on one read: why it exists, what it guarantees, or
     how it fits.
   - **Exempt:** formatting, a rename with no change in behavior, and a
     declaration whose name and signature say all a reader needs, such as a
     type that restates its fields or aliases another type, a constant whose
     name and value say what it is for, or a small helper. So is everything
     the script leaves out: tests, generated files, and lockfiles. No thread
     is owed on a test, though one may explain a test whose purpose its test
     names do not state. A move with no change gets one thread at its
     destination saying where it came from.
3. Write one thread per core unit, anchored on its declaration line when that
   line is part of the diff, and otherwise on the unit's first changed line,
   since viewers show threads only on lines in the diff. When one explanation
   serves several units that sit next to each other in one file, write one
   `range` thread from the first unit's declaration line to the last one's,
   so it shows beside the code it explains. Units far apart get a thread
   each.
4. Run the lister again with the threads file:

   ```bash
   python3 <skill-dir>/scripts/list-changed-units.py <comparison> --threads <reviewDir>/threads.json
   ```

   During a thread-writer dispatch, add `--pending-threads <pendingThreads>`
   to validate the proposed batch and count its anchors alongside existing
   threads without changing the review store.

   It lists the units that no explainer thread's `line` or `range` anchor
   overlaps. Confirm that each unit it still lists is exempt; a core unit
   there is a thread still owed.

Never comment outside the requested diff scope.

## Thread shape

Write the batch as a JSON array in a scratch file outside the repository.
A dispatched writer stops at staging this array in `pendingThreads` and
checking coverage. Only the controller runs the command below after accepting
the dispatch and publishing any correction. An inline Prepare with an existing
walkthrough runs it directly.

```bash
python3 <skill-dir>/scripts/review_store.py --comparison <comparison> threads create --input <scratch-file>
```

```json
[
  {
    "anchor": {
      "kind": "line",
      "file": "src/lib/columns.ts",
      "side": "RIGHT",
      "start": 42,
      "end": 42,
      "commit": "194f6de1e0a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6",
      "snapshot": "export function keepColumnId(prior: Column, next: Column) {"
    },
    "category": "explainer",
    "author": "claude",
    "authorRole": "agent",
    "body": "Keeps the earlier column ID only for an unchanged expression, so a chart setting survives a rename on the Query tab."
  }
]
```

Each item carries `category: "explainer"` and no `severity`, an anchor per
[Thread anchors](artifacts.md#thread-anchors), the agent's own `author` and
`authorRole: "agent"` per [Agent identity](artifacts.md#agent-identity), and
the `body`. Never supply `id` or `messageId`.

## What a thread says

A thread states the context the diff does not: why the unit exists, what it
guarantees or assumes, how data moves through it, which domain rule applies,
or why a fallback or integration works that way. Lead with what the unit does
or guarantees. An explainer is the author speaking about their own code, so it
never asks the reviewer a question: when a reason is not recoverable from the
code, leave it out rather than guess. Never narrate the attached lines.

A thread runs as long as a reader new to this code needs to understand the
unit, and no longer. Usually that is two to four sentences. An invariant or an
algorithm may need a worked example, and gets one. An essay never helps: cut
any sentence whose absence would leave the reader concluding the same thing,
per the deletion test in
[How much to explain](../walkthrough/writing.md#how-much-to-explain). Every
thread follows [the prose rules](prose.md): leave out every tell in
[Factual prose](prose.md#factual-prose), and ground each term the reader would
not know. A term the walkthrough's glossary defines may be used without
redefining it, because the reviewer has the walkthrough beside the diff; do
not repeat the same gloss thread after thread.

## Non-negotiables

1. **No em dashes.** Use a comma, a colon, or parentheses, and do not use the
   en dash as a substitute.
2. **Proper casing.** Capitalize the first word of every sentence, and keep
   identifiers, file names, and product names exactly as the code spells
   them.
3. **Identifiers in backticks.** Wrap every identifier, path, and value in
   backticks.
4. **No labels or headers.** No severity labels, no headers, and no emoji
   taxonomy.
5. **No restated code.** Never restate code that is already visible in the
   diff.
6. **One concern per thread.** Anchor it to the lines it is about.

## Citing the walkthrough

**Explainers point into the walkthrough; the walkthrough never points back.**
When a walkthrough section already explains the context of a unit, the thread
cites that section by number and heading instead of repeating it, and adds
only what is specific to the attached lines:

```markdown
Keeps the earlier column ID only for an unchanged expression. Why, with a
worked example: §6.2, "When a user edits and re-runs a query, each result
column keeps its earlier column ID only when the app can prove it is the same
column".
```

Cite a section when it holds what a thread cannot: a worked example, a figure,
or a decision's reasoning. When stating the fact takes fewer words than citing
the section, state it. Most units are not in the walkthrough, by design, and
their threads stand alone; a citation to a section that does not explain the
unit is noise. A heading with no number of its own, such as a pipeline step,
takes its section's number (`§6, "Step 3. _getPriorMatch"`), and a heading
longer than about ten words may be cited by its number and opening words.

When writing a thread shows a walkthrough claim to be wrong or imprecise, and
this run wrote the walkthrough, correct it in the draft the thread writer's
brief names, run `python3 <skill-dir>/scripts/mark-glossary-terms.py <draft-path>`,
and cite the corrected section. The controller publishes the corrected draft,
per [`roles/thread-writer.md`](../roles/thread-writer.md). When the
walkthrough predates this run, describe the code as it is, leave the
walkthrough alone, and name the discrepancy in the chat report with an
explicit walkthrough request as the way to regenerate it.

## Rounds

A later Prepare run only appends threads for core units that are still
uncovered. It never replaces, edits, or deletes an earlier thread, and never
replies to one.
