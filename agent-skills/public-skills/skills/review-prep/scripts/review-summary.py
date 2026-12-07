#!/usr/bin/env python3
"""Print a prepared review's navigation summary without writing anything.

Reads guide.json from the review directory, after the review store helper
validates it, and the threads and viewed state through review_store.py. Then
prints a summary block: thread and file counts, viewed progress over the
reviewable files, each group's files with their thread counts and viewed
marks, the generated group as one line, and the review directory. A file
viewed earlier whose content has since changed shows as changed by hashing it
in memory: this script never runs viewed refresh and never writes viewed.json.

Usage:
  python3 review-summary.py [--repo <path>] --comparison <c>

Exit 0 on success, 1 on a helper or runtime error, 2 on a usage error, and 3
when no guide.json exists, which means no review is prepared.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import subprocess
import sys
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any, NoReturn, TextIO

PROGRAM_NAME = "review-summary.py"
HELPER_PATH = Path(__file__).with_name("review_store.py")
ROSTER_LINE_LIMIT = 30
NO_REVIEW_EXIT = 3
FILE_ANCHOR_KINDS = frozenset({"line", "range", "file"})
VIEWED_MARK = "✅"
CHANGED_MARK = "⚠️"
EXAMPLES = """examples:
  python3 review-summary.py --comparison develop
  python3 review-summary.py --repo ../app --comparison .
"""


class UsageError(Exception):
    """A command line the parser rejects."""


class SummaryError(Exception):
    """A helper or runtime failure that exits 1."""

    def __init__(self, message: str, remedy: str, details: str = "") -> None:
        super().__init__(message)
        self.remedy = remedy
        self.details = details


class _Parser(argparse.ArgumentParser):
    def error(self, message: str) -> NoReturn:
        raise UsageError(message)


@dataclass(frozen=True)
class FileRow:
    """One reviewable file's line in the roster."""

    path: str
    tag: str
    threads: int
    mark: str


@dataclass(frozen=True)
class GroupRows:
    """One reviewable guide group with its file rows."""

    group_number: int
    name: str
    orient: str
    files: tuple[FileRow, ...]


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


def plural(count: int, noun: str) -> str:
    """Format a count with its singular or plural noun."""
    return f"{count} {noun}" if count == 1 else f"{count} {noun}s"


def run_helper_json(args: Sequence[str], env: Mapping[str, str]) -> Any:
    """Run the vendored review store helper and parse its JSON stdout."""
    completed = subprocess.run([sys.executable, str(HELPER_PATH), *args], capture_output=True, text=True, env=dict(env), check=False)
    if completed.returncode != 0:
        raise SummaryError("review_store.py failed.", "Fix the reported problem and retry.", (completed.stdout + completed.stderr).strip())
    return json.loads(completed.stdout)


def disk_content_hash(repo_root: Path, rel_path: str) -> str:
    """Hash a file the way the review store helper does: sha256 bytes, link text, or deleted."""
    full_path = repo_root / rel_path
    if not full_path.exists():
        return "deleted"
    if full_path.is_symlink():
        return "sha256:" + hashlib.sha256(str(os.readlink(full_path)).encode("utf-8")).hexdigest()
    return "sha256:" + hashlib.sha256(full_path.read_bytes()).hexdigest()


def viewed_mark(entry: Mapping[str, Any] | None, repo_root: Path, rel_path: str) -> str:
    """Return the viewed mark for a file, comparing hashes in memory only."""
    if not entry or entry["state"] == "UNVIEWED":
        return ""
    if entry["state"] == "DISMISSED":
        return CHANGED_MARK
    stored_hash = entry.get("contentHash")
    return VIEWED_MARK if stored_hash is None or stored_hash == disk_content_hash(repo_root, rel_path) else CHANGED_MARK


def thread_counts(threads: Sequence[Mapping[str, Any]]) -> dict[str, int]:
    """Count threads per file over line, range, and file anchors."""
    counts: dict[str, int] = {}
    for thread in threads:
        anchor = thread["anchor"]
        if anchor.get("kind") in FILE_ANCHOR_KINDS and anchor.get("file"):
            counts[anchor["file"]] = counts.get(anchor["file"], 0) + 1
    return counts


def build_groups(guide: Mapping[str, Any], threads: Sequence[Mapping[str, Any]], viewed: Mapping[str, Any], repo_root: Path) -> tuple[list[GroupRows], int]:
    """Split the guide into reviewable group rows and a generated file count."""
    counts = thread_counts(threads)
    groups: list[GroupRows] = []
    generated_count = 0
    for group in guide["groups"]:
        if group["kind"] == "generated":
            generated_count += len(group["files"])
            continue
        rows = tuple(
            FileRow(entry["path"], entry["tag"], counts.get(entry["path"], 0), viewed_mark(viewed.get(entry["path"]), repo_root, entry["path"]))
            for entry in group["files"]
        )
        groups.append(GroupRows(group["n"], group["name"], group.get("orient") or "", rows))
    return groups, generated_count


def render_box(title: str, rows: Sequence[str]) -> list[str]:
    """Draw the summary's header box around its rows."""
    heading = f"─ {title} "
    cells = [f"  {row} " for row in rows]
    width = max(len(heading), *(len(cell) for cell in cells))
    return [
        "┌" + heading + "─" * (width - len(heading)) + "┐",
        *("│" + cell + " " * (width - len(cell)) + "│" for cell in cells),
        "└" + "─" * width + "┘",
    ]


def render_group_files(group: GroupRows) -> list[str]:
    """List one group's files with tree branches, thread counts, tags, and marks."""
    heading = f"**GROUP {group.group_number}: {group.name}**" + (f"  *({group.orient})*" if group.orient else "")
    lines = [heading]
    for index, row in enumerate(group.files):
        branch = "└─" if index == len(group.files) - 1 else "├─"
        mark = f" {row.mark}" if row.mark else ""
        lines.append(f"  {branch} `{row.path}`  [{plural(row.threads, 'thread')}] · {row.tag}{mark}")
    return lines


def render_group_line(group: GroupRows) -> str:
    """Summarize one group in a single line for a long roster."""
    threads = sum(row.threads for row in group.files)
    viewed = sum(1 for row in group.files if row.mark == VIEWED_MARK)
    return f"**GROUP {group.group_number}: {group.name}** · {plural(len(group.files), 'file')} · {plural(threads, 'thread')} · {viewed}/{len(group.files)} viewed"


def render_summary(paths: Mapping[str, str], threads: Sequence[Mapping[str, Any]], groups: Sequence[GroupRows], generated_count: int) -> str:
    """Return the full navigation summary block."""
    reviewable = [row for group in groups for row in group.files]
    open_threads = [thread for thread in threads if thread["state"] == "open"]
    awaiting = [thread for thread in open_threads if thread["messages"][-1]["authorRole"] == "human"]
    viewed = sum(1 for row in reviewable if row.mark == VIEWED_MARK)
    sections = [
        render_box(
            f"REVIEW · {paths['branch']} vs {paths['comparison']}",
            [
                f"{plural(len(threads), 'thread')} ({len(open_threads)} open, {len(awaiting)} awaiting agent) · {plural(len(reviewable) + generated_count, 'file')}",
                f"{viewed}/{len(reviewable)} reviewable files viewed",
            ],
        )
    ]
    if sum(1 + len(group.files) for group in groups) > ROSTER_LINE_LIMIT:
        sections.append([render_group_line(group) for group in groups])
    else:
        sections.extend(render_group_files(group) for group in groups)
    if generated_count:
        sections.append([f"**GENERATED:** {plural(generated_count, 'file')}, review not required"])
    sections.append([f"→ Review files: {paths['reviewDir']}"])
    return "\n\n".join("\n".join(section) for section in sections) + "\n"


def repo_root_for(repo: str | None, env: Mapping[str, str]) -> Path:
    """Return the root of the worktree whose file hashes will be read."""
    completed = subprocess.run(["git", "rev-parse", "--show-toplevel"], cwd=repo or None, capture_output=True, text=True, env=dict(env), check=False)
    if completed.returncode != 0:
        raise SummaryError("Not inside a Git repository.", "Run inside the repository or pass --repo <path>.", completed.stderr.strip())
    return Path(completed.stdout.strip())


def summarize(repo: str | None, comparison: str, env: Mapping[str, str]) -> tuple[int, str]:
    """Return the exit code and the text to print on stdout."""
    scope = (["--repo", repo] if repo else []) + ["--comparison", comparison]
    paths = run_helper_json([*scope, "resolve-dir"], env)
    guide_path = Path(paths["reviewDir"]) / "guide.json"
    if not guide_path.is_file():
        return NO_REVIEW_EXIT, f"No review is prepared for {paths['branch']} vs {paths['comparison']}: guide.json is missing.\n"
    run_helper_json(["validate", "guide", str(guide_path)], env)
    guide = json.loads(guide_path.read_text(encoding="utf-8"))
    threads = run_helper_json([*scope, "threads", "list"], env)["threads"]
    viewed = run_helper_json([*scope, "viewed", "list"], env)["files"]
    groups, generated_count = build_groups(guide, threads, viewed, repo_root_for(repo, env))
    return 0, render_summary(paths, threads, groups, generated_count)


def build_parser() -> _Parser:
    """Build the command line parser, the single source of the help text."""
    parser = _Parser(
        prog=PROGRAM_NAME,
        allow_abbrev=False,
        description="Print a prepared review's navigation summary. Writes nothing.",
        epilog=EXAMPLES,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("--repo", metavar="<path>", help="repository to resolve (default: current directory)")
    parser.add_argument("--comparison", required=True, metavar="<c>", help="., working, staged, or a base ref")
    return parser


def main(argv: Sequence[str], *, stdout: TextIO | None = None, stderr: TextIO | None = None, env: Mapping[str, str] | None = None) -> int:
    """Print the summary; return 0, 1, 2, or 3."""
    out = sys.stdout if stdout is None else stdout
    err = sys.stderr if stderr is None else stderr
    parser = build_parser()
    if any(arg in ("-h", "--help") for arg in argv[1:]):
        out.write(parser.format_help())
        return 0
    try:
        args = parser.parse_args(list(argv[1:]))
    except UsageError as exc:
        emit_error(err, str(exc), f"Run python3 {PROGRAM_NAME} --help for usage.")
        err.write(parser.format_usage())
        return 2
    try:
        code, text = summarize(args.repo, args.comparison, dict(os.environ if env is None else env))
    except SummaryError as exc:
        if exc.details:
            err.write(exc.details + "\n")
        emit_error(err, str(exc), exc.remedy)
        return 1
    out.write(text)
    return code


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
