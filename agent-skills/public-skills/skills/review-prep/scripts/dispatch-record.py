#!/usr/bin/env python3
"""Record and police the subagent dispatches of one walkthrough round.

The controller runs `start` before it launches a subagent and `finish` after
the subagent returns. `start` prints the role's tier, the attempt, the route,
and the brief's absolute path, and snapshots the walkthrough draft beside the
record. `finish` restores that snapshot when the dispatch failed. The record
refuses what the orchestration contract forbids: a second open dispatch, a
fourth attempt in a row, a round past its dispatch cap, a pass before its
predecessor, a reused agent, a clarity pass that edited the draft, and a style
confirmation that is not owed or has already run.

Usage:
  python3 dispatch-record.py begin --record <file> --mode prepare|walkthrough --draft <file>
  python3 dispatch-record.py start --record <file> --role <role>
      [--launch-model M] [--launch-effort E] [--inline-authorization "<the user's words>"]
  python3 dispatch-record.py finish --record <file> --id <id> --outcome done|blocked|failed
      [--agent-id <id>] [--note <text>]
  python3 dispatch-record.py summary --record <file>

`start` and `finish` print one JSON object on stdout, and `summary` prints
markdown. Exit 0 on success, 1 on a refusal or an unreadable record, 2 on a
usage error.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import sys
from collections.abc import Sequence
from pathlib import Path
from typing import Any, NoReturn, TextIO

PROGRAM_NAME = "dispatch-record.py"
SKILL_DIR = Path(__file__).resolve().parent.parent
RECORD_VERSION = 1
MAX_ATTEMPTS = 3
MAX_DISPATCHES = 14
ROUTES = ("tier", "retry", "escalation")
OUTCOMES = ("done", "blocked", "failed")
MODES = ("prepare", "walkthrough")
STYLE_DONE_COPY = "style-done.md"

# Each role's tier and the brief file, relative to the skill directory.
ROLES: dict[str, tuple[str, str]] = {
    "author": ("author", "roles/author.md"),
    "background": ("author", "walkthrough/pass-background.md"),
    "clarity": ("reader", "walkthrough/pass-clarity.md"),
    "reviser": ("author", "roles/reviser.md"),
    "content-review": ("verifier", "walkthrough/pass-content-review.md"),
    "style": ("reader", "walkthrough/pass-style-check.md"),
    "thread-writer": ("author", "roles/thread-writer.md"),
}

# A pass may start only after the role it follows has finished `done`, and,
# where a second role is named, after a `done` of that second role. The
# content review checks the first reviser's rewrites, so it waits for a
# reviser that finished after the clarity pass.
PREDECESSORS: dict[str, tuple[str, str | None]] = {
    "background": ("author", None),
    "clarity": ("background", None),
    "content-review": ("reviser", "clarity"),
    "style": ("content-review", None),
}

HEADING_RE = re.compile(r"^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$")
FENCE_RE = re.compile(r"^\s*(`{3,}|~{3,})")
EXAMPLES = """roles:
  author, background, clarity, reviser, content-review, style, thread-writer

examples:
  python3 dispatch-record.py begin --record /tmp/round/dispatch-record.json --mode prepare --draft /tmp/round/walkthrough.md
  python3 dispatch-record.py start --record /tmp/round/dispatch-record.json --role author --launch-effort high
  python3 dispatch-record.py finish --record /tmp/round/dispatch-record.json --id d1 --outcome done --agent-id a1b2c3
  python3 dispatch-record.py summary --record /tmp/round/dispatch-record.json
"""


class UsageError(Exception):
    """A command line the parser rejects."""


class Refusal(Exception):
    """A dispatch the orchestration contract forbids, or an unreadable record."""

    def __init__(self, message: str, remedy: str) -> None:
        super().__init__(message)
        self.remedy = remedy


class _Parser(argparse.ArgumentParser):
    def error(self, message: str) -> NoReturn:
        raise UsageError(message)


def _paint(stream: TextIO, code: str, text: str) -> str:
    """Color text for a terminal stream unless NO_COLOR or TERM=dumb is set."""
    is_tty = bool(getattr(stream, "isatty", lambda: False)())
    is_plain = bool(os.environ.get("NO_COLOR")) or os.environ.get("TERM") == "dumb"
    return f"\x1b[{code}m{text}\x1b[0m" if is_tty and not is_plain else text


def emit_error(stream: TextIO, message: str, remedy: str) -> None:
    """Write a red error line and a yellow indented recovery line."""
    stream.write(_paint(stream, "1;31", f"❌ {PROGRAM_NAME}: {message}") + "\n")
    stream.write(_paint(stream, "1;33", f"  ⚠️ {remedy}") + "\n")
    stream.flush()


def hash_file(path: Path) -> str | None:
    """Return the SHA-256 of a file's bytes, or None when it does not exist."""
    return hashlib.sha256(path.read_bytes()).hexdigest() if path.is_file() else None


def split_sections(text: str) -> list[tuple[str, str]]:
    """Return (heading, body) pairs in order, ignoring headings inside fences."""
    sections: list[tuple[str, list[str]]] = [("", [])]
    fence: str | None = None
    for line in text.splitlines():
        fence_match = FENCE_RE.match(line)
        if fence_match:
            marker = fence_match.group(1)
            fence = marker if fence is None else (None if marker[0] == fence[0] and len(marker) >= len(fence) else fence)
        heading = HEADING_RE.match(line) if fence is None and not fence_match else None
        if heading:
            sections.append((heading.group(1), []))
        else:
            sections[-1][1].append(line)
    return [(heading, "\n".join(lines).strip()) for heading, lines in sections]


def changed_sections(before: str, after: str) -> list[str]:
    """Return the headings in `after` whose section is new or differs from `before`."""
    earlier = dict(split_sections(before))
    return [heading for heading, body in split_sections(after) if heading and earlier.get(heading) != body]


def load_record(path: Path) -> dict[str, Any]:
    """Read the round's record, refusing a missing or unreadable one."""
    if not path.is_file():
        raise Refusal(f"No record at {path}.", f"Run python3 {PROGRAM_NAME} begin first.")
    try:
        record = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise Refusal(f"Cannot read the record {path}: {exc}.", "Start a new round in a new scratch directory.") from exc
    if record.get("version") != RECORD_VERSION:
        raise Refusal(f"The record {path} has an unknown version.", "Start a new round in a new scratch directory.")
    return record


def save_record(path: Path, record: dict[str, Any]) -> None:
    """Write the record through a sibling temporary file and rename it into place."""
    temp_path = path.with_name(f".{path.name}.{os.getpid()}.tmp")
    temp_path.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
    os.replace(temp_path, path)


def open_dispatch(record: dict[str, Any]) -> dict[str, Any] | None:
    """Return the dispatch that has started and not finished, if any."""
    return next((entry for entry in record["dispatches"] if entry["outcome"] is None), None)


def attempt_for(record: dict[str, Any], role: str) -> int:
    """Return this role's attempt number: its failures since its last success, plus one."""
    failures = 0
    for entry in reversed(record["dispatches"]):
        if entry["role"] != role:
            continue
        if entry["outcome"] == "done":
            break
        failures += 1
    return failures + 1


def has_done(record: dict[str, Any], role: str, *, confirmation: bool | None = None) -> bool:
    """Return whether a dispatch of this role finished `done`, optionally of one kind."""
    return any(
        entry["role"] == role and entry["outcome"] == "done" and (confirmation is None or entry["confirmation"] == confirmation)
        for entry in record["dispatches"]
    )


def last_done_index(record: dict[str, Any], role: str) -> int:
    """Return the position of this role's last `done` dispatch, or -1."""
    positions = [index for index, entry in enumerate(record["dispatches"]) if entry["role"] == role and entry["outcome"] == "done"]
    return positions[-1] if positions else -1


def predecessor_missing(record: dict[str, Any], role: str) -> str | None:
    """Return what a pass still waits for, or None when it may start."""
    if role not in PREDECESSORS:
        return None
    predecessor, after = PREDECESSORS[role]
    floor = last_done_index(record, after) if after else -1
    if after and floor < 0:
        return f"a {after} dispatch that finished done"
    if last_done_index(record, predecessor) <= floor:
        return f"a {predecessor} dispatch that finished done" + (f" after the {after} pass" if after else "")
    return None


def check_can_start(record: dict[str, Any], role: str) -> int:
    """Refuse a start the contract forbids; return the attempt number."""
    running = open_dispatch(record)
    if running:
        raise Refusal(f"Dispatch {running['id']} ({running['role']}) is still open.", "Finish it with its outcome before starting another.")
    if len(record["dispatches"]) >= MAX_DISPATCHES:
        raise Refusal(f"The round has reached its cap of {MAX_DISPATCHES} dispatches.", "Stop the round and report what failed and the user's choices.")
    attempt = attempt_for(record, role)
    if attempt > MAX_ATTEMPTS:
        raise Refusal(f"The {role} role has failed {MAX_ATTEMPTS} times in a row.", "Stop this phase and report what failed and the user's choices.")
    missing = predecessor_missing(record, role)
    if missing:
        raise Refusal(f"The {role} pass needs {missing}.", "Run that dispatch first.")
    return attempt


def confirmation_sections(record: dict[str, Any], record_path: Path) -> list[str] | None:
    """Return None for a first style check, or the changed sections a confirmation covers."""
    if not has_done(record, "style"):
        return None
    if has_done(record, "style", confirmation=True):
        raise Refusal("A style confirmation already ran in this round.", "Report anything still open instead of running another.")
    draft = Path(record["draft"])
    if hash_file(draft) == record.get("styleDoneHash"):
        raise Refusal("The draft has not changed since the style check.", "No confirmation is owed. Publish the walkthrough.")
    before = (record_path.parent / STYLE_DONE_COPY).read_text(encoding="utf-8")
    after = draft.read_text(encoding="utf-8") if draft.is_file() else ""
    return changed_sections(before, after)


def snapshot_draft(record: dict[str, Any], record_path: Path, dispatch_id: str) -> str | None:
    """Copy the draft beside the record and return the copy's path, or None without a draft."""
    draft = Path(record["draft"])
    if not draft.is_file():
        return None
    snapshot = record_path.parent / f"{dispatch_id}-before.md"
    shutil.copyfile(draft, snapshot)
    return str(snapshot)


def restore_draft(record: dict[str, Any], entry: dict[str, Any]) -> bool:
    """Put the draft back as it was when the dispatch started; return whether it changed."""
    draft = Path(record["draft"])
    if hash_file(draft) == entry["startHash"]:
        return False
    if entry["snapshot"]:
        shutil.copyfile(entry["snapshot"], draft)
    else:
        draft.unlink()
    return True


def start(args: argparse.Namespace) -> dict[str, Any]:
    """Open a dispatch for one role and return what the controller launches with."""
    record_path = Path(args.record)
    record = load_record(record_path)
    attempt = check_can_start(record, args.role)
    sections = confirmation_sections(record, record_path) if args.role == "style" else None
    dispatch_id = f"d{len(record['dispatches']) + 1}"
    tier, brief = ROLES[args.role]
    entry = {
        "id": dispatch_id,
        "role": args.role,
        "tier": tier,
        "attempt": attempt,
        "route": ROUTES[attempt - 1],
        "confirmation": sections is not None,
        "launchModel": args.launch_model,
        "launchEffort": args.launch_effort,
        "inlineAuthorization": args.inline_authorization,
        "snapshot": snapshot_draft(record, record_path, dispatch_id),
        "startHash": hash_file(Path(record["draft"])),
        "agentId": None,
        "outcome": None,
        "note": "",
    }
    record["dispatches"].append(entry)
    save_record(record_path, record)
    result = {key: entry[key] for key in ("id", "role", "tier", "attempt", "route", "snapshot", "confirmation")}
    result.update({"brief": str(SKILL_DIR / brief), "inline": args.inline_authorization is not None})
    if sections is not None:
        result["changedSections"] = sections
    return result


def find_open(record: dict[str, Any], dispatch_id: str) -> dict[str, Any]:
    """Return the named dispatch, refusing one that is unknown or already finished."""
    entry = next((item for item in record["dispatches"] if item["id"] == dispatch_id), None)
    if entry is None or entry["outcome"] is not None:
        raise Refusal(f"Dispatch {dispatch_id} is not open.", f"Run python3 {PROGRAM_NAME} summary to see the open dispatch.")
    return entry


def forced_failure(record: dict[str, Any], entry: dict[str, Any], agent_id: str | None, outcome: str) -> str | None:
    """Return why a reported outcome must be recorded as a failure, or None."""
    is_inline = entry["inlineAuthorization"] is not None
    used = {item["agentId"] for item in record["dispatches"] if item is not entry and item["inlineAuthorization"] is None}
    if not is_inline and agent_id in used:
        return f"reused agent {agent_id}: every dispatch needs a fresh subagent"
    changed = hash_file(Path(record["draft"])) != entry["startHash"]
    if entry["role"] == "clarity" and outcome == "done" and changed:
        return "the clarity pass changed the draft, which it may not edit"
    return None


def record_style_done(record: dict[str, Any], record_path: Path, entry: dict[str, Any]) -> None:
    """Keep the draft as the style check left it, for the confirmation's comparison."""
    if entry["role"] != "style" or entry["confirmation"]:
        return
    record["styleDoneHash"] = hash_file(Path(record["draft"]))
    shutil.copyfile(record["draft"], record_path.parent / STYLE_DONE_COPY)


def finish(args: argparse.Namespace) -> tuple[dict[str, Any], str | None]:
    """Close the open dispatch; return the result and the reason for a forced failure."""
    record_path = Path(args.record)
    record = load_record(record_path)
    entry = find_open(record, args.id)
    if entry["inlineAuthorization"] is None and not args.agent_id:
        raise Refusal("A subagent dispatch needs --agent-id.", "Pass the launcher's agent id, or the dispatch id when it gives none.")
    reason = forced_failure(record, entry, args.agent_id, args.outcome)
    outcome = "failed" if reason else args.outcome
    restored = restore_draft(record, entry) if outcome != "done" else False
    entry.update({"agentId": args.agent_id, "outcome": outcome, "note": reason or args.note or ""})
    entry["endHash"] = hash_file(Path(record["draft"]))
    if outcome == "done":
        record_style_done(record, record_path, entry)
    save_record(record_path, record)
    result = {"id": entry["id"], "outcome": outcome, "restored": restored, "draftChanged": entry["endHash"] != entry["startHash"]}
    return result, reason


def confirmation_status(record: dict[str, Any]) -> str:
    """Return whether the round's style confirmation ran, is owed, or is not needed."""
    if not has_done(record, "style"):
        return "no style check finished"
    if has_done(record, "style", confirmation=True):
        return "ran"
    return "not needed" if hash_file(Path(record["draft"])) == record.get("styleDoneHash") else "owed"


def launch_label(entry: dict[str, Any]) -> str:
    """Return the launch settings as passed, or the inline mark."""
    if entry["inlineAuthorization"] is not None:
        return "inline, authorized"
    return f"{entry['launchModel'] or 'session model'}, {entry['launchEffort'] or 'launcher default'}"


def summary(record: dict[str, Any]) -> str:
    """Return the dispatch table and the round's closing lines as markdown."""
    lines = [
        "| Dispatch | Role | Tier | Attempt | Launched with | Outcome | Note |",
        "| --- | --- | --- | --- | --- | --- | --- |",
    ]
    for entry in record["dispatches"]:
        role = f"{entry['role']} (confirmation)" if entry["confirmation"] else entry["role"]
        attempt = f"{entry['attempt']} ({entry['route']})"
        note = entry["note"].replace("|", "\\|")
        lines.append(f"| {entry['id']} | {role} | {entry['tier']} | {attempt} | {launch_label(entry)} | {entry['outcome'] or 'open'} | {note} |")
    lines += ["", f"{len(record['dispatches'])} of {MAX_DISPATCHES} dispatches. Style confirmation: {confirmation_status(record)}."]
    lines += [f'Inline work the user authorized: "{entry["inlineAuthorization"]}"' for entry in record["dispatches"] if entry["inlineAuthorization"] is not None]
    lines.append("Launch settings are as requested; the runtime confirmed no model.")
    return "\n".join(lines) + "\n"


def begin(args: argparse.Namespace) -> dict[str, Any]:
    """Create an empty record for one round, refusing to reuse an existing one."""
    record_path = Path(args.record)
    if record_path.exists():
        raise Refusal(f"A record already exists at {record_path}.", "Use a new scratch directory for each round.")
    record = {"version": RECORD_VERSION, "mode": args.mode, "draft": str(Path(args.draft).absolute()), "dispatches": []}
    save_record(record_path, record)
    return {"record": str(record_path), "mode": args.mode, "draft": record["draft"]}


def build_parser() -> _Parser:
    """Build the command line parser, the single source of the help text."""
    parser = _Parser(
        prog=PROGRAM_NAME,
        allow_abbrev=False,
        description="Record and police the subagent dispatches of one walkthrough round.",
        epilog=EXAMPLES,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    commands = parser.add_subparsers(dest="command", required=True, parser_class=_Parser)
    begin_parser = commands.add_parser("begin", help="create the round's record")
    begin_parser.add_argument("--mode", required=True, choices=MODES)
    begin_parser.add_argument("--draft", required=True, metavar="<file>", help="the scratch walkthrough draft")
    start_parser = commands.add_parser("start", help="open a dispatch and print its route")
    start_parser.add_argument("--role", required=True, choices=tuple(ROLES))
    start_parser.add_argument("--launch-model", metavar="<model>", help="the model passed to the launcher, or inherit")
    start_parser.add_argument("--launch-effort", metavar="<effort>", help="the effort passed to the launcher")
    start_parser.add_argument("--inline-authorization", metavar="<words>", help="the user's own words authorizing inline work")
    finish_parser = commands.add_parser("finish", help="close the open dispatch")
    finish_parser.add_argument("--id", required=True, metavar="<id>")
    finish_parser.add_argument("--outcome", required=True, choices=OUTCOMES)
    finish_parser.add_argument("--agent-id", metavar="<id>", help="the launcher's agent id, or the dispatch id")
    finish_parser.add_argument("--note", metavar="<text>", help="why a dispatch failed")
    commands.add_parser("summary", help="print the dispatch table")
    for sub in commands.choices.values():
        sub.add_argument("--record", required=True, metavar="<file>", help="the round's record, in the scratch directory")
    return parser


def run_command(args: argparse.Namespace, out: TextIO, err: TextIO) -> int:
    """Run one parsed command; return its exit code."""
    if args.command == "summary":
        out.write(summary(load_record(Path(args.record))))
        return 0
    if args.command == "finish":
        result, reason = finish(args)
        out.write(json.dumps(result) + "\n")
        if reason:
            emit_error(err, f"Dispatch {args.id} recorded as failed: {reason}.", "Start a fresh subagent for the next attempt.")
            return 1
        return 0
    result = begin(args) if args.command == "begin" else start(args)
    out.write(json.dumps(result) + "\n")
    return 0


def main(argv: Sequence[str], *, stdout: TextIO | None = None, stderr: TextIO | None = None) -> int:
    """Run the command line; return 0, 1, or 2."""
    out = sys.stdout if stdout is None else stdout
    err = sys.stderr if stderr is None else stderr
    parser = build_parser()
    if len(argv) < 2 or argv[1] in ("-h", "--help"):
        out.write(parser.format_help())
        return 0 if len(argv) >= 2 else 2
    try:
        args = parser.parse_args(list(argv[1:]))
        if getattr(args, "inline_authorization", None) is not None and not args.inline_authorization.strip():
            raise UsageError("--inline-authorization needs the user's own words.")
    except UsageError as exc:
        emit_error(err, str(exc), f"Run python3 {PROGRAM_NAME} --help for usage.")
        return 2
    try:
        return run_command(args, out, err)
    except Refusal as exc:
        emit_error(err, str(exc), exc.remedy)
        return 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
