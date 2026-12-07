#!/usr/bin/env python3
"""Render a review's guide.md from its guide.json.

guide.md is a deterministic rendering of guide.json and the branch name, and
is never written by hand. It carries no thread counts and no viewed-state
columns: viewers compute those live, and any copy here would go stale as soon
as a reviewer or another tool writes threads or viewed state.

Usage:
  python3 render-guide.py <guide.json> --branch <name>

Prints the markdown on stdout. Exit 0 on success, 1 when the guide cannot be
read or rendered, 2 on a usage error.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import Any, NoReturn, TextIO

PROGRAM_NAME = "render-guide.py"
EXAMPLES = """examples:
  python3 render-guide.py "$REVIEW_DIR/guide.json" --branch feat/share
  python3 render-guide.py guide.json --branch main > guide.md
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


def escape_cell(text: str) -> str:
    """Escape pipes so a value stays inside one markdown table cell."""
    return text.replace("|", "\\|")


def render_group(group: Mapping[str, Any]) -> list[str]:
    """Render one guide group: heading, kind and ticket, orient, and file table."""
    kind_line = f"_{group['kind']}_"
    if group.get("ticket") is not None:
        kind_line += f" · {group['ticket']}"
    lines = [f"## Group {group['n']}. {group['name']}", "", kind_line, ""]
    orient = str(group.get("orient") or "")
    if orient.strip():
        lines += [orient, ""]
    lines += ["| File | Note |", "| --- | --- |"]
    lines += [f"| `{escape_cell(entry['path'])}` | {escape_cell(entry['tag'])} |" for entry in group["files"]]
    return lines


def render_guide_markdown(guide: Mapping[str, Any], branch: str) -> str:
    """Return guide.md for a guide.json document, ending with exactly one newline."""
    groups = guide["groups"]
    file_count = sum(len(group["files"]) for group in groups)
    lines = [
        f"# Diff guide: {branch} vs {guide['comparison']}",
        "",
        f"_{file_count} files · {len(groups)} groups · generated {guide['generatedAt']}_",
    ]
    for group in groups:
        lines += ["", *render_group(group)]
    return "\n".join(lines) + "\n"


def build_parser() -> _Parser:
    """Build the command line parser, the single source of the help text."""
    parser = _Parser(
        prog=PROGRAM_NAME,
        allow_abbrev=False,
        description="Render a review's guide.md from its guide.json and print it on stdout.",
        epilog=EXAMPLES,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("guide_path", metavar="<guide.json>", help="path to the review's guide.json")
    parser.add_argument("--branch", required=True, metavar="<name>", help="branch name shown in the guide's title")
    return parser


def main(argv: Sequence[str], *, stdout: TextIO | None = None, stderr: TextIO | None = None) -> int:
    """Print guide.md for a guide.json; return 0, 1, or 2."""
    out = sys.stdout if stdout is None else stdout
    err = sys.stderr if stderr is None else stderr
    parser = build_parser()
    if any(arg in ("-h", "--help") for arg in argv[1:]):
        out.write(parser.format_help())
        return 0
    try:
        args = parser.parse_args(list(argv[1:]))
    except UsageError as exc:
        emit_error(err, str(exc), f"Run: python3 {PROGRAM_NAME} <guide.json> --branch <name>")
        err.write(parser.format_usage())
        return 2
    try:
        guide = json.loads(Path(args.guide_path).read_text(encoding="utf-8"))
        markdown = render_guide_markdown(guide, args.branch)
    except (OSError, ValueError, KeyError, TypeError) as exc:
        emit_error(
            err,
            f"Cannot render {args.guide_path}: {exc}",
            "Check it with review_store.py validate guide <path>, fix it, and retry.",
        )
        return 1
    out.write(markdown)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
