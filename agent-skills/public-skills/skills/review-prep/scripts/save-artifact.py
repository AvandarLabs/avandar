#!/usr/bin/env python3
"""Save one review file into the review directory, validated and atomic.

The review directory comes from review_store.py resolve-dir, never from the
caller, so no artifact can land anywhere else. A guide.json is checked against
the resolved comparison, stamped with generatedAt, validated by the review
store helper, and checked for exact diff coverage before anything is written;
guide.md is then rendered from it by render-guide.py. Markdown files are
checked against their structural rules. Every file is written through a
temporary sibling, fsynced, and renamed into place with mode 0600, and every
directory this script creates gets mode 0700.

Usage:
  python3 save-artifact.py [--repo <path>] --comparison <c> <artifact> <source-path | ->
  python3 save-artifact.py [--repo <path>] --comparison <c> --check <artifact> <source-path | ->
  python3 save-artifact.py [--repo <path>] --comparison <c> --assets-dir

Prints {"written": [<absolute paths>]} on stdout, or the assets directory.
--check applies the same validation and writes nothing.
Exit 0 on success, 1 on a validation or runtime error, 2 on a usage error.
"""

from __future__ import annotations

import argparse
import fcntl
import importlib.util
import json
import os
import re
import secrets
import subprocess
import sys
import tempfile
from collections.abc import Iterator, Mapping, Sequence
from contextlib import ExitStack, contextmanager
from datetime import datetime, timezone
from pathlib import Path
from types import ModuleType
from typing import Any, NoReturn, TextIO

from artifact_io import check_artifact_path, fsync_directory, state_root_for

PROGRAM_NAME = "save-artifact.py"
HELPER_PATH = Path(__file__).with_name("review_store.py")
RENDER_GUIDE_PATH = Path(__file__).with_name("render-guide.py")
ARTIFACTS = ("guide.json", "summary.md", "test-plan.md", "walkthrough.md")
NUMBERED_STEP_RE = re.compile(r"^\d+\. ", re.MULTILINE)
EXAMPLES = """artifacts:
  guide.json, summary.md, test-plan.md, or walkthrough.md. guide.md is refused:
  it is only ever rendered from guide.json.

examples:
  python3 save-artifact.py --comparison develop guide.json /tmp/guide.json
  python3 save-artifact.py --comparison . summary.md - < /tmp/summary.md
  python3 save-artifact.py --comparison develop --check walkthrough.md /tmp/walkthrough.md
  python3 save-artifact.py --comparison develop --assets-dir
"""


class UsageError(Exception):
    """A command line the parser rejects."""


class ArtifactError(Exception):
    """A validation or runtime failure that writes nothing and exits 1."""

    def __init__(self, message: str, remedy: str, details: str = "") -> None:
        super().__init__(message)
        self.remedy = remedy
        self.details = details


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


def repo_args(repo: str | None) -> list[str]:
    """Return the optional repository argument for the helper."""
    return ["--repo", repo] if repo else []


def run_helper(args: Sequence[str], env: Mapping[str, str]) -> subprocess.CompletedProcess[str]:
    """Run the vendored review store helper as a subprocess."""
    return subprocess.run(
        [sys.executable, str(HELPER_PATH), *args],
        capture_output=True,
        text=True,
        env=dict(env),
        check=False,
    )


def resolve_review(repo: str | None, comparison: str, env: Mapping[str, str]) -> dict[str, str]:
    """Return resolve-dir's JSON for the repository and comparison."""
    completed = run_helper([*repo_args(repo), "--comparison", comparison, "resolve-dir"], env)
    if completed.returncode != 0:
        raise ArtifactError(
            "review_store.py resolve-dir failed.",
            "Run inside a Git repository or pass --repo <path>.",
            completed.stderr.strip(),
        )
    return json.loads(completed.stdout)


def ensure_private_dirs(target: Path, state_root: Path) -> None:
    """Create every missing directory from state_root down to target with mode 0700."""
    check_artifact_path(target, state_root)
    state_root.parent.mkdir(parents=True, exist_ok=True)
    chain = [target, *target.parents]
    missing = [directory for directory in chain[: chain.index(state_root) + 1] if not directory.exists()]
    for directory in reversed(missing):
        try:
            directory.mkdir(mode=0o700)
        except FileExistsError:
            continue
        os.chmod(directory, 0o700)


@contextmanager
def staged_artifact(target: Path, payload: bytes) -> Iterator[Path]:
    """Stage flushed bytes in a private sibling, removing it on exit."""
    temp_path = target.with_name(f".{target.name}.{os.getpid()}.{secrets.token_hex(6)}.tmp")
    descriptor = os.open(temp_path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    try:
        with os.fdopen(descriptor, "wb") as handle:
            handle.write(payload)
            handle.flush()
            os.fsync(handle.fileno())
        os.chmod(temp_path, 0o600)
        yield temp_path
    finally:
        temp_path.unlink(missing_ok=True)


def atomic_write(target: Path, payload: bytes) -> None:
    """Replace one artifact atomically with its staged bytes."""
    with staged_artifact(target, payload) as staged:
        os.replace(staged, target)
    fsync_directory(target.parent)


def write_guide_pair(outputs: Sequence[tuple[Path, bytes]]) -> None:
    """Serialize guide saves and restore the previous JSON if Markdown installation fails."""
    (guide_json, json_bytes), (guide_markdown, markdown_bytes) = outputs
    descriptor = os.open(guide_json.parent, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        fcntl.flock(descriptor, fcntl.LOCK_EX)
        with ExitStack() as staging:
            staged_json = staging.enter_context(staged_artifact(guide_json, json_bytes))
            staged_markdown = staging.enter_context(staged_artifact(guide_markdown, markdown_bytes))
            saved_json = (
                staging.enter_context(staged_artifact(guide_json, guide_json.read_bytes()))
                if guide_json.exists()
                else None
            )
            os.replace(staged_json, guide_json)
            try:
                os.replace(staged_markdown, guide_markdown)
            except OSError:
                if saved_json is None:
                    guide_json.unlink()
                else:
                    os.replace(saved_json, guide_json)
                raise
    finally:
        os.close(descriptor)
        fsync_directory(guide_json.parent)


def utc_now() -> str:
    """Return the current UTC timestamp at second precision."""
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def check_helper_report(completed: subprocess.CompletedProcess[str], message: str) -> None:
    """Raise an artifact error that preserves the helper's diagnostics."""
    if completed.returncode != 0:
        raise ArtifactError(message, "Fix the guide from the report above and save again.", (completed.stdout + completed.stderr).strip())


def prepare_guide(source_text: str, paths: Mapping[str, str], repo: str | None, env: Mapping[str, str]) -> dict[str, Any]:
    """Parse, check, stamp, validate, and coverage-check a guide before any write."""
    try:
        guide = json.loads(source_text)
    except json.JSONDecodeError as exc:
        raise ArtifactError(f"guide.json is not valid JSON: {exc}", "Fix the JSON and save again.") from exc
    if not isinstance(guide, dict):
        raise ArtifactError("guide.json must be a JSON object.", "Write an object with version, comparison, generatedAt, and groups.")
    if guide.get("comparison") != paths["comparison"]:
        raise ArtifactError(
            f"guide.json comparison {guide.get('comparison')!r} does not match the resolved comparison {paths['comparison']!r}.",
            f"Set \"comparison\" to \"{paths['comparison']}\" and save again.",
        )
    guide["generatedAt"] = utc_now()
    with tempfile.TemporaryDirectory(prefix="save-artifact-") as staging_dir:
        staged = Path(staging_dir) / "guide.json"
        staged.write_text(json.dumps(guide, indent=2) + "\n", encoding="utf-8")
        check_helper_report(run_helper(["validate", "guide", str(staged)], env), "guide.json failed schema validation.")
        coverage_args = [*repo_args(repo), "--comparison", paths["comparison"], "guide", "check-coverage", str(staged)]
        check_helper_report(run_helper(coverage_args, env), "guide.json does not partition the diff exactly.")
    return guide


_MONTH_NUMBERS = {
    "January": 1,
    "February": 2,
    "March": 3,
    "April": 4,
    "May": 5,
    "June": 6,
    "July": 7,
    "August": 8,
    "September": 9,
    "October": 10,
    "November": 11,
    "December": 12,
}
_PREPARED_DATE_RE = re.compile(r"^<small>Prepared ([A-Z][a-z]+) ([1-9][0-9]?), ([0-9]{4})</small>$")


def is_prepared_date_line(line: str) -> bool:
    """True when line is the prepared-date line, with a real calendar day."""
    match = _PREPARED_DATE_RE.fullmatch(line)
    if match is None:
        return False
    month, day, year = match.groups()
    try:
        datetime(int(year), _MONTH_NUMBERS[month], int(day))
    except (KeyError, ValueError):
        return False
    return True


_FENCE_RE = re.compile(r"^\s*(`{3,}|~{3,})")
_SECTION_END_RE = re.compile(r"^(?:#{1,6} |<div )")
_OPEN_QUESTIONS_RE = re.compile(r"^(?:#{2,6} +(?:[\d.]+ +)?Open questions *$|Questions for the reviewer:)", re.IGNORECASE)
_QUESTION_RE = re.compile(r"^\d+\. +(.+)$")
_QUESTION_PARTS = ("Recommendation", "Alternative")
_OPTION_RE = re.compile(r"^\s*[-*] +\*\*(Recommendation|Alternative):\*\* +\S")
_GLOSSARY_MARKER_RE = re.compile(r"<sup>[^<]*</sup>")
NO_OPEN_QUESTIONS_STATEMENT = "There are no open questions for the reviewer."
ACTION_LABELS = ("No action required.", "Required before merging:", "Required after merging:")
_NO_ACTION_RE = re.compile(r"^\s*[-*] +\*\*No action required\.\*\*")
_ACTION_RE = re.compile(r"^\s*[-*] +\*\*(?:No action required\.\*\*|Required (?:before|after) merging:\*\* +\S)")


def unfenced_lines(lines: Sequence[str]) -> Iterator[str]:
    """Yield the lines outside fenced code blocks."""
    fence = ""
    for line in lines:
        match = _FENCE_RE.match(line)
        if fence:
            if match and match.group(1).startswith(fence) and line.strip() == match.group(1):
                fence = ""
        elif match:
            fence = match.group(1)
        else:
            yield line


def open_questions_section(lines: Sequence[str]) -> tuple[list[list[str]], list[str]] | None:
    """Return the section's questions and its lines, or None when no section
    is present. Each question is its numbered line and the lines under it.
    """
    questions: list[list[str]] | None = None
    section_lines: list[str] = []
    in_section = False
    for line in unfenced_lines(lines):
        if _OPEN_QUESTIONS_RE.match(line):
            in_section, questions = True, questions or []
        elif _SECTION_END_RE.match(line):
            in_section = False
        elif in_section and questions is not None:
            section_lines.append(line)
            if _QUESTION_RE.match(line):
                questions.append([line])
            elif questions:
                questions[-1].append(line)
    return None if questions is None else (questions, section_lines)


def is_no_open_questions_statement(line: str) -> bool:
    """True when line is the statement that there are no open questions."""
    return _GLOSSARY_MARKER_RE.sub("", line).strip() == NO_OPEN_QUESTIONS_STATEMENT


def question_options(question: Sequence[str]) -> list[tuple[str, list[str]]]:
    """Return each option under a question: its part name and the lines under it."""
    options: list[tuple[str, list[str]]] = []
    for line in question:
        match = _OPTION_RE.match(line)
        if match:
            options.append((match.group(1), []))
        elif options:
            options[-1][1].append(_GLOSSARY_MARKER_RE.sub("", line))
    return options


def check_question(question: Sequence[str]) -> None:
    """Require a recommendation, an alternative, and what choosing each takes."""
    options = question_options(question)
    for part in _QUESTION_PARTS:
        if part not in [name for name, _ in options]:
            raise ArtifactError(
                f"walkthrough.md has an open question with no {part.lower()}: {question[0]}",
                f"Add a '- **{part}:** ...' line under it, or remove the question, and save again.",
            )
    for part, option_lines in options:
        if not any(_ACTION_RE.match(line) for line in option_lines):
            labels = ", ".join(f"'**{label}**'" for label in ACTION_LABELS)
            raise ArtifactError(
                f"walkthrough.md does not say what action the {part.lower()} takes in this open question: {question[0]}",
                f"Put a nested bullet under every option that starts with one of {labels}, name the action after a 'Required' label, and save again.",
            )
    if sum(any(_NO_ACTION_RE.match(line) for line in option_lines) for _, option_lines in options) > 1:
        raise ArtifactError(
            f"walkthrough.md has an open question with more than one option that takes no action: {question[0]}",
            "Only the option that merging as it is already chooses takes no action. Name the action of the others, or remove the question, and save again.",
        )


def check_open_questions(lines: Sequence[str]) -> None:
    """Require the open questions section, holding either complete numbered
    questions or the statement that there are none, and never both.
    """
    section = open_questions_section(lines)
    if section is None:
        raise ArtifactError(
            "walkthrough.md has no open questions section.",
            f"Add the section (in the short form, its 'Questions for the reviewer:' lead-in) holding a numbered question or the line '{NO_OPEN_QUESTIONS_STATEMENT}', and save again.",
        )
    questions, section_lines = section
    has_statement = any(is_no_open_questions_statement(line) for line in section_lines)
    if questions and has_statement:
        raise ArtifactError(
            "walkthrough.md has an open questions section with both numbered questions and the statement that there are none.",
            "Keep either the numbered questions or that line, remove the other, and save again.",
        )
    if not questions:
        if has_statement:
            return
        raise ArtifactError(
            "walkthrough.md has an open questions section with no numbered question in it.",
            f"Add a numbered question, or the line '{NO_OPEN_QUESTIONS_STATEMENT}', and save again.",
        )
    for question in questions:
        check_question(question)


def check_walkthrough(lines: list[str]) -> None:
    """Require an H1, the prepared-date line as the next non-blank line, and
    an open questions section holding complete questions or the statement
    that there are none.
    """
    content = [line for line in lines if line.strip()]
    if not content or not content[0].startswith("# "):
        raise ArtifactError("walkthrough.md must open with its '# ' title line.", "Start the walkthrough with its H1 title and save again.")
    if len(content) < 2 or not is_prepared_date_line(content[1]):
        raise ArtifactError(
            "walkthrough.md must place its prepared-date line directly under the title.",
            "Run scripts/prepared-date.py and paste its line as the first line under the H1, then save again.",
        )
    check_open_questions(lines)


def check_markdown(artifact: str, text: str) -> None:
    """Raise ArtifactError when a markdown artifact breaks its structural rule."""
    lines = text.rstrip("\n").split("\n") if text.strip() else []
    if artifact == "summary.md":
        if not 1 <= len(lines) <= 3 or not all(line.startswith("- ") and line[2:].strip() for line in lines):
            raise ArtifactError(
                "summary.md must be one to three lines, each starting with '- ', and nothing else.",
                "Rewrite it as one to three one-sentence bullets and save again.",
            )
    elif artifact == "test-plan.md":
        if not NUMBERED_STEP_RE.search(text):
            raise ArtifactError(
                "test-plan.md has no numbered step (a line starting like '1. ').",
                "Write the plan as a numbered list of concrete manual steps and save again.",
            )
    elif artifact == "walkthrough.md":
        check_walkthrough(lines)


def load_render_guide() -> ModuleType:
    """Load the sibling render-guide.py by file name."""
    spec = importlib.util.spec_from_file_location("render_guide", RENDER_GUIDE_PATH)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def read_source(source: str, stdin: TextIO) -> str:
    """Read the source text from stdin or the caller's input file."""
    if source == "-":
        return stdin.read()
    try:
        return Path(source).read_text(encoding="utf-8")
    except OSError as exc:
        raise ArtifactError(f"Cannot read {source}: {exc.strerror}", "Pass an existing file, or - to read stdin.") from exc


def build_outputs(artifact: str, text: str, paths: Mapping[str, str], repo: str | None, env: Mapping[str, str]) -> list[tuple[Path, bytes]]:
    """Return every (target, bytes) pair to write, after all validation."""
    review_dir = Path(paths["reviewDir"])
    if artifact == "guide.json":
        guide = prepare_guide(text, paths, repo, env)
        guide_md = load_render_guide().render_guide_markdown(guide, paths["branch"])
        return [
            (review_dir / "guide.json", (json.dumps(guide, indent=2) + "\n").encode("utf-8")),
            (review_dir / "guide.md", guide_md.encode("utf-8")),
        ]
    check_markdown(artifact, text)
    return [(review_dir / artifact, (text.rstrip("\n") + "\n").encode("utf-8"))]


def save(args: argparse.Namespace, stdin: TextIO, env: Mapping[str, str]) -> list[Path]:
    """Resolve, validate, then write; return the written paths or the assets directory."""
    paths = resolve_review(args.repo, args.comparison, env)
    state_root = state_root_for(paths)
    if args.assets_dir:
        assets_dir = Path(paths["reviewDir"]) / "walkthrough-assets"
        ensure_private_dirs(assets_dir, state_root)
        return [assets_dir]
    outputs = build_outputs(args.artifact, read_source(args.source, stdin), paths, args.repo, env)
    if args.check:
        return []
    ensure_private_dirs(Path(paths["reviewDir"]), state_root)
    for target, _ in outputs:
        check_artifact_path(target, state_root)
    if args.artifact == "guide.json":
        write_guide_pair(outputs)
    else:
        target, payload = outputs[0]
        atomic_write(target, payload)
    return [target for target, _ in outputs]


def build_parser() -> _Parser:
    """Build the command line parser, the single source of the help text."""
    parser = _Parser(
        prog=PROGRAM_NAME,
        allow_abbrev=False,
        description="Save one review file into the review directory, validated and atomic.",
        epilog=EXAMPLES,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("--repo", metavar="<path>", help="repository to resolve (default: current directory)")
    parser.add_argument("--comparison", required=True, metavar="<c>", help="., working, staged, or a base ref")
    parser.add_argument("--assets-dir", action="store_true", help="create <reviewDir>/walkthrough-assets/ and print its path")
    parser.add_argument("--check", action="store_true", help="validate <source-path> as <artifact> and write nothing")
    parser.add_argument("artifact", nargs="?", metavar="<artifact>", help="the review file to save")
    parser.add_argument("source", nargs="?", metavar="<source-path | ->", help="file holding the content, or - for stdin")
    return parser


def usage_problem(args: argparse.Namespace) -> str | None:
    """Return a usage error message, or None when the arguments fit one form."""
    if args.assets_dir:
        return "--assets-dir takes no <artifact>, <source-path>, or --check." if args.artifact or args.source or args.check else None
    if args.artifact == "guide.md":
        return "guide.md is rendered from guide.json and cannot be saved directly; save guide.json instead."
    if args.artifact not in ARTIFACTS:
        return f"<artifact> must be one of {', '.join(ARTIFACTS)}."
    return "Missing <source-path | ->." if args.source is None else None


def main(
    argv: Sequence[str],
    *,
    stdin: TextIO | None = None,
    stdout: TextIO | None = None,
    stderr: TextIO | None = None,
    env: Mapping[str, str] | None = None,
) -> int:
    """Save one review file; return 0, 1, or 2."""
    out = sys.stdout if stdout is None else stdout
    err = sys.stderr if stderr is None else stderr
    parser = build_parser()
    if any(arg in ("-h", "--help") for arg in argv[1:]):
        out.write(parser.format_help())
        return 0
    try:
        args = parser.parse_args(list(argv[1:]))
        problem = usage_problem(args)
        if problem:
            raise UsageError(problem)
    except UsageError as exc:
        emit_error(err, str(exc), f"Run python3 {PROGRAM_NAME} --help for usage.")
        err.write(parser.format_usage())
        return 2
    err.write(f"⏳ {'Checking' if args.check else 'Saving'} {'walkthrough-assets/' if args.assets_dir else args.artifact} for comparison {args.comparison}...\n")
    try:
        written = save(args, sys.stdin if stdin is None else stdin, dict(os.environ if env is None else env))
    except ArtifactError as exc:
        if exc.details:
            err.write(exc.details + "\n")
        emit_error(err, str(exc), exc.remedy)
        return 1
    except OSError as exc:
        emit_error(err, f"Write failed: {exc}", "Check permissions on the review directory and retry.")
        return 1
    out.write(f"{written[0]}\n" if args.assets_dir else json.dumps({"written": [str(path) for path in written]}) + "\n")
    err.write(_paint(err, "1;32", f"✅ {args.artifact} passes. Nothing was written." if args.check else f"✅ Saved {len(written)} path(s).") + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
