"""Help-first argument parsing and command dispatch for review_store.py."""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from collections.abc import Mapping
from pathlib import Path
from typing import Any, NoReturn, TextIO

from review_store_lib import (
    addressing,
    cli_help,
    cli_theme,
    cli_wizard,
    operations,
    schema_validation,
    storage,
)

KNOWN_COMMANDS = frozenset({"resolve-dir", "validate", "threads", "viewed", "guide", "cleanup"})
GROUP_SUBCOMMANDS = {
    "threads": frozenset({"list", "create", "reply", "set-state"}),
    "viewed": frozenset({"list", "set", "refresh"}),
    "guide": frozenset({"check-coverage"}),
}


class _CliUsageError(ValueError):
    """Raised by _SilentArgumentParser so errors use our single-source stderr format."""


class _SilentArgumentParser(argparse.ArgumentParser):
    """ArgumentParser that raises _CliUsageError instead of printing raw usage."""

    def error(self, message: str) -> NoReturn:
        raise _CliUsageError(message)


def _detect_help_topic(raw_args: list[str]) -> tuple[str, ...] | None:
    if not any(arg in ("-h", "--help") for arg in raw_args):
        return None
    topic: list[str] = []
    index = 0
    while index < len(raw_args):
        token = raw_args[index]
        if token in ("--repo", "--dir", "--comparison"):
            index += 2
            continue
        if token.startswith("-"):
            index += 1
            continue
        if not topic and token in KNOWN_COMMANDS:
            topic.append(token)
        elif len(topic) == 1 and token in GROUP_SUBCOMMANDS.get(topic[0], frozenset()):
            topic.append(token)
            break
        index += 1
    return tuple(topic)


def _register_threads_subparser(subparsers: argparse._SubParsersAction[Any]) -> None:
    threads_parser = subparsers.add_parser("threads", add_help=False)
    threads_subparsers = threads_parser.add_subparsers(dest="action")
    list_parser = threads_subparsers.add_parser("list", add_help=False)
    list_parser.add_argument("--open-human", action="store_true")
    list_parser.add_argument("--file", dest="file_path", default=None)
    list_parser.add_argument("--category", choices=["comment", "finding", "explainer"], default=None)

    create_parser = threads_subparsers.add_parser("create", add_help=False)
    create_parser.add_argument("--input", dest="input_path", default=None)

    reply_parser = threads_subparsers.add_parser("reply", add_help=False)
    reply_parser.add_argument("thread_id")
    reply_parser.add_argument("--author", required=True)
    reply_parser.add_argument("--role", required=True, choices=["human", "agent"])
    body_group = reply_parser.add_mutually_exclusive_group(required=True)
    body_group.add_argument("--body", default=None)
    body_group.add_argument("--stdin", action="store_true")
    reply_parser.add_argument("--message-id", default=None)

    set_state_parser = threads_subparsers.add_parser("set-state", add_help=False)
    set_state_parser.add_argument("thread_id")
    set_state_parser.add_argument("state", choices=["open", "resolved"])


def _register_viewed_subparser(subparsers: argparse._SubParsersAction[Any]) -> None:
    viewed_parser = subparsers.add_parser("viewed", add_help=False)
    viewed_subparsers = viewed_parser.add_subparsers(dest="action")
    viewed_subparsers.add_parser("list", add_help=False)
    set_parser = viewed_subparsers.add_parser("set", add_help=False)
    set_parser.add_argument("path")
    set_parser.add_argument("state", choices=["VIEWED", "UNVIEWED", "DISMISSED"])
    set_parser.add_argument("--source", default="local", choices=["local", "github"])
    set_parser.add_argument("--content-hash", default=None)
    viewed_subparsers.add_parser("refresh", add_help=False)


def _build_parser() -> _SilentArgumentParser:
    parser = _SilentArgumentParser(prog=cli_theme.PROGRAM_NAME, add_help=False)
    parser.add_argument("--repo", default=None)
    parser.add_argument("--dir", dest="review_dir", default=None)
    parser.add_argument("--comparison", default=None)
    subparsers = parser.add_subparsers(dest="command")

    resolve_parser = subparsers.add_parser("resolve-dir", add_help=False)
    resolve_parser.add_argument("--raw", action="store_true")

    validate_parser = subparsers.add_parser("validate", add_help=False)
    validate_parser.add_argument("kind", choices=["threads", "viewed", "guide"])
    validate_parser.add_argument("path")

    _register_threads_subparser(subparsers)
    _register_viewed_subparser(subparsers)

    guide_parser = subparsers.add_parser("guide", add_help=False)
    guide_subparsers = guide_parser.add_subparsers(dest="action")
    coverage_parser = guide_subparsers.add_parser("check-coverage", add_help=False)
    coverage_parser.add_argument("guide_path")

    cleanup_parser = subparsers.add_parser("cleanup", add_help=False)
    cleanup_parser.add_argument("--apply", action="store_true")
    cleanup_parser.add_argument("--include-detached", action="store_true")
    return parser


def _resolve_target_dir(
    args: argparse.Namespace, env: Mapping[str, str]
) -> tuple[Path, Path | None]:
    repo_start = Path(args.repo) if args.repo else Path.cwd()
    if args.review_dir:
        repo_root = Path(args.repo).resolve() if args.repo else None
        return Path(args.review_dir), repo_root
    paths = addressing.resolve_review_paths_from_git(repo_start, args.comparison, env)
    return paths.review_dir, addressing.resolve_repo_root(repo_start)


def _write_json(stdout: TextIO, payload: Any) -> None:
    stdout.write(json.dumps(payload, indent=2) + "\n")
    stdout.flush()


def _execute_validate(
    args: argparse.Namespace, stdout: TextIO, stderr: TextIO, theme: cli_theme.Theme
) -> int:
    errors = schema_validation.validate_file(args.kind, Path(args.path))
    _write_json(stdout, {"ok": not errors, "kind": args.kind, "path": args.path, "errors": errors})
    if errors:
        cli_theme.emit_error(
            stderr,
            theme,
            f"Validation failed for {args.path} ({len(errors)} error(s)).",
            f"Fix the reported fields and re-run: python3 {cli_theme.PROGRAM_NAME} validate {args.kind} {args.path}",
        )
        return 1
    cli_theme.emit_success(stderr, theme, f"Valid {args.kind} document: {args.path}")
    return 0


def _execute_command(
    args: argparse.Namespace,
    stdin: TextIO,
    stdout: TextIO,
    stderr: TextIO,
    theme: cli_theme.Theme,
    env: Mapping[str, str],
) -> int:
    if args.command == "resolve-dir":
        repo_start = Path(args.repo) if args.repo else Path.cwd()
        paths = addressing.resolve_review_paths_from_git(repo_start, args.comparison, env)
        if args.raw:
            stdout.write(f"{paths.review_dir}\n")
            stdout.flush()
        else:
            _write_json(stdout, paths.to_dict())
        return 0
    if args.command == "validate":
        return _execute_validate(args, stdout, stderr, theme)
    if args.command == "threads":
        return _execute_threads(args, stdin, stdout, stderr, theme, env)
    if args.command == "viewed":
        return _execute_viewed(args, stdout, stderr, theme, env)
    if args.command == "guide":
        repo_root = addressing.resolve_repo_root(Path(args.repo) if args.repo else Path.cwd())
        report = operations.check_guide_coverage(repo_root, Path(args.guide_path), args.comparison)
        _write_json(stdout, report)
        return 0 if report["ok"] else 1
    if args.command == "cleanup":
        repo_start = Path(args.repo) if args.repo else Path.cwd()
        cli_theme.emit_progress(stderr, theme, "Scanning XDG review state for stale branches...")
        report = operations.cleanup_stale_branches(
            repo_start, env=env, apply=args.apply, include_detached=args.include_detached
        )
        _write_json(stdout, report)
        return 0
    return 2


def _execute_threads(
    args: argparse.Namespace,
    stdin: TextIO,
    stdout: TextIO,
    stderr: TextIO,
    theme: cli_theme.Theme,
    env: Mapping[str, str],
) -> int:
    review_dir, _ = _resolve_target_dir(args, env)
    if args.action == "list":
        listing = operations.list_threads(
            review_dir,
            open_human_only=args.open_human,
            file_path=args.file_path,
            category=args.category,
        )
        _write_json(stdout, listing)
        return 0
    if args.action == "create":
        raw_text = Path(args.input_path).read_text(encoding="utf-8") if args.input_path else stdin.read()
        created = operations.create_threads(review_dir, json.loads(raw_text))
        _write_json(stdout, {"threads": created})
        cli_theme.emit_success(stderr, theme, f"Created {len(created)} thread(s) in {review_dir / 'threads.json'}")
        return 0
    if args.action == "reply":
        body = stdin.read() if args.stdin else args.body
        updated = operations.reply_to_thread(
            review_dir, args.thread_id, author=args.author, author_role=args.role,
            body=body, message_id=args.message_id,
        )
        _write_json(stdout, {"thread": updated})
        cli_theme.emit_success(stderr, theme, f"Appended reply to {args.thread_id}")
        return 0
    if args.action == "set-state":
        updated = operations.set_thread_state(review_dir, args.thread_id, args.state)
        _write_json(stdout, {"thread": updated})
        cli_theme.emit_success(stderr, theme, f"Set {args.thread_id} to {args.state}")
        return 0
    return 2


def _execute_viewed(
    args: argparse.Namespace,
    stdout: TextIO,
    stderr: TextIO,
    theme: cli_theme.Theme,
    env: Mapping[str, str],
) -> int:
    review_dir, repo_root = _resolve_target_dir(args, env)
    if args.action == "list":
        _write_json(stdout, operations.list_viewed(review_dir))
        return 0
    if args.action == "set":
        entry = operations.set_viewed(
            review_dir,
            repo_root,
            args.path,
            args.state,
            source=args.source,
            content_hash=args.content_hash,
        )
        _write_json(stdout, {"path": args.path, "entry": entry})
        cli_theme.emit_success(stderr, theme, f"Marked {args.path} as {args.state}")
        return 0
    if args.action == "refresh":
        active_repo = repo_root or addressing.resolve_repo_root(Path.cwd())
        report = operations.refresh_viewed(review_dir, active_repo)
        _write_json(stdout, report)
        return 0
    return 2


def _resolve_bare_invocation(
    stdin: TextIO, stderr: TextIO, theme: cli_theme.Theme, env: dict[str, str]
) -> tuple[list[str] | None, int]:
    if stdin.isatty() and stderr.isatty():
        wizard_args = cli_wizard.run_root_wizard(env)
        if wizard_args is None:
            cli_theme.emit_warning(stderr, theme, "Cancelled.")
            return None, 130
        return wizard_args, 0
    cli_theme.emit_error(
        stderr,
        theme,
        "Missing command in non-interactive mode.",
        f"Pass a subcommand, e.g.: python3 {cli_theme.PROGRAM_NAME} resolve-dir",
        usage_text=cli_help.build_help_text((), theme),
    )
    return None, 2


def _parse_and_validate_args(
    raw_args: list[str], stderr: TextIO, theme: cli_theme.Theme
) -> argparse.Namespace | None:
    parser = _build_parser()
    try:
        parsed = parser.parse_args(raw_args)
    except _CliUsageError as exc:
        cli_theme.emit_error(
            stderr,
            theme,
            str(exc),
            f"Check usage and retry with `python3 {cli_theme.PROGRAM_NAME} --help`.",
            usage_text=cli_help.build_help_text((), theme),
        )
        return None
    if parsed.command in GROUP_SUBCOMMANDS and not getattr(parsed, "action", None):
        cli_theme.emit_error(
            stderr,
            theme,
            f"Missing subcommand for '{parsed.command}'.",
            f"Run `python3 {cli_theme.PROGRAM_NAME} {parsed.command} --help` for valid subcommands.",
            usage_text=cli_help.build_help_text((parsed.command,), theme),
        )
        return None
    return parsed


def _dispatch_with_error_handling(
    parsed: argparse.Namespace,
    stdin: TextIO,
    stdout: TextIO,
    stderr: TextIO,
    theme: cli_theme.Theme,
    env: Mapping[str, str],
) -> int:
    try:
        return _execute_command(parsed, stdin, stdout, stderr, theme, env)
    except subprocess.CalledProcessError as exc:
        detail = (exc.stderr or exc.stdout or str(exc)).strip()
        cli_theme.emit_error(
            stderr,
            theme,
            f"Git command failed: {detail}",
            "Run inside a Git repository or pass `--repo <path>` / `--dir <path>`.",
        )
        return 1
    except (
        ValueError,
        KeyError,
        json.JSONDecodeError,
        schema_validation.UnsupportedVersionError,
        storage.StorageError,
        OSError,
    ) as exc:
        cli_theme.emit_error(
            stderr,
            theme,
            str(exc),
            f"Inspect the input or state file and retry, or run `python3 {cli_theme.PROGRAM_NAME} --help`.",
        )
        return 1


def run_cli(
    argv: list[str],
    *,
    stdin: TextIO | None = None,
    stdout: TextIO | None = None,
    stderr: TextIO | None = None,
    env: Mapping[str, str] | None = None,
) -> int:
    """Main CLI entry point returning exit codes 0 (ok), 1 (runtime), or 2 (usage)."""
    active_stdin = sys.stdin if stdin is None else stdin
    active_stdout = sys.stdout if stdout is None else stdout
    active_stderr = sys.stderr if stderr is None else stderr
    active_env = dict(os.environ if env is None else env)
    stderr_theme = cli_theme.create_theme(active_stderr, active_env)

    raw_args = argv[1:]
    help_topic = _detect_help_topic(raw_args)
    if help_topic is not None:
        stdout_theme = cli_theme.create_theme(active_stdout, active_env)
        active_stdout.write(cli_help.build_help_text(help_topic, stdout_theme) + "\n")
        active_stdout.flush()
        return 0

    if not raw_args:
        raw_args_or_none, exit_code = _resolve_bare_invocation(
            active_stdin, active_stderr, stderr_theme, active_env
        )
        if raw_args_or_none is None:
            return exit_code
        raw_args = raw_args_or_none

    parsed = _parse_and_validate_args(raw_args, active_stderr, stderr_theme)
    if parsed is None:
        return 2
    return _dispatch_with_error_handling(
        parsed, active_stdin, active_stdout, active_stderr, stderr_theme, active_env
    )
