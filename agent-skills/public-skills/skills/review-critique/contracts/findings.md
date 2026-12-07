# Finding threads

Each finding is one local review thread with `category: "finding"`, a
severity, and a body in the reviewer voice, written so a person can paste it
into a forge review unchanged.

Contents:

- [Thread shape](#thread-shape)
- [Severity](#severity)
- [Thread anchors](#thread-anchors)
- [Body by kind](#body-by-kind)
- [Dedupe](#dedupe)
- [Critique report](#critique-report)

## Thread shape

Create findings with `threads create --input <scratch-file>`, from a JSON
array in a scratch file outside the repository. Each item has this shape:

```json
{
  "anchor": {
    "kind": "range",
    "file": "src/lib/parser.ts",
    "side": "RIGHT",
    "start": 42,
    "end": 48,
    "commit": "194f6de1e0a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6",
    "snapshot": "export function parseRow(input: string) {\n  return input.trim();\n}"
  },
  "category": "finding",
  "severity": "high",
  "author": "claude",
  "authorRole": "agent",
  "body": "`parseRow` trusts the length prefix, so a crafted row allocates unbounded memory. Cap it at 64 KiB and reject longer rows with a parse error."
}
```

- `author` is the running agent's own lowercase product name (`claude`,
  `codex`, `gemini`, `cursor`, and so on), or `agent` when the agent cannot
  tell. `authorRole` is always `"agent"`.
- Never supply `id` or `messageId`: the helper generates both. Never write a
  message with `authorRole: "human"`, and never edit or delete an existing
  message or thread.
- One concern per thread.

## Severity

Every finding carries a non-null `severity` from this rubric:

| Severity | Use when |
| --- | --- |
| `critical` | Data loss or corruption, a security exposure, a crash or outage on a common path, or an irreversible migration error |
| `high` | Incorrect behavior that users or callers will hit under normal use, or a missing guard on a risky path |
| `medium` | A bug limited to an edge case, a missing test for risky logic, or an architecture or data-model concern with a concrete cost |
| `low` | A maintainability issue, an undocumented convention, or a minor performance cost |
| `nit` | A correction only: naming, a typo, or formatting the tooling misses |

Severity lives only in the `severity` field. The body never repeats it as a
label, which keeps the reviewer voice's "no severity labels" rule.

## Thread anchors

- **`line` and `range`:** anchor on lines that are part of the diff, so every
  viewer can show the thread.
  - `side: "RIGHT"` for added or modified lines, and `side: "LEFT"` only for a
    removed line.
  - `snapshot` holds the exact anchored source lines on that side.
  - `commit` is the full `git rev-parse HEAD` object ID for a base-ref
    comparison, and `null` for `.`, `working`, and `staged`.
- **`file`:** for a concern about a whole file.
- **`diff`:** for a concern about the change as a whole that has no line.

## Body by kind

Each body is paste-ready GitHub text in
[the reviewer voice](../references/review-comment-style.md), and follows
[the prose rules](prose.md):

- a nit states the correction only;
- a documented rule violation states the fix and cites the rule;
- an undocumented convention is named without presenting it as a rule;
- a bug states the failure condition and a concrete fix;
- an architecture or data-model concern uses concise bullets.

Findings never cite a walkthrough, guide, or any other file in the review
directory, because they are written to be pasted where those files do not
exist.

## Dedupe

Before creating findings, list the existing ones:

```bash
python3 <skill-dir>/scripts/review_store.py --comparison <comparison> threads list --category finding
```

Drop any candidate that an existing finding thread, open or resolved, already
raises:

- the same file, with overlapping lines and the same problem; or
- a `diff` or `file` anchor with the same problem.

Never reopen, reply to, or edit an existing thread. Count the dropped
candidates for the report.

## Critique report

At most 30 lines of raw markdown, without a fence:

```text
Critique · <branch, or PR #<n>> vs <comparison>
<n> findings: <c> critical · <h> high · <m> medium · <l> low · <k> nit (<s> skipped as duplicates)
- `<path>:<line>` · <severity> · <one-line claim>
→ Review files: <reviewDir>
```

A pull request critique also names the review worktree path and branch. With
more than 20 findings, list the critical and high findings and summarize the
rest as counts.
