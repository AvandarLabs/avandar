#!/usr/bin/env python3
"""Tests for the repository PDF profile that render-pdf.py applies. Run: python3 test_render_pdf_profile.py"""

from __future__ import annotations

import io
import json
import os
import shutil
import subprocess
import tempfile
import unittest
from datetime import date
from pathlib import Path

from test_render_pdf import _write_executable, render_pdf


PROFILE_CONVERTER = """#!/bin/sh
set -eu
if [ "${{1:-}}" = "--version" ]; then
  echo "markdown-to-pdf {version}"
  exit 0
fi
printf '%s\\n' "$*" >> "{log}"
out=""
while [ $# -gt 0 ]; do
  case "$1" in
    --out) out="$2"; shift 2 ;;
    *) shift ;;
  esac
done
printf '%%PDF-1.4\\n' > "$out"
"""


class PdfProfileTests(unittest.TestCase):
    """render-pdf.py applies the repository's PDF profile when one exists and applies."""

    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.root = Path(self.temp_dir.name).resolve()
        self.repo = self.root / "repo"
        (self.repo / ".difit").mkdir(parents=True)
        self.bin_dir = self.root / "bin"
        self.bin_dir.mkdir()
        self.log = self.root / "invocations.log"
        git_dir = str(Path(shutil.which("git") or "/usr/bin/git").parent)
        self.env = {
            "PATH": f"{self.bin_dir}:{git_dir}:/usr/bin:/bin",
            "HOME": str(self.root / "home"),
            "GIT_CONFIG_NOSYSTEM": "1",
            "GIT_CONFIG_GLOBAL": os.devnull,
        }
        subprocess.run(["git", "init", "-q", "-b", "main"], cwd=self.repo, env=self.env, check=True)
        self.markdown = self.repo / ".difit" / "feat-a-difit-at-main-walkthrough.md"
        self.markdown.write_text("# Walkthrough\n\nBody.\n", encoding="utf-8")
        self.pdf = self.repo / ".difit" / "pdfs" / "feat-a-difit-at-main-walkthrough.pdf"
        self.install_converter()

    def tearDown(self):
        self.temp_dir.cleanup()

    def install_converter(self, version="0.21.0"):
        _write_executable(self.bin_dir, "markdown-to-pdf", PROFILE_CONVERTER.format(log=self.log, version=version))

    def write_profile(self, profile, email="dev@example.com"):
        assets = self.repo / ".ava-review" / "assets"
        assets.mkdir(parents=True, exist_ok=True)
        (assets / "header.png").write_bytes(b"image")
        (self.repo / ".ava-review" / "pdf-profile.json").write_text(json.dumps(profile), encoding="utf-8")
        subprocess.run(["git", "config", "user.email", email], cwd=self.repo, env=self.env, check=True)
        return assets

    def run_render(self):
        stdout, stderr = io.StringIO(), io.StringIO()
        code = render_pdf.main(["render-pdf.py", str(self.markdown)], stdin=io.StringIO(), stdout=stdout, stderr=stderr, env=self.env)
        return code, stdout.getvalue(), stderr.getvalue()

    def test_no_profile_renders_with_only_compact(self):
        code, _, stderr = self.run_render()
        self.assertEqual(code, 0)
        logged = self.log.read_text(encoding="utf-8").splitlines()
        self.assertEqual(len(logged), 1)
        self.assertTrue(logged[0].endswith("--compact"))
        self.assertNotIn("PDF profile", stderr)

    def test_an_applicable_profile_appends_its_arguments(self):
        assets = self.write_profile(
            {
                "version": 1,
                "when": {"gitEmailDomain": "example.com"},
                "header": {"image": "assets/header.png", "width": 141},
                "callout": "Notice ${year}",
            }
        )
        code, _, stderr = self.run_render()
        self.assertEqual(code, 0)
        logged = self.log.read_text(encoding="utf-8").strip()
        expected = f"--compact --header={assets / 'header.png'} --header-width 141 --copyright-callout=Notice {date.today().year}"
        self.assertTrue(logged.endswith(expected), logged)
        self.assertIn("Applying PDF profile", stderr)

    def test_a_failed_condition_renders_the_plain_pdf(self):
        self.write_profile({"version": 1, "when": {"gitEmailDomain": "example.com"}, "margins": {"left": 66}}, email="dev@elsewhere.test")
        code, _, stderr = self.run_render()
        self.assertEqual(code, 0)
        self.assertTrue(self.log.read_text(encoding="utf-8").strip().endswith("--compact"))
        self.assertIn("skipped", stderr)

    def test_an_invalid_profile_fails_and_keeps_the_existing_pdf(self):
        self.assertEqual(self.run_render()[0], 0)
        self.pdf.write_bytes(b"previous render\n")
        self.write_profile({"version": 1, "header": {"image": "../outside.png"}})
        code, stdout, stderr = self.run_render()
        self.assertEqual((code, stdout), (1, ""))
        self.assertIn("Invalid PDF profile", stderr)
        self.assertEqual(self.pdf.read_bytes(), b"previous render\n")

    def test_a_converter_rejection_with_a_profile_points_at_the_profile(self):
        converter = self.bin_dir / "markdown-to-pdf"
        converter.write_text(
            converter.read_text(encoding="utf-8").replace("done\n", "done\necho 'bad option' >&2\nexit 2\n", 1),
            encoding="utf-8",
        )
        self.write_profile({"version": 1, "margins": {"left": 66}})
        code, _, stderr = self.run_render()
        self.assertEqual(code, 1)
        self.assertIn("PDF profile", stderr.split("bad option", 1)[1])

    def test_an_old_converter_fails_when_a_profile_applies(self):
        self.install_converter(version="0.15.9")
        self.write_profile({"version": 1, "margins": {"left": 66}})
        code, _, stderr = self.run_render()
        self.assertEqual(code, 1)
        self.assertIn("0.16.0", stderr)
        self.assertFalse(self.pdf.exists())


if __name__ == "__main__":
    unittest.main(verbosity=2)
