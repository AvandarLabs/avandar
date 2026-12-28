#!/usr/bin/env python3
"""List the units a diff changes, so explainer threads can cover the core ones.

A unit is one top-level declaration in one file: a function, class, constant,
type, or the like, named by its declaration line. A hunk inside a declaration
belongs to it, a new file is split at each top-level declaration it adds, and a
change that touches only imports is not a unit. Tests, generated files, and
lockfiles are left out unless --all is given, and the summary counts them.

Usage:
    list-changed-units.py [comparison] [--threads <threads.json> [--pending-threads <batch.json>]] [--all]
    list-changed-units.py -h | --help

comparison follows the review protocol's comparison semantics:
    .           git diff HEAD plus untracked files
    working     git diff plus untracked files
    staged      git diff --staged
    <base-ref>  git diff <base-ref>...HEAD (three-dot: merge-base)
It defaults to the first of develop, origin/develop, main, and origin/main
that exists, else main.

The summary line counts the units, files, and changed lines listed, which the
walkthrough report sets beside the walkthrough's own size. With --threads,
print only the units that no explainer thread's line or range anchor overlaps,
so the explainer round can see what it has not yet covered or exempted. A
missing threads file means no threads. Only threads with category explainer
count: a RIGHT anchor covers a unit's new lines and a LEFT anchor its old
lines, and file and diff anchors cover nothing. Add --pending-threads to
validate and count a proposed explainer batch without publishing it.

Examples:
    list-changed-units.py develop
    list-changed-units.py develop --threads "$REVIEW_DIR/threads.json"

Exit 0 on success, 2 on a usage error, a git error, or an unreadable threads
file. Errors go to stderr.
"""

import argparse
import json
import subprocess
import sys
import tempfile
from pathlib import Path

from diff_units import excluded_category, parse_diff
from review_store_lib import operations, storage


def _anchor_overlaps(anchor, start, end):
    """True when a line or range anchor's lines overlap start..end."""
    if start is None or anchor.get("start") is None:
        return False
    anchor_end = anchor.get("end") or anchor["start"]
    return anchor["start"] <= end and anchor_end >= start


def uncovered(units, threads):
    """Units that no explainer thread's line or range anchor overlaps."""
    anchors = [
        thread["anchor"]
        for thread in threads
        if thread.get("category") == "explainer"
        and thread.get("anchor", {}).get("kind") in ("line", "range")
    ]

    def covered(unit):
        for anchor in anchors:
            if anchor.get("file") != unit.path:
                continue
            if anchor.get("side") == "LEFT":
                if _anchor_overlaps(anchor, unit.old_start, unit.old_end):
                    return True
            elif _anchor_overlaps(anchor, unit.new_start, unit.new_end):
                return True
        return False

    return [unit for unit in units if not covered(unit)]


def read_threads(path):
    """Threads from a threads.json file; a missing file means no threads."""
    try:
        with open(path, encoding="utf-8") as handle:
            document = json.load(handle)
    except FileNotFoundError:
        return []

    if not isinstance(document, dict) or not isinstance(document.get("threads"), list):
        raise ValueError("expected an object with a threads array")
    if "version" in document and document["version"] != 1:
        raise ValueError("unsupported threads version")
    for thread in document["threads"]:
        if not isinstance(thread, dict) or not isinstance(thread.get("anchor"), dict):
            raise ValueError("expected a thread object with an anchor")
        anchor = thread["anchor"]
        if anchor.get("kind") in ("line", "range") and not all(
            type(anchor.get(field)) is int for field in ("start", "end")
        ):
            raise ValueError("expected integer line bounds")
    return document["threads"]


def read_pending_threads(path):
    """Validate a proposed batch through the store in an isolated directory."""
    with open(path, encoding="utf-8") as handle:
        batch = json.load(handle)
    if not isinstance(batch, list) or any(
        not isinstance(item, dict) or item.get("category") != "explainer"
        or item.get("authorRole") != "agent" or "messages" in item
        or "id" in item or "messageId" in item
        for item in batch
    ):
        raise ValueError("expected an array of new agent explainers")
    with tempfile.TemporaryDirectory() as scratch:
        return operations.create_threads(Path(scratch), batch)


def _git(args, ok_codes=(0,)):
    result = subprocess.run(["git", "-c", "core.quotePath=true", *args], capture_output=True, text=True, errors="surrogateescape")
    if result.returncode not in ok_codes:
        raise subprocess.CalledProcessError(
            result.returncode, args, result.stdout, result.stderr
        )
    return result.stdout


DEFAULT_BASES = (
    ("refs/heads/develop", "develop"),
    ("refs/remotes/origin/develop", "origin/develop"),
    ("refs/heads/main", "main"),
    ("refs/remotes/origin/main", "origin/main"),
)


def _default_base(cwd=None):
    """The review protocol's default comparison: develop, origin/develop, main, origin/main, else main."""
    for ref, name in DEFAULT_BASES:
        result = subprocess.run(["git", "rev-parse", "--verify", "--quiet", ref], capture_output=True, cwd=cwd)
        if result.returncode == 0:
            return name
    return "main"


DIFF_FLAGS = (
    "-U0", "--no-color", "--no-ext-diff", "--find-renames",
    "--src-prefix=a/", "--dst-prefix=b/",
)


def diff_text(comparison, diff_flags=DIFF_FLAGS):
    """The diff for `comparison`, untracked files included where it covers
    the worktree. `diff_flags` replace the unified-diff flags, so another
    script can read the same change as a stat."""
    flags = ["diff", *diff_flags]
    if comparison == "staged":
        return _git([*flags, "--staged"])
    if comparison not in (".", "working"):
        return _git([*flags, f"{comparison}...HEAD"])
    text = _git([*flags, "HEAD"] if comparison == "." else flags)
    for untracked in _git(["ls-files", "--others", "--exclude-standard", "-z"]).split("\0"):
        if untracked:
            text += _git([*flags, "--no-index", "--", "/dev/null", untracked], ok_codes=(0, 1))
    return text


def summary_line(units, comparison):
    """How many units, files, and changed lines the listed units cover."""
    added = sum(unit.added for unit in units)
    removed = sum(unit.removed for unit in units)
    files = len({unit.path for unit in units})
    return (
        f"{len(units)} units in {files} files, +{added} -{removed} lines "
        f"(comparison: {comparison})."
    )


def _range(start, end):
    return f"L{start}" if start == end else f"L{start}-{end}"


def format_unit(unit):
    """Return the row for a unit, with its preferred line range."""
    if unit.new_start is not None:
        where = _range(unit.new_start, unit.new_end)
    else:
        where = "old " + _range(unit.old_start, unit.old_end)
    name = unit.name if len(unit.name) <= 80 else unit.name[:77] + "..."
    return f"  {where:<14} +{unit.added:<4} -{unit.removed:<4} {name}"


def _exclude_units(units):
    skipped = {}
    kept = []
    for unit in units:
        category = excluded_category(unit.path)
        if category:
            skipped.setdefault(category, set()).add(unit.path)
        else:
            kept.append(unit)
    return kept, skipped


def _print_units(units, skipped, heading):
    print(heading)
    if skipped:
        counts = ", ".join(f"{len(paths)} {category}" for category, paths in sorted(skipped.items()))
        print(f"Left out, by file: {counts}. Pass --all to include them.")
    current_path = None
    for unit in units:
        if unit.path != current_path:
            current_path = unit.path
            print(f"\n{current_path}")
        print(format_unit(unit))


def _report_error(message, remedy):
    print(f"❌ list-changed-units.py: {message}", file=sys.stderr)
    print(f"  ⚠️ {remedy}", file=sys.stderr)


class _Parser(argparse.ArgumentParser):
    def error(self, message):
        self.print_usage(sys.stderr)
        _report_error(message, "Run python3 list-changed-units.py --help for usage.")
        raise ValueError(message)


def main(argv):
    """List reviewable units and return a shell exit code."""
    if any(arg in ("-h", "--help") for arg in argv[1:]):
        print(__doc__)
        return 0
    parser = _Parser(prog="list-changed-units.py", allow_abbrev=False)
    parser.add_argument("comparison", nargs="?")
    parser.add_argument("--threads")
    parser.add_argument("--pending-threads")
    parser.add_argument("--all", action="store_true")
    try:
        args = parser.parse_args(argv[1:])
        if args.pending_threads and not args.threads:
            parser.error("--pending-threads requires --threads")
    except ValueError:
        return 2
    comparison = args.comparison or _default_base()

    try:
        units = parse_diff(diff_text(comparison))
    except subprocess.CalledProcessError as error:
        _report_error(f"git diff failed for '{comparison}': {error.stderr.strip()}", "Check the comparison ref and repository, then retry.")
        return 2

    skipped = {}
    if not args.all:
        units, skipped = _exclude_units(units)
    heading = summary_line(units, comparison)
    if args.threads:
        try:
            threads = read_threads(args.threads)
            if args.pending_threads:
                threads.extend(read_pending_threads(args.pending_threads))
        except (OSError, ValueError, storage.StorageError) as error:
            _report_error(f"cannot read threads: {error}", "Check the threads file and any pending batch.")
            return 2
        total_units = len(units)
        units = uncovered(units, threads)
        heading = f"{len(units)} of {total_units} units have no explainer thread (comparison: {comparison})."
    _print_units(units, skipped, heading)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
