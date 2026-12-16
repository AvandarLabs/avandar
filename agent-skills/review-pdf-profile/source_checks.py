"""Checks on the source profile that run before a sync touches any target.

A sync confirms that the source profile is a JSON object with "version": 1. A
push also refuses to continue while the source checkout has uncommitted,
untracked, or ignored profile files. This module also defines the sync's error
type, its command runner, and the helpers that describe failures in one line,
because these checks use them and sync_review_pdf_profile.py imports them here.
"""

from __future__ import annotations

import json
import subprocess
from collections.abc import Mapping, Sequence
from pathlib import Path


PROFILE_DIR_NAME = ".ava-review"
IGNORED_FILE_NAMES = frozenset({".DS_Store"})
# Git's discovery error when no repository exists in a directory or its parents,
# as opposed to "not a git repository: <path>" for a GIT_DIR or .git file that points nowhere.
NOT_A_REPOSITORY_MESSAGE = "not a git repository (or any"
SYNC_COMMAND = "pnpm review-profile:sync"


class SyncError(Exception):
    """A failure that stops the whole run, with a remedy."""

    def __init__(self, message: str, remedy: str) -> None:
        super().__init__(message)
        self.remedy = remedy


def run_command(args: Sequence[str], env: Mapping[str, str], cwd: Path | None = None) -> subprocess.CompletedProcess[str]:
    """Run a command without a terminal and capture its text output.

    The command gets a copy of env with GIT_TERMINAL_PROMPT=0, so a Git call that
    needs credentials fails at once instead of waiting for an answer.
    """
    command_env = {**env, "GIT_TERMINAL_PROMPT": "0"}
    return subprocess.run(list(args), cwd=cwd, env=command_env, stdin=subprocess.DEVNULL, capture_output=True, text=True, check=False)


def last_output_line(text: str) -> str:
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    return lines[-1] if lines else "no output"


def describe_exception(exc: Exception) -> str:
    """Describe an exception in one line, printing a path as text rather than Python's repr."""
    if isinstance(exc, OSError) and exc.strerror:
        return exc.strerror if exc.filename is None else f"{exc.strerror}: {exc.filename}"
    return str(exc)


def validate_source_profile(path: Path) -> None:
    """Stop the run unless the source profile is a JSON object with "version": 1."""
    remedy = f'Make {path} a JSON object with "version": 1, then rerun {SYNC_COMMAND}.'
    try:
        profile = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise SyncError(f"Invalid source profile {path}: {describe_exception(exc)}", remedy) from exc
    if not isinstance(profile, dict):
        raise SyncError(f"Invalid source profile {path}: it is not a JSON object.", remedy)
    version = profile.get("version")
    if isinstance(version, bool) or version != 1:
        raise SyncError(f'Invalid source profile {path}: "version" must be 1.', remedy)


def is_source_in_work_tree(source_dir: Path, env: Mapping[str, str]) -> bool:
    """Return whether source_dir is inside a Git work tree.

    False only when Git's discovery reports that no repository exists. Any other
    failure, such as a corrupt repository or a GIT_DIR that points nowhere, raises
    SyncError, so a broken checkout never skips the push guard.
    """
    # LC_ALL=C keeps Git's message in English, so the check below can read it.
    probe = run_command(["git", "rev-parse", "--is-inside-work-tree"], {**env, "LC_ALL": "C"}, source_dir)
    if probe.returncode == 0 and probe.stdout.strip() == "true":
        return True
    if probe.returncode == 128 and NOT_A_REPOSITORY_MESSAGE in probe.stderr:
        return False
    reason = "Git found no work tree" if probe.returncode == 0 else last_output_line(probe.stderr or probe.stdout)
    raise SyncError(
        f"Could not tell whether {source_dir} is in a Git checkout: {reason}",
        "Run git rev-parse --is-inside-work-tree there, fix the reported problem, and retry.",
    )


def list_blocking_changes(status_output: str) -> list[str]:
    """Return the `git status --porcelain -z` entries that block a push.

    Every entry blocks except an ignored file the sync skips, such as .DS_Store.
    """
    entries = [entry for entry in status_output.split("\0") if entry]
    return [entry for entry in entries if not (entry.startswith("!! ") and Path(entry[3:]).name in IGNORED_FILE_NAMES)]


def ensure_source_committed(source_dir: Path, env: Mapping[str, str]) -> None:
    """Stop a push when the source profile directory has uncommitted, untracked, or ignored files.

    The check is skipped only when Git reports that the source directory is not in a repository.
    """
    status_args = ["git", "status", "--porcelain", "-z", "--untracked-files=all", "--ignored=matching", "--", str(source_dir)]
    try:
        if not is_source_in_work_tree(source_dir, env):
            return
        status = run_command(status_args, env, source_dir)
    except OSError as exc:
        raise SyncError(f"Could not run git to check {source_dir} for uncommitted changes: {describe_exception(exc)}", "Install Git or fix the reported problem, then retry.") from exc
    if status.returncode != 0:
        raise SyncError(f"git status failed in {source_dir}: {last_output_line(status.stderr)}", "Run git status there, fix the reported problem, and retry.")
    blocking = list_blocking_changes(status.stdout)
    if blocking:
        more = f" and {len(blocking) - 1} more" if len(blocking) > 1 else ""
        raise SyncError(
            f"The source profile in {source_dir} has uncommitted or untracked changes: {blocking[0]}{more}.",
            f"Run git status --untracked-files=all --ignored -- {PROFILE_DIR_NAME} in the source checkout, commit or discard those changes, "
            f"delete ignored files other than .DS_Store, then rerun {SYNC_COMMAND} --push.",
        )
