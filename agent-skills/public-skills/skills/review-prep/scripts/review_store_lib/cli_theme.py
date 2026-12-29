"""Shared semantic terminal theme and structured diagnostic emitters."""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from typing import TextIO

PROGRAM_NAME = "review_store.py"


@dataclass(frozen=True)
class Theme:
    """Semantic ANSI styling honoring NO_COLOR, TERM=dumb, and stream TTY state."""

    is_color_enabled: bool

    def _wrap(self, code: str, text: str) -> str:
        if not self.is_color_enabled:
            return text
        return f"\x1b[{code}m{text}\x1b[0m"

    def heading(self, text: str) -> str:
        """Style text as a section heading."""
        return self._wrap("1;36", text)

    def accent(self, text: str) -> str:
        """Style text with bright white emphasis."""
        return self._wrap("1;37", text)

    def value(self, text: str) -> str:
        """Style text as an emphasized value."""
        return self._wrap("36", text)

    def muted(self, text: str) -> str:
        """Style text as dim secondary output."""
        return self._wrap("2", text)

    def success(self, text: str) -> str:
        """Style text as a green success message."""
        return self._wrap("1;32", text)

    def warning(self, text: str) -> str:
        """Style text as a yellow warning message."""
        return self._wrap("1;33", text)

    def error(self, text: str) -> str:
        """Style text as a red error message."""
        return self._wrap("1;31", text)

    def prompt(self, text: str) -> str:
        """Style text as an interactive prompt label."""
        return self._wrap("1;32", text)

    def selected(self, text: str) -> str:
        """Style text as the active interactive menu selection."""
        return self._wrap("1;32", text)


def create_theme(stream: TextIO, env: Mapping[str, str]) -> Theme:
    """Create a Theme for stream respecting NO_COLOR and TERM=dumb."""
    is_tty = bool(getattr(stream, "isatty", lambda: False)())
    has_no_color = bool(env.get("NO_COLOR", ""))
    is_dumb = env.get("TERM", "") == "dumb"
    return Theme(is_color_enabled=is_tty and not has_no_color and not is_dumb)


def emit_progress(stderr: TextIO, theme: Theme, message: str) -> None:
    """Emit a progress update to stderr and flush promptly."""
    stderr.write(f"{theme.muted(f'⏳ {message}')}\n")
    stderr.flush()


def emit_success(stderr: TextIO, theme: Theme, message: str) -> None:
    """Emit a green success diagnostic to stderr and flush."""
    stderr.write(f"{theme.success(f'✅ {message}')}\n")
    stderr.flush()


def emit_warning(stderr: TextIO, theme: Theme, message: str) -> None:
    """Emit a yellow warning diagnostic to stderr and flush."""
    stderr.write(f"{theme.warning(f'⚠️ {message}')}\n")
    stderr.flush()


def emit_error(
    stderr: TextIO,
    theme: Theme,
    message: str,
    recovery: str,
    *,
    usage_text: str | None = None,
) -> None:
    """Emit red error followed by indented yellow recovery hint to stderr."""
    stderr.write(f"{theme.error(f'❌ {PROGRAM_NAME}: {message}')}\n")
    stderr.write(f"{theme.warning(f'  ⚠️ {recovery}')}\n")
    if usage_text:
        stderr.write(f"\n{usage_text}\n")
    stderr.flush()
