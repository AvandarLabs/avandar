"""Controlling-terminal interactive choice menus and prompts for bare CLI calls."""

from __future__ import annotations

import os
import sys
import termios
import tty
from collections.abc import Callable, Sequence
from typing import TextIO

from review_store_lib.cli_theme import Theme


def open_controlling_tty() -> tuple[TextIO, TextIO, Callable[[], None]] | None:
    """Open /dev/tty when available for interactive prompts without touching stdout/stdin data."""
    if sys.stdin.isatty() and sys.stderr.isatty():
        return sys.stdin, sys.stderr, lambda: None
    try:
        tty_in = open("/dev/tty", encoding="utf-8")
        tty_out = open("/dev/tty", "w", encoding="utf-8")
        return tty_in, tty_out, lambda: (tty_in.close(), tty_out.close())
    except OSError:
        return None


def read_terminal_key(reader: TextIO) -> str:
    """Read a single keypress or arrow escape sequence from a TTY in raw mode."""
    file_descriptor = reader.fileno()
    old_settings = termios.tcgetattr(file_descriptor)
    try:
        tty.setraw(file_descriptor)
        first = os.read(file_descriptor, 1).decode("utf-8", errors="ignore")
        if first != "\x1b":
            return first
        second = os.read(file_descriptor, 1).decode("utf-8", errors="ignore")
        if second == "[":
            third = os.read(file_descriptor, 1).decode("utf-8", errors="ignore")
            return f"\x1b[{third}"
        return first
    finally:
        termios.tcsetattr(file_descriptor, termios.TCSADRAIN, old_settings)


def run_choice_menu(
    title: str,
    options: Sequence[tuple[str, str]],
    *,
    read_key: Callable[[], str],
    writer: TextIO,
    theme: Theme,
) -> str | None:
    """Render an interactive menu supporting arrows, j/k wrap, g/G, Enter, and Esc/Ctrl-C."""
    if not options:
        return None
    index = 0
    num_options = len(options)
    while True:
        writer.write(f"\n{theme.heading(title)} {theme.muted('(j/k or arrows, g/G, Enter, Esc)')}\n")
        for row_idx, (option_id, label) in enumerate(options):
            if row_idx == index:
                writer.write(f"  {theme.selected(f'> {label} [{option_id}]')}\n")
            else:
                writer.write(f"    {label} {theme.muted(f'[{option_id}]')}\n")
        writer.flush()
        key = read_key()
        if key in ("\r", "\n"):
            return options[index][0]
        if key in ("\x1b", "\x03", "q"):
            return None
        if key in ("j", "\x1b[B"):
            index = (index + 1) % num_options
        elif key in ("k", "\x1b[A"):
            index = (index - 1) % num_options
        elif key == "g":
            index = 0
        elif key == "G":
            index = num_options - 1
        elif key.isdigit() and 1 <= int(key) <= num_options:
            index = int(key) - 1


def prompt_line(
    label: str,
    *,
    default: str | None,
    reader: TextIO,
    writer: TextIO,
    theme: Theme,
) -> str | None:
    """Prompt for a text value with visible default; return None on EOF or Ctrl-C."""
    suffix = f" [{default}]" if default is not None else ""
    writer.write(f"{theme.prompt(label)}{theme.muted(suffix)}: ")
    writer.flush()
    try:
        raw = reader.readline()
    except KeyboardInterrupt:
        writer.write("\n")
        writer.flush()
        return None
    if raw == "":
        return None
    trimmed = raw.strip()
    return trimmed if trimmed else (default if default is not None else "")


def _collect_wizard_action_args(
    action: str,
    prefix: list[str],
    read_key: Callable[[], str],
    writer: TextIO,
    theme: Theme,
) -> list[str] | None:
    if action == "resolve-dir":
        choice = run_choice_menu(
            "Output format",
            [("json", "JSON metadata"), ("raw", "Raw directory path")],
            read_key=read_key,
            writer=writer,
            theme=theme,
        )
        return None if choice is None else [*prefix, "resolve-dir", *(["--raw"] if choice == "raw" else [])]
    if action == "threads-list":
        choice = run_choice_menu(
            "Thread filter",
            [("all", "All local threads"), ("open-human", "Only open human-authored threads")],
            read_key=read_key,
            writer=writer,
            theme=theme,
        )
        return None if choice is None else [*prefix, "threads", "list", *(["--open-human"] if choice == "open-human" else [])]
    if action == "viewed-list":
        return [*prefix, "viewed", "list"]
    if action == "viewed-refresh":
        return [*prefix, "viewed", "refresh"]
    choice = run_choice_menu(
        "Cleanup mode",
        [("dry", "Dry run (list stale branch dirs only)"), ("apply", "Apply (delete stale branch dirs)")],
        read_key=read_key,
        writer=writer,
        theme=theme,
    )
    return None if choice is None else ["cleanup", *(["--apply"] if choice == "apply" else [])]


def run_root_wizard(env: dict[str, str]) -> list[str] | None:
    """Interactive menu when review_store.py is invoked bare in a TTY."""
    terminal = open_controlling_tty()
    if terminal is None:
        return None
    reader, writer, close_tty = terminal
    theme = Theme(is_color_enabled=not env.get("NO_COLOR") and env.get("TERM") != "dumb")
    read_key = lambda: read_terminal_key(reader)
    try:
        action = run_choice_menu(
            "Select review_store action",
            [
                ("resolve-dir", "Resolve canonical XDG review directory"),
                ("threads-list", "List local review threads"),
                ("viewed-list", "List viewed file states"),
                ("viewed-refresh", "Refresh viewed files against disk"),
                ("cleanup", "Check or clean stale branch directories"),
            ],
            read_key=read_key,
            writer=writer,
            theme=theme,
        )
        if action is None:
            return None
        comparison = prompt_line(
            "Comparison scope (blank for repo default)",
            default="",
            reader=reader,
            writer=writer,
            theme=theme,
        )
        if comparison is None:
            return None
        prefix = ["--comparison", comparison] if comparison else []
        return _collect_wizard_action_args(action, prefix, read_key, writer, theme)
    finally:
        close_tty()
