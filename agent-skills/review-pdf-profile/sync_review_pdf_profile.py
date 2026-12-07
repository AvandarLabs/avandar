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
              default branch. Refuses to start when the source .ava-review/
              has uncommitted, untracked, or ignored files (other than
              .DS_Store) in its Git checkout, or when Git cannot read that
              checkout. Git never prompts for credentials.
  -h, --help  Show this help on stdout and exit 0.

With no option, report what --push would change and write nothing.

Examples:
  pnpm review-profile:sync
  pnpm review-profile:sync --check
  pnpm review-profile:sync --push

Output: one line per repository on stdout, "<name><TAB><status>", where status
is "in sync", "differs", "pushed", or "failed: <step>: <reason>". Progress,
the summary, and errors go to stderr. An interrupted run still prints the
repositories it finished.

Exit codes: 0 done, 1 a difference found by --check, any repository failed,
or the run could not start (such as an invalid source profile), 2 usage
error, 130 interrupted.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
from collections import Counter
from collections.abc import Iterator, Mapping, Sequence
from contextlib import contextmanager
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
# Git's discovery error when no repository exists in a directory or its parents,
# as opposed to "not a git repository: <path>" for a GIT_DIR or .git file that points nowhere.
NOT_A_REPOSITORY_MESSAGE = "not a git repository (or any"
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


class StepError(Exception):
    """A failed step in one repository. Its text is that repository's status, and the run continues."""

    def __init__(self, step: str, reason: str) -> None:
        super().__init__(f"failed: {step}: {reason}")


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
    """Run a command without a terminal and capture its text output.

    The command gets a copy of env with GIT_TERMINAL_PROMPT=0, so a Git call that
    needs credentials fails at once instead of waiting for an answer.
    """
    command_env = {**env, "GIT_TERMINAL_PROMPT": "0"}
    return subprocess.run(list(args), cwd=cwd, env=command_env, stdin=subprocess.DEVNULL, capture_output=True, text=True, check=False)


def _last_line(text: str) -> str:
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    return lines[-1] if lines else "no output"


def _describe(exc: Exception) -> str:
    """Describe an exception in one line, printing a path as text rather than Python's repr."""
    if isinstance(exc, OSError) and exc.strerror:
        return exc.strerror if exc.filename is None else f"{exc.strerror}: {exc.filename}"
    return str(exc)


@contextmanager
def step_errors(step: str) -> Iterator[None]:
    """Turn an OSError or ValueError raised during one step into that step's StepError."""
    try:
        yield
    except (OSError, ValueError) as exc:
        raise StepError(step, _describe(exc)) from exc


def run_step(step: str, args: Sequence[str], env: Mapping[str, str], cwd: Path | None = None) -> None:
    """Run one command of a repository's sync, raising StepError when it cannot start or exits non-zero."""
    with step_errors(step):
        completed = run_command(args, env, cwd)
    if completed.returncode != 0:
        raise StepError(step, _last_line(completed.stderr or completed.stdout))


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
    remedy = f"Run gh repo list {ORGANIZATION} --json name to check the GitHub CLI, update gh if needed, and retry."
    try:
        repositories = json.loads(completed.stdout)
    except ValueError as exc:
        raise SyncError(f"gh repo list returned output that is not JSON: {exc}", remedy) from exc
    if not isinstance(repositories, list) or not all(isinstance(item, dict) for item in repositories):
        raise SyncError("gh repo list returned JSON that is not a list of repositories.", remedy)
    return select_targets(repositories)


def validate_source_profile(path: Path) -> None:
    """Stop the run unless the source profile is a JSON object with "version": 1."""
    remedy = f'Make {path} a JSON object with "version": 1, then rerun {SYNC_COMMAND}.'
    try:
        profile = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise SyncError(f"Invalid source profile {path}: {_describe(exc)}", remedy) from exc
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
    reason = "Git found no work tree" if probe.returncode == 0 else _last_line(probe.stderr or probe.stdout)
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
        raise SyncError(f"Could not run git to check {source_dir} for uncommitted changes: {_describe(exc)}", "Install Git or fix the reported problem, then retry.") from exc
    if status.returncode != 0:
        raise SyncError(f"git status failed in {source_dir}: {_last_line(status.stderr)}", "Run git status there, fix the reported problem, and retry.")
    blocking = list_blocking_changes(status.stdout)
    if blocking:
        more = f" and {len(blocking) - 1} more" if len(blocking) > 1 else ""
        raise SyncError(
            f"The source profile in {source_dir} has uncommitted or untracked changes: {blocking[0]}{more}.",
            f"Run git status --untracked-files=all --ignored -- {PROFILE_DIR_NAME} in the source checkout, commit or discard those changes, "
            f"delete ignored files other than .DS_Store, then rerun {SYNC_COMMAND} --push.",
        )


def load_source_files(source_dir: Path, mode: str, env: Mapping[str, str]) -> dict[bool, dict[Path, bytes]]:
    """Check the source profile once and return its files for public (True) and private (False) targets."""
    profile_path = source_dir / PROFILE_FILE_NAME
    if not profile_path.is_file():
        raise SyncError(f"No profile at {profile_path}.", "Run this from a full checkout of the source repository.")
    if mode == "push":
        ensure_source_committed(source_dir, env)
    validate_source_profile(profile_path)
    try:
        return {is_public: build_profile_files(source_dir, is_public) for is_public in (True, False)}
    except (OSError, ValueError) as exc:
        raise SyncError(f"Could not read the source profile in {source_dir}: {_describe(exc)}", f"Make every file under {source_dir} readable, then rerun {SYNC_COMMAND}.") from exc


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
    """Bring one repository in line with the source and return its status.

    Any failure, including a command that cannot start or a file that cannot be
    written, becomes that repository's "failed: <step>: <reason>" status.
    """
    try:
        return _sync_clone(target, files, mode, env, work_dir / target.name)
    except StepError as exc:
        return str(exc)


def _sync_clone(target: Target, files: Mapping[Path, bytes], mode: str, env: Mapping[str, str], clone_dir: Path) -> str:
    clone = ["git", "clone", "--quiet", "--depth", "1", "--branch", target.default_branch, target.clone_url, str(clone_dir)]
    run_step("clone", clone, env)
    with step_errors("write"):
        write_profile_files(clone_dir, files)
    # --force stages a profile file even when the target's .gitignore matches it,
    # so a target never ends up with part of the profile.
    run_step("add", ["git", "add", "--force", "--all", PROFILE_DIR_NAME], env, clone_dir)
    with step_errors("diff"):
        diff = run_command(["git", "diff", "--cached", "--quiet"], env, clone_dir)
    if diff.returncode == 0:
        return "in sync"
    if diff.returncode != 1:
        raise StepError("diff", _last_line(diff.stderr or diff.stdout))
    if mode != "push":
        return "differs"
    run_step("commit", ["git", "commit", "--quiet", "-m", COMMIT_MESSAGE], env, clone_dir)
    run_step("push", ["git", "push", "--quiet", "origin", f"HEAD:{target.default_branch}"], env, clone_dir)
    return "pushed"


def sync_all(mode: str, env: Mapping[str, str], source_dir: Path, stderr: TextIO, statuses: dict[str, str]) -> None:
    """Sync every target, recording each repository's status in statuses as soon as it is known."""
    variants = load_source_files(source_dir, mode, env)
    stderr.write(f"⏳ Listing the {ORGANIZATION} repositories with gh...\n")
    stderr.flush()
    with tempfile.TemporaryDirectory(prefix="review-pdf-profile-") as work_dir:
        for target in list_targets(env):
            stderr.write(f"⏳ {target.name}...\n")
            stderr.flush()
            statuses[target.name] = sync_target(target, variants[target.is_public], mode, env, Path(work_dir))


def build_summary_line(statuses: Mapping[str, str]) -> str:
    """Count the outcomes in one line, such as '2 repositories: 1 pushed, 1 in sync, 0 differing.'"""
    counts = Counter(statuses.values())
    noun = "repository" if len(statuses) == 1 else "repositories"
    return (
        f"{len(statuses)} {noun}: {counts['pushed']} pushed, "
        f"{counts['in sync']} in sync, {counts['differs']} differing."
    )


def write_statuses(statuses: Mapping[str, str], stdout: TextIO) -> None:
    """Print one "<name><TAB><status>" line per repository."""
    for name, status in statuses.items():
        stdout.write(f"{name}\t{status}\n")
    stdout.flush()


def report(statuses: Mapping[str, str], mode: str, stdout: TextIO, stderr: TextIO) -> int:
    """Print one line per repository, a summary on stderr, and return the exit code."""
    write_statuses(statuses, stdout)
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
    statuses: dict[str, str] = {}
    try:
        sync_all(MODES[args], os.environ if env is None else env, source_dir, err, statuses)
    except SyncError as exc:
        emit_error(err, str(exc), exc.remedy)
        return 1
    except KeyboardInterrupt:
        write_statuses(statuses, out)
        emit_error(err, "Interrupted before every repository was reported.", f"Run {SYNC_COMMAND} --check to see which repositories still differ.")
        return 130
    return report(statuses, MODES[args], out, err)


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
