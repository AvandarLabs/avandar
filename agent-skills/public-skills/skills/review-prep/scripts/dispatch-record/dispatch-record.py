#!/usr/bin/env python3
"""Record and police the subagent dispatches of one walkthrough round.

The controller runs `start` before it launches a subagent and `finish` after
the subagent returns. `start` prints the role's tier, the attempt, the route,
and the brief's absolute path, and snapshots the walkthrough draft beside the
record. A thread writer stages its batch at the returned pendingThreads
path. On failure `finish` restores the snapshot and discards the batch.
Only a successful finish returns acceptedThreads for publication.

The record refuses what the subagent contract forbids: a second open dispatch, a
fourth attempt in a row, a round past its dispatch cap, a pass before its
predecessor, a pass the round's pass tier skips, and a style confirmation that is not owed or has already run.
`finish` forces a failure for a reused agent, and for a clarity pass that
reports `done` after editing the draft: it records `failed` in place of the
reported outcome, and restores the draft. It refuses `done` for a role that
ran in an Orca worker unless --orca-reason holds the native tool's error.

Usage:
  python3 dispatch-record.py begin --record <file>
      --mode prepare|walkthrough --pass-tier small|full --draft <file>
  python3 dispatch-record.py start --record <file> --role <role>
      [--launch-model M] [--launch-effort E]
      [--inline-authorization "<the user's words>"]
  python3 dispatch-record.py finish --record <file> --id <id>
      --outcome done|blocked|failed [--agent-id <id>] [--note <text>]
      [--orca-reason "<the native subagent tool's error>"]
  python3 dispatch-record.py summary --record <file>

`begin`, `start`, and `finish` print one JSON object on stdout, and `summary`
prints markdown. Exit 0 on success, 1 on a refusal, an unreadable record, or
a forced failure, and 2 on a usage error.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import sys
from collections.abc import Sequence
from pathlib import Path
from typing import Any, NoReturn, TextIO

from dispatch_rules import MAX_DISPATCHES, PASS_TIERS, ROLES, ROUTES, RefusalError, check_can_start
from draft_sections import get_changed_sections_from_drafts

PROGRAM_NAME = "dispatch-record.py"
SKILL_DIR = Path(__file__).resolve().parents[2]
RECORD_VERSION = 2
OUTCOMES = ("done", "blocked", "failed")
MODES = ("prepare", "walkthrough")
STYLE_DONE_COPY = "style-done.md"
# An Orca worker is a whole new primary session, not a subagent of this one.
ORCA_WORKER_PREFIXES = ("ctx_", "structworker_", "task_", "term_")
EXAMPLES = """roles:
  author, background, clarity, reviser, content-review, open-questions, style,
  thread-writer

examples:
  python3 dispatch-record.py begin --record /tmp/round/dispatch-record.json --mode prepare --pass-tier full --draft /tmp/round/walkthrough.md
  python3 dispatch-record.py start --record /tmp/round/dispatch-record.json --role author --launch-effort high
  python3 dispatch-record.py finish --record /tmp/round/dispatch-record.json --id d1 --outcome done --agent-id a1b2c3
  python3 dispatch-record.py summary --record /tmp/round/dispatch-record.json
"""


class UsageError(Exception):
    """A command line the parser rejects."""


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


def load_record(path: Path) -> dict[str, Any]:
    """Read the round's record, refusing a missing or unreadable one."""
    if not path.is_file():
        raise RefusalError(f"No record at {path}.", f"Run python3 {PROGRAM_NAME} begin first.")
    try:
        record = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        raise RefusalError(f"Cannot read the record {path}: {error}.", "Start a new round in a new scratch directory.") from error
    if record.get("version") != RECORD_VERSION:
        raise RefusalError(f"The record {path} has an unknown version.", "Start a new round in a new scratch directory.")
    return record


def save_record(path: Path, record: dict[str, Any]) -> None:
    """Save the record atomically, so an interrupted write never leaves a
    truncated record behind.
    """
    temp_path = path.with_name(f".{path.name}.{os.getpid()}.tmp")
    temp_path.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
    os.replace(temp_path, path)


def has_done(record: dict[str, Any], role: str, *, confirmation: bool | None = None) -> bool:
    """Return whether a dispatch of this role finished `done`, optionally of
    one kind.
    """
    return any(
        entry["role"] == role and entry["outcome"] == "done" and (confirmation is None or entry["confirmation"] == confirmation)
        for entry in record["dispatches"]
    )


def confirmation_sections(record: dict[str, Any], record_path: Path) -> list[str] | None:
    """Return None for a first style check, or the changed sections a
    confirmation covers. Refuse a confirmation that already ran, or one that
    an unchanged draft does not owe.
    """
    if not has_done(record, "style"):
        return None
    if has_done(record, "style", confirmation=True):
        raise RefusalError("A style confirmation already ran in this round.", "Report anything still open instead of running another.")
    draft = Path(record["draft"])
    if hash_file(draft) == record.get("styleDoneHash"):
        raise RefusalError("The draft has not changed since the style check.", "No confirmation is owed. Publish the walkthrough.")
    style_done_text = (record_path.parent / STYLE_DONE_COPY).read_text(encoding="utf-8")
    draft_text = draft.read_text(encoding="utf-8") if draft.is_file() else ""
    return get_changed_sections_from_drafts(style_done_text, draft_text)


def snapshot_draft(record: dict[str, Any], record_path: Path, dispatch_id: str) -> str | None:
    """Copy the draft beside the record and return the copy's path, or None
    without a draft.
    """
    draft = Path(record["draft"])
    if not draft.is_file():
        return None
    snapshot = record_path.parent / f"{dispatch_id}-before.md"
    shutil.copyfile(draft, snapshot)
    return str(snapshot)


def restore_draft(record: dict[str, Any], entry: dict[str, Any]) -> bool:
    """Put the draft back as it was when the dispatch started; return
    whether it changed.
    """
    draft = Path(record["draft"])
    if hash_file(draft) == entry["startHash"]:
        return False
    if entry["snapshot"]:
        shutil.copyfile(entry["snapshot"], draft)
    else:
        draft.unlink()
    return True


def pending_threads_path(record_path: Path, dispatch_id: str) -> Path:
    """Return the scratch path reserved for this attempt's explainer batch."""
    return record_path.absolute().with_name(f"{dispatch_id}-threads.json")


def start(args: argparse.Namespace) -> dict[str, Any]:
    """Open a dispatch for one role and return what the controller launches
    with.
    """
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
    if args.role == "thread-writer":
        result["pendingThreads"] = str(pending_threads_path(record_path, dispatch_id))
    if sections is not None:
        result["changedSections"] = sections
    return result


def find_open(record: dict[str, Any], dispatch_id: str) -> dict[str, Any]:
    """Return the named dispatch, refusing one that is unknown or already
    finished.
    """
    entry = next((item for item in record["dispatches"] if item["id"] == dispatch_id), None)
    if entry is None or entry["outcome"] is not None:
        raise RefusalError(f"Dispatch {dispatch_id} is not open.", f"Run python3 {PROGRAM_NAME} summary to see the open dispatch.")
    return entry


def forced_failure(record: dict[str, Any], entry: dict[str, Any], agent_id: str | None, outcome: str) -> str | None:
    """Return why a reported outcome must be recorded as a failure, or None."""
    is_inline = entry["inlineAuthorization"] is not None
    used_agent_ids = {item["agentId"] for item in record["dispatches"] if item is not entry and item["inlineAuthorization"] is None}
    if not is_inline and agent_id in used_agent_ids:
        return f"reused agent {agent_id}: every dispatch needs a fresh subagent"
    changed = hash_file(Path(record["draft"])) != entry["startHash"]
    if entry["role"] == "clarity" and outcome == "done" and changed:
        return "the clarity pass changed the draft, which it may not edit"
    return None


def record_style_done(record: dict[str, Any], record_path: Path, entry: dict[str, Any]) -> None:
    """Keep the draft as the style check left it, for the confirmation's
    comparison.
    """
    if entry["role"] != "style" or entry["confirmation"]:
        return
    record["styleDoneHash"] = hash_file(Path(record["draft"]))
    shutil.copyfile(record["draft"], record_path.parent / STYLE_DONE_COPY)


def finish(args: argparse.Namespace) -> tuple[dict[str, Any], str | None]:
    """Close the open dispatch; return the result and the reason for a
    forced failure.
    """
    record_path = Path(args.record)
    record = load_record(record_path)
    entry = find_open(record, args.id)
    if entry["inlineAuthorization"] is None and not args.agent_id:
        raise RefusalError("A subagent dispatch needs --agent-id.", "Pass the launcher's agent id, or the dispatch id when it gives none.")
    is_orca_worker = (args.agent_id or "").startswith(ORCA_WORKER_PREFIXES)
    if is_orca_worker and args.outcome == "done" and args.orca_reason is None:
        raise RefusalError(
            f"{args.agent_id} is an Orca worker, not a native subagent.",
            "Record the dispatch as failed and launch it with the native subagent tool. "
            "Pass --orca-reason with that tool's error if it could not run this role.",
        )
    reason = forced_failure(record, entry, args.agent_id, args.outcome)
    batch = pending_threads_path(record_path, entry["id"]) if entry["role"] == "thread-writer" else None
    if batch and not reason and args.outcome == "done" and not batch.is_file():
        reason = "the thread writer did not stage its explainer batch"
    outcome = "failed" if reason else args.outcome
    if batch and outcome != "done":
        batch.unlink(missing_ok=True)
    restored = restore_draft(record, entry) if outcome != "done" else False
    entry.update({"agentId": args.agent_id, "outcome": outcome, "note": reason or args.note or "", "orcaReason": args.orca_reason if is_orca_worker else None})
    entry["endHash"] = hash_file(Path(record["draft"]))
    if outcome == "done":
        record_style_done(record, record_path, entry)
    save_record(record_path, record)
    result = {"id": entry["id"], "outcome": outcome, "restored": restored, "draftChanged": entry["endHash"] != entry["startHash"]}
    if batch and outcome == "done":
        result["acceptedThreads"] = str(batch)
    return result, reason


def confirmation_status(record: dict[str, Any]) -> str:
    """Return whether the round's style confirmation ran, is owed, or is not
    needed, or that no style check has finished yet.
    """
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


def summary_row(entry: dict[str, Any]) -> str:
    """Return one dispatch's row of the summary's dispatch table."""
    role = f"{entry['role']} (confirmation)" if entry["confirmation"] else entry["role"]
    attempt = f"{entry['attempt']} ({entry['route']})"
    note = entry["note"].replace("|", "\\|")
    return f"| {entry['id']} | {role} | {entry['tier']} | {attempt} | {launch_label(entry)} | {entry['outcome'] or 'open'} | {note} |"


def summary(record: dict[str, Any]) -> str:
    """Return the dispatch table and the round's closing lines as markdown."""
    inline_lines = [f'Inline work the user authorized: "{entry["inlineAuthorization"]}"' for entry in record["dispatches"] if entry["inlineAuthorization"] is not None]
    orca_lines = [f"Orca worker instead of a native subagent ({entry['role']}): {entry['orcaReason']}" for entry in record["dispatches"] if entry.get("orcaReason")]
    lines = [
        "| Dispatch | Role | Tier | Attempt | Launched with | Outcome | Note |",
        "| --- | --- | --- | --- | --- | --- | --- |",
        *(summary_row(entry) for entry in record["dispatches"]),
        "",
        f"Pass tier: {record['passTier']}. {len(record['dispatches'])} of {MAX_DISPATCHES} dispatches. Style confirmation: {confirmation_status(record)}.",
        *inline_lines,
        *orca_lines,
        "Launch settings are as requested; the runtime confirmed no model.",
    ]
    return "\n".join(lines) + "\n"


def begin(args: argparse.Namespace) -> dict[str, Any]:
    """Create an empty record for one round, refusing to reuse an existing
    one.
    """
    record_path = Path(args.record)
    if record_path.exists():
        raise RefusalError(f"A record already exists at {record_path}.", "Use a new scratch directory for each round.")
    record = {"version": RECORD_VERSION, "mode": args.mode, "passTier": args.pass_tier, "draft": str(Path(args.draft).absolute()), "dispatches": []}
    save_record(record_path, record)
    return {"record": str(record_path), "mode": args.mode, "passTier": args.pass_tier, "draft": record["draft"]}


def build_parser() -> _Parser:
    """Build the command line parser, the single source of the help text."""
    parser = _Parser(
        prog=PROGRAM_NAME,
        allow_abbrev=False,
        description="Record and police the subagent dispatches of one walkthrough round.",
        epilog=EXAMPLES,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    record_option_parser = argparse.ArgumentParser(add_help=False)
    record_option_parser.add_argument("--record", required=True, metavar="<file>", help="the round's record, in the scratch directory")
    commands = parser.add_subparsers(dest="command", required=True, parser_class=_Parser)
    begin_parser = commands.add_parser("begin", parents=[record_option_parser], help="create the round's record")
    begin_parser.add_argument("--mode", required=True, choices=MODES)
    begin_parser.add_argument("--pass-tier", required=True, choices=PASS_TIERS, help="small skips the background and clarity passes")
    begin_parser.add_argument("--draft", required=True, metavar="<file>", help="the scratch walkthrough draft")
    start_parser = commands.add_parser("start", parents=[record_option_parser], help="open a dispatch and print its route")
    start_parser.add_argument("--role", required=True, choices=tuple(ROLES))
    start_parser.add_argument("--launch-model", metavar="<model>", help="the model passed to the launcher, or inherit")
    start_parser.add_argument("--launch-effort", metavar="<effort>", help="the effort passed to the launcher")
    start_parser.add_argument("--inline-authorization", metavar="<words>", help="the user's own words authorizing inline work")
    finish_parser = commands.add_parser("finish", parents=[record_option_parser], help="close the open dispatch")
    finish_parser.add_argument("--id", required=True, metavar="<id>")
    finish_parser.add_argument("--outcome", required=True, choices=OUTCOMES)
    finish_parser.add_argument("--agent-id", metavar="<id>", help="the launcher's agent id, or the dispatch id")
    finish_parser.add_argument("--note", metavar="<text>", help="why a dispatch failed")
    finish_parser.add_argument("--orca-reason", metavar="<error>", help="the native subagent tool's error, when an Orca worker ran the role instead")
    commands.add_parser("summary", parents=[record_option_parser], help="print the dispatch table")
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
        if getattr(args, "orca_reason", None) is not None and not args.orca_reason.strip():
            raise UsageError("--orca-reason needs the native subagent tool's own error.")
    except UsageError as error:
        emit_error(err, str(error), f"Run python3 {PROGRAM_NAME} --help for usage.")
        return 2
    try:
        return run_command(args, out, err)
    except RefusalError as error:
        emit_error(err, str(error), error.remedy)
        return 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
