"""Tests for render-pdf.py with a fake markdown-to-pdf on PATH."""

from __future__ import annotations

import importlib.util
import io
import json
import os
import shutil
import stat
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parents[1]
GIT_IDENTITY = ("-c", "user.name=Review Prep Test", "-c", "user.email=review-prep-test@example.com")
CLEAN_ENV = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}
GIT_DIR = str(Path(shutil.which("git") or "/usr/bin/git").parent)
SYSTEM_PATH = f"{GIT_DIR}:/usr/bin:/bin"
FAKE_CONVERTER = """#!/bin/sh
set -eu
printf '%s\\n' "$*" >> "{log}"
md=""
out=""
while [ $# -gt 0 ]; do
  case "$1" in
    --out) out="$2"; shift 2 ;;
    --compact) shift ;;
    *) md="$1"; shift ;;
  esac
done
if [ -e "$out" ]; then
  out="${{out%.pdf}}-v2.pdf"
fi
printf '%%PDF-1.4\\nrendered:%s\\n' "$(cat "$md")" > "$out"
"""
FAILING_CONVERTER = """#!/bin/sh
echo "mermaid parse error" >&2
exit 3
"""


def _load(module_name: str, file_name: str):
    spec = importlib.util.spec_from_file_location(module_name, SCRIPTS_DIR / file_name)
    module = importlib.util.module_from_spec(spec)
    sys.modules[module_name] = module
    spec.loader.exec_module(module)
    return module


render_pdf = _load("render_pdf", "render-pdf.py")


def _write_executable(path: Path, body: str) -> None:
    path.write_text(body, encoding="utf-8")
    path.chmod(path.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)


class RenderPdfTests(unittest.TestCase):
    def setUp(self) -> None:
        self._temp_dir = tempfile.TemporaryDirectory()
        self.root = Path(self._temp_dir.name)
        self.repo = self.root / "repo"
        self.repo.mkdir()
        for args in (("init", "-b", "feat/a"), ("commit", "--allow-empty", "-m", "base")):
            subprocess.run(["git", *GIT_IDENTITY, *args], cwd=self.repo, env=CLEAN_ENV, check=True, capture_output=True)
        self.bin_dir = self.root / "bin"
        self.bin_dir.mkdir()
        self.log = self.root / "invocations.log"
        _write_executable(self.bin_dir / "markdown-to-pdf", FAKE_CONVERTER.format(log=self.log))
        self.env = {**CLEAN_ENV, "PATH": f"{self.bin_dir}:{SYSTEM_PATH}", "XDG_STATE_HOME": str(self.root / "state"), "PYTHONDONTWRITEBYTECODE": "1"}
        resolved = subprocess.run(
            [sys.executable, str(SCRIPTS_DIR / "review_store.py"), "--repo", str(self.repo), "--comparison", ".", "resolve-dir"],
            env=self.env,
            capture_output=True,
            text=True,
            check=True,
        )
        paths = json.loads(resolved.stdout)
        self.review_dir = Path(paths["reviewDir"])
        self.pdf = self.review_dir / "pdfs" / paths["pdfName"]

    def tearDown(self) -> None:
        self._temp_dir.cleanup()

    def write_walkthrough(self, text: str = "# Walkthrough\n\nBody.\n") -> None:
        self.review_dir.mkdir(parents=True, exist_ok=True)
        (self.review_dir / "walkthrough.md").write_text(text, encoding="utf-8")

    def run_render(self, *args: str, env: dict[str, str] | None = None) -> tuple[int, str, str]:
        stdout, stderr = io.StringIO(), io.StringIO()
        code = render_pdf.main(
            ["render-pdf.py", "--repo", str(self.repo), "--comparison", ".", *args],
            stdout=stdout,
            stderr=stderr,
            env=self.env if env is None else env,
        )
        return code, stdout.getvalue(), stderr.getvalue()

    def test_renders_the_resolved_pdf_with_private_modes(self) -> None:
        self.write_walkthrough()
        code, stdout, _ = self.run_render()
        self.assertEqual((code, stdout), (0, f"{self.pdf}\n"))
        self.assertTrue(self.pdf.read_text(encoding="utf-8").startswith("%PDF-1.4\nrendered:# Walkthrough"))
        self.assertEqual(stat.S_IMODE(self.pdf.stat().st_mode), 0o600)
        self.assertEqual(stat.S_IMODE(self.pdf.parent.stat().st_mode), 0o700)
        self.assertEqual(sorted(entry.name for entry in self.pdf.parent.iterdir()), [self.pdf.name])
        logged = self.log.read_text(encoding="utf-8")
        self.assertIn("--compact", logged)
        self.assertIn("--out", logged)

    def test_replaces_an_existing_pdf_without_copies(self) -> None:
        self.write_walkthrough("# New\n")
        self.pdf.parent.mkdir(parents=True)
        self.pdf.write_text("old", encoding="utf-8")
        self.assertEqual(self.run_render()[0], 0)
        self.assertIn("rendered:# New", self.pdf.read_text(encoding="utf-8"))
        self.assertEqual(sorted(entry.name for entry in self.pdf.parent.iterdir()), [self.pdf.name])

    def test_a_missing_converter_exits_1_with_remediation(self) -> None:
        if shutil.which("markdown-to-pdf", path=SYSTEM_PATH):
            self.skipTest("a real markdown-to-pdf is on the system PATH")
        self.write_walkthrough()
        code, stdout, stderr = self.run_render(env={**self.env, "PATH": SYSTEM_PATH})
        self.assertEqual((code, stdout), (1, ""))
        self.assertIn("markdown-to-pdf", stderr)
        self.assertIn("⚠️ Install markdown-to-pdf, confirm `command -v markdown-to-pdf` succeeds", stderr)
        self.assertFalse(self.pdf.parent.exists())

    def test_a_missing_walkthrough_exits_1(self) -> None:
        code, _, stderr = self.run_render()
        self.assertEqual(code, 1)
        self.assertIn("walkthrough.md", stderr)
        self.assertFalse(self.pdf.parent.exists())

    def test_render_refuses_a_symlinked_pdf_directory(self) -> None:
        self.write_walkthrough()
        self.pdf.parent.symlink_to(self.repo, target_is_directory=True)
        code, _, stderr = self.run_render()
        self.assertEqual(code, 1)
        self.assertIn("symbolic link", stderr)
        self.assertFalse(self.log.exists())
        self.assertFalse((self.repo / self.pdf.name).exists())

    def test_a_converter_failure_keeps_the_previous_pdf(self) -> None:
        self.write_walkthrough()
        self.pdf.parent.mkdir(parents=True)
        self.pdf.write_text("previous", encoding="utf-8")
        _write_executable(self.bin_dir / "markdown-to-pdf", FAILING_CONVERTER)
        code, _, stderr = self.run_render()
        self.assertEqual(code, 1)
        self.assertIn("mermaid parse error", stderr)
        self.assertEqual(self.pdf.read_text(encoding="utf-8"), "previous")
        self.assertEqual(sorted(entry.name for entry in self.pdf.parent.iterdir()), [self.pdf.name])

    def test_unknown_flags_and_positional_paths_are_usage_errors(self) -> None:
        for args in (("--out", "elsewhere.pdf"), ("walkthrough.md",), ("--compact",)):
            with self.subTest(args=args):
                code, _, stderr = self.run_render(*args)
                self.assertEqual(code, 2)
                self.assertIn("❌ render-pdf.py:", stderr)

    def test_help_exits_zero_without_dependencies(self) -> None:
        stdout, stderr = io.StringIO(), io.StringIO()
        code = render_pdf.main(["render-pdf.py", "--help"], stdout=stdout, stderr=stderr, env={"PATH": ""})
        self.assertEqual(code, 0)
        self.assertIn("usage:", stdout.getvalue().lower())
        self.assertIn("--comparison", stdout.getvalue())
        self.assertEqual(stderr.getvalue(), "")


if __name__ == "__main__":
    unittest.main()
