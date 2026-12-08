#!/usr/bin/env python3
"""Render a review's walkthrough.md to its PDF in the review directory.

The caller never chooses the PDF location: review_store.py resolve-dir names
the review directory and the PDF file name, and this script always writes
<reviewDir>/pdfs/<pdfName> with markdown-to-pdf --compact, plus the options from the repository's PDF
profile (.ava-review/pdf-profile.json) when one exists and applies. It renders into a
staging directory inside pdfs/ and replaces the PDF atomically with mode 0600,
so a failed render leaves the previous PDF intact.

Usage:
  python3 render-pdf.py [--repo <path>] [--comparison <c>]

Prints the absolute PDF path on stdout; progress and errors go to stderr.
Exit 0 on success, 1 on a missing converter, a missing walkthrough.md, or a
failed render, 2 on a usage error.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
from collections.abc import Mapping, Sequence
from datetime import date
from pathlib import Path
from typing import NoReturn, TextIO

from artifact_io import check_artifact_path, fsync_directory, state_root_for
import pdf_profile

PROGRAM_NAME = "render-pdf.py"
HELPER_PATH = Path(__file__).with_name("review_store.py")
EXAMPLES = """examples:
  python3 render-pdf.py --comparison develop
  python3 render-pdf.py --repo ../app --comparison .
"""


class UsageError(Exception):
    """A command line the parser rejects."""


class RenderError(Exception):
    """A missing dependency or failed render that exits 1."""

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


def resolve_review(repo: str | None, comparison: str | None, env: Mapping[str, str]) -> dict[str, str]:
    """Return resolve-dir's JSON through the vendored review store helper."""
    args = (["--repo", repo] if repo else []) + (["--comparison", comparison] if comparison else [])
    completed = subprocess.run([sys.executable, str(HELPER_PATH), *args, "resolve-dir"], capture_output=True, text=True, env=dict(env), check=False)
    if completed.returncode != 0:
        raise RenderError(f"review_store.py resolve-dir failed: {completed.stderr.strip()}", "Run inside a Git repository or pass --repo <path>.")
    return json.loads(completed.stdout)


def build_converter_failure_remedy(has_profile_args: bool) -> str:
    """Name what to fix when markdown-to-pdf rejects a render."""
    if has_profile_args:
        return "Fix the Markdown or Mermaid syntax in walkthrough.md, or the PDF profile option the error names in .ava-review/pdf-profile.json, and retry."
    return "Fix the Markdown or Mermaid syntax in walkthrough.md and retry."


def run_converter(converter: str, markdown: Path, target: Path, env: Mapping[str, str], extra_args: Sequence[str] = ()) -> None:
    """Render into a staging directory inside pdfs/ and atomically replace target."""
    with tempfile.TemporaryDirectory(dir=target.parent, prefix=".tmp-pdf-") as staging_dir:
        staged = Path(staging_dir) / target.name
        completed = subprocess.run(
            [converter, str(markdown), "--out", str(staged), "--compact", *extra_args],
            stdin=subprocess.DEVNULL,
            capture_output=True,
            text=True,
            env=dict(env),
            check=False,
        )
        if completed.returncode != 0:
            details = (completed.stderr or completed.stdout).strip() or f"exit status {completed.returncode}"
            raise RenderError(f"markdown-to-pdf failed: {details}", build_converter_failure_remedy(bool(extra_args)))
        if not staged.is_file() or staged.stat().st_size == 0:
            raise RenderError("markdown-to-pdf exited 0 without writing the PDF.", "Check that markdown-to-pdf supports --out and retry.")
        os.chmod(staged, 0o600)
        os.replace(staged, target)
    fsync_directory(target.parent)


def resolve_profile_args(repo: str | None, converter: str, env: Mapping[str, str], stderr: TextIO) -> list[str]:
    """Return the converter arguments from the repository's PDF profile, when one applies."""
    directory = Path(repo) if repo else Path.cwd()
    try:
        args, note = pdf_profile.resolve_profile_args(directory, converter, env, date.today().year)
    except pdf_profile.ProfileError as exc:
        raise RenderError(str(exc), exc.remedy) from exc
    if note:
        stderr.write(f"{note}\n")
    return args


def render(repo: str | None, comparison: str | None, env: Mapping[str, str], stderr: TextIO) -> Path:
    """Render the walkthrough PDF and return its absolute path."""
    converter = shutil.which("markdown-to-pdf", path=env.get("PATH"))
    if converter is None:
        raise RenderError(
            "Required command 'markdown-to-pdf' was not found on PATH.",
            "Install markdown-to-pdf, confirm `command -v markdown-to-pdf` succeeds, and retry.",
        )
    paths = resolve_review(repo, comparison, env)
    state_root = state_root_for(paths)
    markdown = Path(paths["reviewDir"]) / "walkthrough.md"
    check_artifact_path(markdown, state_root)
    if not markdown.is_file():
        raise RenderError(f"No walkthrough.md in {paths['reviewDir']}.", "Save the walkthrough with save-artifact.py walkthrough.md first, then retry.")
    profile_args = resolve_profile_args(repo, converter, env, stderr)
    pdfs_dir = markdown.parent / "pdfs"
    target = pdfs_dir / paths["pdfName"]
    check_artifact_path(target, state_root)
    was_created = not pdfs_dir.exists()
    pdfs_dir.mkdir(mode=0o700, exist_ok=True)
    os.chmod(pdfs_dir, 0o700)
    stderr.write(f"⏳ Rendering {markdown} -> {target} (--compact)...\n")
    try:
        run_converter(converter, markdown, target, env, profile_args)
    except RenderError:
        if was_created and not any(pdfs_dir.iterdir()):
            pdfs_dir.rmdir()
        raise
    return target


def build_parser() -> _Parser:
    """Build the command line parser, the single source of the help text."""
    parser = _Parser(
        prog=PROGRAM_NAME,
        allow_abbrev=False,
        description="Render <reviewDir>/walkthrough.md to <reviewDir>/pdfs/<pdfName> with markdown-to-pdf --compact, plus the repository's PDF profile when one applies.",
        epilog=EXAMPLES,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("--repo", metavar="<path>", help="repository to resolve (default: current directory)")
    parser.add_argument("--comparison", metavar="<c>", help="., working, staged, or a base ref (default: the helper's default base)")
    return parser


def main(argv: Sequence[str], *, stdout: TextIO | None = None, stderr: TextIO | None = None, env: Mapping[str, str] | None = None) -> int:
    """Render the walkthrough PDF; return 0, 1, or 2."""
    out = sys.stdout if stdout is None else stdout
    err = sys.stderr if stderr is None else stderr
    parser = build_parser()
    if any(arg in ("-h", "--help") for arg in argv[1:]):
        out.write(parser.format_help())
        return 0
    try:
        args = parser.parse_args(list(argv[1:]))
    except UsageError as exc:
        emit_error(err, str(exc), f"The PDF location and converter flags are fixed. Run python3 {PROGRAM_NAME} --help for usage.")
        err.write(parser.format_usage())
        return 2
    try:
        target = render(args.repo, args.comparison, dict(os.environ if env is None else env), err)
    except RenderError as exc:
        emit_error(err, str(exc), exc.remedy)
        return 1
    except OSError as exc:
        emit_error(err, f"Cannot write the walkthrough PDF: {exc}", "Check the review directory and retry.")
        return 1
    err.write(_paint(err, "1;32", f"✅ Wrote {target}") + "\n")
    out.write(f"{target}\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
