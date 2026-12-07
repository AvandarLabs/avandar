#!/usr/bin/env python3
"""Sync the vendored review files into the three public review skills.

Copies the canonical review store helper (review_store.py and every *.py file
under review_store_lib/) from agent-skills/public-skills/review-protocol/tools/
into each skill's scripts/ folder, preserving file modes and deleting vendored
helper files that no longer exist upstream. Also copies review-prep's
contracts/prose.md, the shared prose rules, into the other two skills, and
review-prep's scripts/pdf_profile.py into the legacy diff-review skill while
that skill still exists.

Usage:
  python3 agent-skills/tests/review-skills/sync_review_skills.py [--check]

Options:
  --check     Report drift and change nothing. Exit 1 when any copy differs.
  -h, --help  Show this help on stdout and exit 0.

Examples:
  python3 agent-skills/tests/review-skills/sync_review_skills.py
  python3 agent-skills/tests/review-skills/sync_review_skills.py --check

Exit codes: 0 in sync or synced, 1 drift found by --check or a missing
canonical helper, 2 usage error.
"""

from __future__ import annotations

import os
import shutil
import stat
import sys
from collections.abc import Sequence
from pathlib import Path
from typing import TextIO

REPO_ROOT = Path(__file__).resolve().parents[3]
CANONICAL_TOOLS_DIR = REPO_ROOT / "agent-skills" / "public-skills" / "review-protocol" / "tools"
SKILLS_DIR = REPO_ROOT / "agent-skills" / "public-skills" / "skills"
SKILL_NAMES = ("review-prep", "review-critique", "review-respond")
PROSE_SOURCE_SKILL = "review-prep"
PROSE_RELATIVE_PATH = Path("contracts") / "prose.md"
PROFILE_MODULE_SOURCE_SKILL = "review-prep"
PROFILE_MODULE_COPY_SKILL = "diff-review"
PROFILE_MODULE_RELATIVE_PATH = Path("scripts") / "pdf_profile.py"
SYNC_COMMAND = "python3 agent-skills/tests/review-skills/sync_review_skills.py"
PROGRAM_NAME = "sync_review_skills.py"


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


def list_helper_files(tools_dir: Path) -> list[Path]:
    """Return the helper files to vendor, relative to tools_dir and sorted."""
    files = [Path("review_store.py")] if (tools_dir / "review_store.py").is_file() else []
    lib_dir = tools_dir / "review_store_lib"
    if lib_dir.is_dir():
        for path in lib_dir.rglob("*.py"):
            relative = path.relative_to(tools_dir)
            if "__pycache__" not in relative.parts:
                files.append(relative)
    return sorted(files)


def _is_executable(path: Path) -> bool:
    return bool(path.stat().st_mode & stat.S_IXUSR)


def compare_helper_trees(canonical_dir: Path, vendored_dir: Path) -> list[str]:
    """Describe every difference between the canonical and one vendored helper."""
    canonical = set(list_helper_files(canonical_dir))
    vendored = set(list_helper_files(vendored_dir))
    problems = [f"missing {vendored_dir / path}" for path in sorted(canonical - vendored)]
    problems += [f"extra {vendored_dir / path}" for path in sorted(vendored - canonical)]
    for relative in sorted(canonical & vendored):
        source, copy = canonical_dir / relative, vendored_dir / relative
        if source.read_bytes() != copy.read_bytes():
            problems.append(f"changed {copy}")
        elif _is_executable(source) != _is_executable(copy):
            problems.append(f"mode {copy}")
    return problems


def compare_prose_copies(skills_dir: Path) -> list[str]:
    """Describe every shared prose copy that differs from review-prep's source."""
    source = skills_dir / PROSE_SOURCE_SKILL / PROSE_RELATIVE_PATH
    if not source.is_file():
        copies = [skills_dir / name / PROSE_RELATIVE_PATH for name in SKILL_NAMES if name != PROSE_SOURCE_SKILL]
        return [f"missing {source}"] if any(copy.exists() or copy.is_symlink() for copy in copies) else []
    expected = source.read_bytes()
    problems = []
    for name in SKILL_NAMES:
        copy = skills_dir / name / PROSE_RELATIVE_PATH
        if name == PROSE_SOURCE_SKILL:
            continue
        if not copy.is_file():
            problems.append(f"missing {copy}")
        elif copy.read_bytes() != expected:
            problems.append(f"changed {copy}")
    return problems


def compare_profile_module_copy(skills_dir: Path) -> list[str]:
    """Describe how the legacy skill's pdf_profile.py differs from review-prep's."""
    source = skills_dir / PROFILE_MODULE_SOURCE_SKILL / PROFILE_MODULE_RELATIVE_PATH
    copy_skill = skills_dir / PROFILE_MODULE_COPY_SKILL
    copy = copy_skill / PROFILE_MODULE_RELATIVE_PATH
    if not source.is_file():
        return [f"extra {copy}"] if copy.exists() or copy.is_symlink() else []
    if not copy_skill.is_dir():
        return []
    if copy.is_symlink() or not copy.is_file():
        return [f"missing {copy}"]
    return [] if copy.read_bytes() == source.read_bytes() else [f"changed {copy}"]


def sync_profile_module(skills_dir: Path) -> list[str]:
    """Copy review-prep's pdf_profile.py into the legacy skill, or delete an orphan copy."""
    if not compare_profile_module_copy(skills_dir):
        return []
    source = skills_dir / PROFILE_MODULE_SOURCE_SKILL / PROFILE_MODULE_RELATIVE_PATH
    copy = skills_dir / PROFILE_MODULE_COPY_SKILL / PROFILE_MODULE_RELATIVE_PATH
    if copy.is_symlink() or not source.is_file():
        copy.unlink()
    if not source.is_file():
        return [f"deleted {copy}"]
    copy.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, copy)
    shutil.copymode(source, copy)
    return [f"copied {copy}"]


def find_drift(canonical_dir: Path, skills_dir: Path) -> list[str]:
    """Return every helper and prose difference across the three skills."""
    problems = []
    for name in SKILL_NAMES:
        problems += compare_helper_trees(canonical_dir, skills_dir / name / "scripts")
    return problems + compare_prose_copies(skills_dir) + compare_profile_module_copy(skills_dir)


def sync_helper(canonical_dir: Path, vendored_dir: Path) -> list[str]:
    """Copy the canonical helper into vendored_dir and delete stale copies."""
    actions = []
    canonical = list_helper_files(canonical_dir)
    for relative in canonical:
        source, target = canonical_dir / relative, vendored_dir / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        if not target.is_file() or target.read_bytes() != source.read_bytes():
            shutil.copyfile(source, target)
            actions.append(f"copied {target}")
        shutil.copymode(source, target)
    for relative in sorted(set(list_helper_files(vendored_dir)) - set(canonical)):
        (vendored_dir / relative).unlink()
        actions.append(f"deleted {vendored_dir / relative}")
    return actions


def sync_prose(skills_dir: Path) -> list[str]:
    """Copy review-prep's contracts/prose.md into the other two skills."""
    source = skills_dir / PROSE_SOURCE_SKILL / PROSE_RELATIVE_PATH
    if not source.is_file():
        return []
    actions = []
    for name in SKILL_NAMES:
        target = skills_dir / name / PROSE_RELATIVE_PATH
        if name == PROSE_SOURCE_SKILL or (target.is_file() and target.read_bytes() == source.read_bytes()):
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
        actions.append(f"copied {target}")
    return actions


def find_destination_symlinks(skills_dir: Path) -> list[str]:
    """Reject links in destination paths before reading or writing copies."""
    problems = []
    for name in SKILL_NAMES:
        skill = skills_dir / name
        for path in (skills_dir, skill, skill / "scripts", skill / "contracts"):
            if path.is_symlink():
                problems.append(f"symlink {path}")
        if problems:
            continue
        scripts = skill / "scripts"
        for path in (scripts / "review_store.py", skill / PROSE_RELATIVE_PATH):
            if path.is_symlink():
                problems.append(f"symlink {path}")
        library = scripts / "review_store_lib"
        if library.is_symlink():
            problems.append(f"symlink {library}")
        elif library.is_dir():
            for root, directories, files in os.walk(library, followlinks=False):
                for entry in directories + files:
                    path = Path(root) / entry
                    if path.is_symlink():
                        problems.append(f"symlink {path}")
    return problems


def _run_check(canonical_dir: Path, skills_dir: Path, stderr: TextIO) -> int:
    problems = find_drift(canonical_dir, skills_dir)
    if not problems:
        stderr.write(_paint(stderr, "1;32", "✅ Vendored helper and shared prose copies are in sync.") + "\n")
        return 0
    emit_error(stderr, "Drift detected: " + "; ".join(problems), f"Run {SYNC_COMMAND} to resync the copies.")
    return 1


def main(
    argv: Sequence[str],
    *,
    stdout: TextIO | None = None,
    stderr: TextIO | None = None,
    canonical_dir: Path = CANONICAL_TOOLS_DIR,
    skills_dir: Path = SKILLS_DIR,
) -> int:
    """Sync or check the vendored copies; return 0, 1, or 2."""
    out = sys.stdout if stdout is None else stdout
    err = sys.stderr if stderr is None else stderr
    args = list(argv[1:])
    if any(arg in ("-h", "--help") for arg in args):
        out.write(__doc__ or "")
        return 0
    if args not in ([], ["--check"]):
        emit_error(err, f"Unsupported arguments: {' '.join(args)}", f"Run {SYNC_COMMAND} --help for usage.")
        err.write(__doc__ or "")
        return 2
    if not (canonical_dir / "review_store.py").is_file() or not (canonical_dir / "review_store_lib").is_dir():
        emit_error(err, f"Canonical helper not found in {canonical_dir}.", "Run this from a full checkout of the repository.")
        return 1
    symlinks = find_destination_symlinks(skills_dir)
    if symlinks:
        emit_error(err, "Unsafe destination: " + "; ".join(symlinks), "Remove destination symlinks and retry.")
        return 1
    prose_problems = compare_prose_copies(skills_dir)
    if prose_problems and not (skills_dir / PROSE_SOURCE_SKILL / PROSE_RELATIVE_PATH).is_file():
        emit_error(err, "; ".join(prose_problems), "Restore the shared prose source and retry.")
        return 1
    if args == ["--check"]:
        return _run_check(canonical_dir, skills_dir, err)
    err.write("⏳ Syncing the vendored helper and shared prose copies...\n")
    actions = [action for name in SKILL_NAMES for action in sync_helper(canonical_dir, skills_dir / name / "scripts")]
    actions += sync_prose(skills_dir)
    actions += sync_profile_module(skills_dir)
    for action in actions:
        err.write(f"  {action}\n")
    err.write(_paint(err, "1;32", f"✅ Synced with {len(actions)} change(s).") + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
