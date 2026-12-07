#!/usr/bin/env python3
"""Fan this repository's walkthrough PDF profile out to the organization's repositories.

This repository's .ava-review/ directory is the single source. Every other
active repository in the organization receives a copy, except the excluded
ones. A public repository gets the profile as is. A private or internal
repository gets it without the rights notice (the "callout" key). Each target
is cloned fresh into a temporary directory, so no local working clone is
touched.

Usage:
  python3 agent-skills/review-pdf-profile/sync_review_pdf_profile.py [--check | --push]

Options:
  --check     Report each repository and change nothing. Exit 1 when any differs.
  --push      Commit the profile in each differing repository and push its
              default branch.
  -h, --help  Show this help on stdout and exit 0.

With no option, report what --push would change and write nothing.

Examples:
  pnpm review-profile:sync
  pnpm review-profile:sync --check
  pnpm review-profile:sync --push

Output: one line per repository on stdout, "<name><TAB><status>", where status
is "in sync", "differs", "pushed", or "failed: <step>: <reason>". Progress,
the summary, and errors go to stderr.

Exit codes: 0 done, 1 a difference found by --check or any repository failed,
2 usage error, 130 interrupted.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
from collections import Counter
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import TextIO

REPO_ROOT = Path(__file__).resolve().parents[2]
ORGANIZATION = "AvandarLabs"
SOURCE_REPOSITORY = "avandar"
EXCLUDED_REPOSITORIES = frozenset({"homebrew-tap", "homebrew-diff-duet"})
PROFILE_DIR_NAME = ".ava-review"
PROFILE_FILE_NAME = "pdf-profile.json"
IGNORED_FILE_NAMES = frozenset({".DS_Store"})
COMMIT_MESSAGE = "chore: sync the walkthrough PDF profile [skip ci]"
SYNC_COMMAND = "pnpm review-profile:sync"
PROGRAM_NAME = "sync_review_pdf_profile.py"
MODES: dict[tuple[str, ...], str] = {(): "preview", ("--check",): "check", ("--push",): "push"}
# SGR codes for the output theme. _paint applies them only to a color-capable stream.
ERROR_STYLE = "1;31"
WARNING_STYLE = "1;33"
SUCCESS_STYLE = "1;32"


@dataclass(frozen=True)
class Target:
    """One repository that receives the profile."""

    name: str
    clone_url: str
    default_branch: str
    is_public: bool


class SyncError(Exception):
    """A failure that stops the whole run, with a remedy."""

    def __init__(self, message: str, remedy: str) -> None:
        super().__init__(message)
        self.remedy = remedy


def _paint(stream: TextIO, code: str, text: str) -> str:
    """Color text for a terminal stream unless NO_COLOR or TERM=dumb is set."""
    is_tty = bool(getattr(stream, "isatty", lambda: False)())
    is_plain = bool(os.environ.get("NO_COLOR")) or os.environ.get("TERM") == "dumb"
    return f"\x1b[{code}m{text}\x1b[0m" if is_tty and not is_plain else text


def emit_error(stream: TextIO, message: str, remedy: str) -> None:
    """Write a red error line and a yellow indented recovery line."""
    stream.write(_paint(stream, ERROR_STYLE, f"❌ {PROGRAM_NAME}: {message}") + "\n")
    stream.write(_paint(stream, WARNING_STYLE, f"  ⚠️ {remedy}") + "\n")
    stream.flush()


def run_command(args: Sequence[str], env: Mapping[str, str], cwd: Path | None = None) -> subprocess.CompletedProcess[str]:
    """Run a command without a terminal and capture its text output."""
    return subprocess.run(list(args), cwd=cwd, env=dict(env), stdin=subprocess.DEVNULL, capture_output=True, text=True, check=False)


def _last_line(text: str) -> str:
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    return lines[-1] if lines else "no output"


def select_targets(repositories: Sequence[Mapping[str, object]]) -> list[Target]:
    """Keep every active, non-empty repository except the source and the exclusions."""
    targets = []
    for repository in repositories:
        name = str(repository.get("name", ""))
        branch_ref = repository.get("defaultBranchRef")
        branch = branch_ref.get("name") if isinstance(branch_ref, Mapping) else None
        is_skipped = name == SOURCE_REPOSITORY or name in EXCLUDED_REPOSITORIES or bool(repository.get("isArchived"))
        if is_skipped or not branch:
            continue
        is_public = str(repository.get("visibility", "")).upper() == "PUBLIC"
        targets.append(Target(name, str(repository.get("url", "")), str(branch), is_public))
    return sorted(targets, key=lambda target: target.name)


def list_targets(env: Mapping[str, str]) -> list[Target]:
    """Ask gh for the organization's repositories and select the targets."""
    fields = "name,url,visibility,isArchived,defaultBranchRef"
    try:
        completed = run_command(["gh", "repo", "list", ORGANIZATION, "--limit", "1000", "--json", fields], env)
    except OSError as exc:
        raise SyncError("Required command 'gh' was not found on PATH.", "Install the GitHub CLI, run gh auth login, and retry.") from exc
    if completed.returncode != 0:
        raise SyncError(f"gh repo list failed: {_last_line(completed.stderr)}", "Run gh auth status, fix the login, and retry.")
    return select_targets(json.loads(completed.stdout))


def build_profile_files(source_dir: Path, is_public: bool) -> dict[Path, bytes]:
    """Return the profile directory's files for one visibility, keyed by relative path."""
    files = {
        path.relative_to(source_dir): path.read_bytes()
        for path in sorted(source_dir.rglob("*"))
        if path.is_file() and path.name not in IGNORED_FILE_NAMES
    }
    if not is_public:
        profile = json.loads(files[Path(PROFILE_FILE_NAME)])
        profile.pop("callout", None)
        files[Path(PROFILE_FILE_NAME)] = (json.dumps(profile, indent=2, ensure_ascii=False) + "\n").encode("utf-8")
    return files


def write_profile_files(clone_dir: Path, files: Mapping[Path, bytes]) -> None:
    """Make the clone's profile directory hold exactly these files."""
    target_dir = clone_dir / PROFILE_DIR_NAME
    if target_dir.exists():
        shutil.rmtree(target_dir)
    for relative, data in files.items():
        path = target_dir / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)


def sync_target(target: Target, files: Mapping[Path, bytes], mode: str, env: Mapping[str, str], work_dir: Path) -> str:
    """Bring one repository in line with the source and return its status."""
    clone_dir = work_dir / target.name
    clone = ["git", "clone", "--quiet", "--depth", "1", "--branch", target.default_branch, target.clone_url, str(clone_dir)]
    cloned = run_command(clone, env)
    if cloned.returncode != 0:
        return f"failed: clone: {_last_line(cloned.stderr)}"
    write_profile_files(clone_dir, files)
    run_command(["git", "add", "--all", PROFILE_DIR_NAME], env, clone_dir)
    if run_command(["git", "diff", "--cached", "--quiet"], env, clone_dir).returncode == 0:
        return "in sync"
    if mode != "push":
        return "differs"
    steps = (["git", "commit", "--quiet", "-m", COMMIT_MESSAGE], ["git", "push", "--quiet", "origin", f"HEAD:{target.default_branch}"])
    for step in steps:
        completed = run_command(step, env, clone_dir)
        if completed.returncode != 0:
            return f"failed: {step[1]}: {_last_line(completed.stderr or completed.stdout)}"
    return "pushed"


def sync_all(mode: str, env: Mapping[str, str], source_dir: Path, stderr: TextIO) -> dict[str, str]:
    """Sync every target and return each repository's status by name."""
    if not (source_dir / PROFILE_FILE_NAME).is_file():
        raise SyncError(f"No profile at {source_dir / PROFILE_FILE_NAME}.", "Run this from a full checkout of the source repository.")
    statuses: dict[str, str] = {}
    stderr.write(f"⏳ Listing the {ORGANIZATION} repositories with gh...\n")
    stderr.flush()
    with tempfile.TemporaryDirectory(prefix="review-pdf-profile-") as work_dir:
        for target in list_targets(env):
            stderr.write(f"⏳ {target.name}...\n")
            stderr.flush()
            files = build_profile_files(source_dir, target.is_public)
            statuses[target.name] = sync_target(target, files, mode, env, Path(work_dir))
    return statuses


def build_summary_line(statuses: Mapping[str, str]) -> str:
    """Count the outcomes in one line, such as '2 repositories: 1 pushed, 1 in sync, 0 differing.'"""
    counts = Counter(statuses.values())
    return (
        f"{len(statuses)} repositories: {counts['pushed']} pushed, "
        f"{counts['in sync']} in sync, {counts['differs']} differing."
    )


def report(statuses: Mapping[str, str], mode: str, stdout: TextIO, stderr: TextIO) -> int:
    """Print one line per repository, a summary on stderr, and return the exit code."""
    for name, status in statuses.items():
        stdout.write(f"{name}\t{status}\n")
    stdout.flush()
    has_difference = any(status == "differs" for status in statuses.values())
    if any(status.startswith("failed") for status in statuses.values()):
        emit_error(stderr, "At least one repository failed.", f"Fix the reported cause and rerun {SYNC_COMMAND}. Repositories already in sync are left alone.")
        return 1
    if mode == "check" and has_difference:
        emit_error(stderr, "At least one repository differs from the source profile.", f"Run {SYNC_COMMAND} --push to update it.")
        return 1
    stderr.write(_paint(stderr, SUCCESS_STYLE, f"✅ {build_summary_line(statuses)}") + "\n")
    if mode == "preview" and has_difference:
        stderr.write(f"Nothing was written. Run {SYNC_COMMAND} --push to commit and push these changes.\n")
    return 0


def main(
    argv: Sequence[str],
    *,
    stdout: TextIO | None = None,
    stderr: TextIO | None = None,
    env: Mapping[str, str] | None = None,
    source_dir: Path = REPO_ROOT / PROFILE_DIR_NAME,
) -> int:
    """Preview, check, or push the profile fan-out; return 0, 1, 2, or 130."""
    out = sys.stdout if stdout is None else stdout
    err = sys.stderr if stderr is None else stderr
    args = tuple(argv[1:])
    if any(arg in ("-h", "--help") for arg in args):
        out.write(__doc__ or "")
        return 0
    if args not in MODES:
        err.write(__doc__ or "")
        emit_error(err, f"Unsupported arguments: {' '.join(args)}", "Pass --check, --push, or no option.")
        return 2
    try:
        statuses = sync_all(MODES[args], os.environ if env is None else env, source_dir, err)
    except SyncError as exc:
        emit_error(err, str(exc), exc.remedy)
        return 1
    except KeyboardInterrupt:
        emit_error(err, "Interrupted before every repository was reported.", f"Run {SYNC_COMMAND} --check to see which repositories still differ.")
        return 130
    return report(statuses, MODES[args], out, err)


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
