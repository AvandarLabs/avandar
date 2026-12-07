# Threads

How this skill finds, reads, classifies, answers, and settles open human
comments, and what it reports.

Contents:

- [Discovery](#discovery)
- [Reading a thread](#reading-a-thread)
- [Classification](#classification)
- [Replies](#replies)
- [Thread state](#thread-state)
- [Agent identity](#agent-identity)
- [Respond report](#respond-report)

## Discovery

```bash
python3 <skill-dir>/scripts/review_store.py --comparison <comparison> threads list --open-human
```

These threads are open and their last message is human, in any category, so
they include human replies on agent findings and explainers. When the prompt
names thread IDs, as a viewer may paste them, handle only those. A named ID
outside the open-human set is reported, not handled.

## Reading a thread

Read every message, the anchor, and the code at the anchor. A `line` or
`range` anchor names its file, side, and lines; a `file` anchor names a whole
file; a `diff` anchor names the change as a whole. For an `outdated` thread,
locate the code by its `snapshot`. When the code cannot be found, the reply
asks the human to re-anchor or clarify.

## Classification

Classify each thread as a question, a change request, both, or an instruction
about the thread itself, such as a request to resolve it or an
acknowledgement that needs no change. Never edit code for a question alone.

## Replies

Reply on every handled thread, from a body on stdin:

```bash
python3 <skill-dir>/scripts/review_store.py --comparison <comparison> threads reply <thread-id> --author <agent> --role agent --stdin
```

Write each reply in [the reply voice](../references/reply-style.md), and read
the personal override at
`${XDG_CONFIG_HOME:-$HOME/.config}/ava-review/reply-style.md` when it exists,
using `$HOME/.config` when `XDG_CONFIG_HOME` is set but not absolute. The
override wins on any conflict. Every reply follows
[the prose rules](prose.md).

- A question always gets an answer.
- A completed change request gets at least `Done.`, plus only what the
  reviewer cannot get from their own request and the diff: a decision their
  request left open, a deviation or refusal, a verification result, or a
  consequence they did not ask about.
- A declined request gets the reason.
- Never restate the reviewer's own ask, rationale already written into the
  code or a rule, where in the file the change landed, or code visible in the
  diff. Past one point, use bullets, one line each.

The reply is mandatory, even for a finished change: without an agent reply
the thread's last message stays human, and the thread stays in the
open-human queue forever. Inspect `git status` before writing replies, per
[Git policy](git-policy.md).

## Thread state

- Threads stay `open` after the agent's reply. With the reply as the last
  message, the thread leaves the agent's queue but stays visible for the
  human to verify and resolve.
- Run
  `python3 <skill-dir>/scripts/review_store.py --comparison <comparison> threads set-state <thread-id> resolved`
  only when the caller, or that thread's latest human message, explicitly
  asks for it to be resolved or closed.
- Never reopen a resolved thread, and never change `outdated`.

This default matters because the open-human list ignores resolved threads: if
the agent resolved threads itself, a human follow-up on an agent-resolved
thread would never reach the agent.

## Agent identity

- Every reply uses `--role agent` and an `--author` set to the running
  agent's own lowercase product name (`claude`, `codex`, `gemini`, `cursor`,
  and so on), or `agent` when the agent cannot tell.
- Never write a message with the `human` role, and never edit or delete an
  existing message or thread. Never supply a `--message-id`: the helper
  generates it.

## Respond report

- **One question, no code change:** when exactly one thread was handled and
  it was a question with no code change, the chat response is that reply's
  body and nothing else.
- **Otherwise,** at most 30 lines of raw markdown, without a fence:

```text
Respond · <branch> vs <comparison>
Addressed <n> · Still awaiting agent <m> · Resolved <k>
Commits: <short-sha> <subject>  |  none: edits left unstaged  |  staged, not committed
Viewed: <d> files moved to changed-since-viewed
Guide: matches the diff  |  out of date (<x> missing, <y> extra): regenerate it before the next review pass
→ Review files: <reviewDir>
```

Name any requested ID that was outside the open-human set, any path left
uncommitted because it already had changes, and any check that failed.
