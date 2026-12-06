"""CLI conventions, help precedence, error formatting, wizard nav, and tool-agnosticism tests."""

from __future__ import annotations

import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parents[1]
PROTOCOL_DIR = Path(__file__).resolve().parents[2]
SCRIPT_PATH = TOOLS_DIR / "review_store.py"
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from review_store_lib import cli_theme, cli_wizard  # noqa: E402


class TestCliHelpAndOutput(unittest.TestCase):
    """Verify help precedence, plain mode, stderr error shape, and pure JSON stdout."""

    def _run_cli(
        self,
        args: list[str],
        *,
        cwd: Path | None = None,
        env_extra: dict[str, str] | None = None,
        stdin_text: str | None = None,
    ) -> subprocess.CompletedProcess[str]:
        env = dict(os.environ)
        env["NO_COLOR"] = "1"
        if env_extra:
            env.update(env_extra)
        return subprocess.run(
            [sys.executable, str(SCRIPT_PATH), *args],
            cwd=cwd,
            env=env,
            input=stdin_text,
            capture_output=True,
            text=True,
            check=False,
        )

    def test_root_and_subcommand_help_work_outside_git_repo_with_no_side_effects(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            for help_args in (
                ["--help"],
                ["-h"],
                ["resolve-dir", "--help"],
                ["validate", "--help"],
                ["threads", "--help"],
                ["threads", "list", "--help"],
                ["threads", "create", "--help"],
                ["threads", "reply", "--help"],
                ["threads", "set-state", "--help"],
                ["viewed", "--help"],
                ["viewed", "set", "--help"],
                ["guide", "--help"],
                ["guide", "check-coverage", "--help"],
                ["cleanup", "--help"],
            ):
                with self.subTest(args=help_args):
                    completed = self._run_cli(help_args, cwd=Path(temp_dir))
                    self.assertEqual(completed.returncode, 0, completed.stderr)
                    self.assertIn("Usage:", completed.stdout)
                    self.assertIn("Examples:", completed.stdout)
                    self.assertEqual(completed.stderr, "")

    def test_unattended_bare_invocation_fails_with_indented_recovery_hint(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            completed = self._run_cli([], cwd=Path(temp_dir))
            self.assertEqual(completed.returncode, 2)
            self.assertEqual(completed.stdout, "")
            self.assertIn("❌", completed.stderr)
            self.assertIn("\n  ⚠️", completed.stderr)
            self.assertIn("Usage:", completed.stderr)

    def test_threads_create_and_list_emit_pure_json_stdout_and_plain_stderr(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            review_dir = Path(temp_dir) / "review"
            payload = json.dumps(
                {
                    "anchor": {"kind": "file", "file": "src/app.ts"},
                    "category": "finding",
                    "severity": "low",
                    "author": "claude",
                    "authorRole": "agent",
                    "body": "Simplify condition.",
                }
            )
            created = self._run_cli(["--dir", str(review_dir), "threads", "create"], stdin_text=payload)
            self.assertEqual(created.returncode, 0, created.stderr)
            parsed = json.loads(created.stdout)
            self.assertEqual(len(parsed["threads"]), 1)
            self.assertNotIn("\x1b[", created.stderr)

            listed = self._run_cli(["--dir", str(review_dir), "threads", "list"])
            self.assertEqual(listed.returncode, 0, listed.stderr)
            self.assertEqual(len(json.loads(listed.stdout)["threads"]), 1)


class TestWizardNavigation(unittest.TestCase):
    """Verify j/k/arrows/g/G wrapping, bold-green cursor, and Esc cancellation."""

    def test_choice_menu_wraps_navigation_highlights_selection_and_returns_choice(self) -> None:
        keys = iter(["j", "j", "j", "g", "G", "k", "\r"])
        buffer = io.StringIO()
        theme = cli_theme.Theme(is_color_enabled=True)
        selected = cli_wizard.run_choice_menu(
            "Choose action",
            [("a", "First"), ("b", "Second"), ("c", "Third")],
            read_key=lambda: next(keys),
            writer=buffer,
            theme=theme,
        )
        self.assertEqual(selected, "b")
        self.assertIn("\x1b[1;32m", buffer.getvalue())

    def test_menu_cancellation_returns_none(self) -> None:
        keys = iter(["\x1b"])
        buffer = io.StringIO()
        theme = cli_theme.Theme(is_color_enabled=False)
        selected = cli_wizard.run_choice_menu(
            "Choose action",
            [("a", "First"), ("b", "Second")],
            read_key=lambda: next(keys),
            writer=buffer,
            theme=theme,
        )
        self.assertIsNone(selected)


class TestProtocolToolAgnosticism(unittest.TestCase):
    """Guard against any viewer-specific token or em dash leaking into review-protocol."""

    def test_no_forbidden_tokens_or_em_dashes_in_protocol_files(self) -> None:
        forbidden = (
            "dif" + "it",
            "jpr-" + "review",
            "ava-review." + "nvim",
            ".dif" + "it",
            "JPR_" + "SOCKET",
        )
        targets = [
            PROTOCOL_DIR / "SPEC.md",
            *sorted((PROTOCOL_DIR / "schemas").rglob("*.json")),
            *sorted((PROTOCOL_DIR / "fixtures").rglob("*.json")),
            SCRIPT_PATH,
            *sorted((TOOLS_DIR / "review_store_lib").rglob("*.py")),
        ]
        self.assertGreater(len(targets), 10)
        for target in targets:
            text = target.read_text(encoding="utf-8")
            self.assertNotIn("\u2014", text, f"em dash found in {target}")
            for token in forbidden:
                self.assertNotIn(token, text, f"forbidden token {token!r} found in {target}")


if __name__ == "__main__":
    unittest.main()
