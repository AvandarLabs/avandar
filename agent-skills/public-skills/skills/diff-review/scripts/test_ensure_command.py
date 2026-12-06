#!/usr/bin/env python3
"""Tests for ensure-command.py. Run: python3 -m unittest test_ensure_command.py"""

from __future__ import annotations

import importlib.util
import io
import json
import sys
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path


def _load_ensure_command():
    script_path = Path(__file__).with_name("ensure-command.py")
    spec = importlib.util.spec_from_file_location("ensure_command", script_path)
    if spec is None or spec.loader is None:
        raise FileNotFoundError(f"Missing script: {script_path}")
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


ensure_command = _load_ensure_command()


class EnsureCommandTests(unittest.TestCase):
    """Verify runner discovery and package.json updates in ensure-command.py."""

    def test_prefers_apps_difit_wrapper_runner_when_present(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_dir:
            repo_root = Path(temporary_dir)
            (repo_root / "package.json").write_text(
                '{\n  "name": "demo",\n  "scripts": {\n    "dev": "vite"\n  }\n}\n',
                encoding="utf-8",
            )
            runner = repo_root / "apps" / "difit-wrapper" / "run.sh"
            runner.parent.mkdir(parents=True)
            runner.write_text("#!/bin/sh\nexit 0\n", encoding="utf-8")

            stdout = io.StringIO()
            with redirect_stdout(stdout):
                exit_code = ensure_command.main(["ensure-command.py", str(repo_root)])

            self.assertEqual(exit_code, 0)
            self.assertEqual(
                stdout.getvalue().strip(),
                "ADDED sh apps/difit-wrapper/run.sh",
            )
            package_manifest = json.loads(
                (repo_root / "package.json").read_text(encoding="utf-8")
            )
            self.assertEqual(
                package_manifest["scripts"]["diff-review"],
                "sh apps/difit-wrapper/run.sh",
            )

    def test_returns_exists_when_diff_review_script_already_present(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_dir:
            repo_root = Path(temporary_dir)
            (repo_root / "package.json").write_text(
                '{\n  "scripts": {\n    "diff-review": "sh apps/difit-wrapper/run.sh"\n  }\n}\n',
                encoding="utf-8",
            )

            stdout = io.StringIO()
            with redirect_stdout(stdout):
                exit_code = ensure_command.main(["ensure-command.py", str(repo_root)])

            self.assertEqual(exit_code, 0)
            self.assertEqual(stdout.getvalue().strip(), "EXISTS")

    def test_exits_with_error_when_no_runner_exists(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_dir:
            repo_root = Path(temporary_dir)
            (repo_root / "package.json").write_text(
                '{\n  "name": "demo",\n  "scripts": {}\n}\n',
                encoding="utf-8",
            )

            stdout = io.StringIO()
            stderr = io.StringIO()
            with redirect_stdout(stdout), redirect_stderr(stderr):
                exit_code = ensure_command.main(["ensure-command.py", str(repo_root)])

            self.assertEqual(exit_code, 2)
            self.assertIn("apps/difit-wrapper/run.sh", stderr.getvalue())


if __name__ == "__main__":
    unittest.main()
