"""No review skill folder couples to a viewer, the forge, a sibling, or the
legacy skill, and no file in the public package names private tooling.
"""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

import coupling_rules

VIEWER_TERMS = (
    "difit", ".difit", "jpr-review", "ava-review.nvim", "JPR_SOCKET",
    "-github.json", "-held.json", "ensure-command.py",
)
TRANSPORT_TERMS = (
    "localhost", "127.0.0.1", "0.0.0.0", "comment-imports", "comparison_update_url",
    ".session-", "AF_UNIX", "socketserver", "http.server",
)
REMOTE_WRITE_TERMS = ("gh pr comment", "gh pr review", "addPullRequestReview", "addPullRequestReviewComment")
PRIVATE_TOOLING_TERMS = ("super-wrapper", "super wrapper", "jpsyx-configs", "$HOME/.agents/skills", "~/.agents/skills")

PATTERN_SAMPLES = (
    "run dif now",
    "the jpr tool",
    "import socket",
    "from socket import create_connection",
    "connect to /tmp/review.sock",
    "gh api repos/acme/app/pulls/1/comments -X POST",
    "gh api repos/acme/app/pulls/1 --method PATCH",
    "gh api repos/acme/app/issues/1/comments -f body=hi",
    "gh api repos/acme/app/issues/1/comments -F body=@reply.md",
    "gh api repos/acme/app/issues/1/comments --field body=hi",
    "gh api repos/acme/app/issues/1/comments --raw-field body=hi",
    "gh api repos/acme/app/pulls/1/reviews --input review.json",
)
NETWORK_VIOLATIONS = (
    'urllib.request.Request(url, data=b"x")',
    'urllib.request.Request(url, b"x")',
    'urllib.request.Request(url, method="POST")',
    "Request(url, method=verb)",
    'urllib.request.urlopen(url, b"x")',
    "urlopen(url, data=payload)",
)
NETWORK_ALLOWED = (
    "urllib.request.Request(url)",
    'urllib.request.Request(url, method="GET")',
    "urllib.request.urlopen(req, timeout=20)",
)


def _plant(skill_dir: Path, name: str, text: str) -> None:
    skill_dir.mkdir(parents=True, exist_ok=True)
    (skill_dir / name).write_text(text, encoding="utf-8")


class RealSkillFoldersTests(unittest.TestCase):
    """The three shipped folders break no coupling rule."""

    def test_no_skill_folder_breaks_a_coupling_rule(self) -> None:
        for name in coupling_rules.SKILL_NAMES:
            with self.subTest(skill=name):
                skill_dir = coupling_rules.SKILLS_DIR / name
                self.assertTrue(skill_dir.is_dir(), f"missing {skill_dir}")
                violations = coupling_rules.find_skill_violations(skill_dir, name)
                self.assertEqual([v.describe() for v in violations], [])


class PublicPackageTests(unittest.TestCase):
    """The whole public package names no tool its readers cannot get."""

    def test_no_public_file_names_private_tooling(self) -> None:
        self.assertTrue((coupling_rules.PUBLIC_PACKAGE_DIR / "README.md").is_file())
        violations = coupling_rules.find_private_tooling_violations(coupling_rules.PUBLIC_PACKAGE_DIR)
        self.assertEqual([v.describe() for v in violations], [])


class ScannerSelfTests(unittest.TestCase):
    """Every rule fires on a planted violation, so the scanner cannot pass by matching nothing."""

    def setUp(self) -> None:
        self._temp_dir = tempfile.TemporaryDirectory()
        self.skill_dir = Path(self._temp_dir.name) / "review-prep"

    def tearDown(self) -> None:
        self._temp_dir.cleanup()

    def _details(self) -> list[str]:
        return [v.detail for v in coupling_rules.find_skill_violations(self.skill_dir, "review-prep")]

    def test_every_forbidden_substring_is_reported_in_any_case(self) -> None:
        for rule, tokens in (
            ("viewer or legacy tooling", VIEWER_TERMS),
            ("viewer transport", TRANSPORT_TERMS),
            ("remote comment posting", REMOTE_WRITE_TERMS),
            ("private tooling", PRIVATE_TOOLING_TERMS),
        ):
            for token in tokens:
                with self.subTest(token=token):
                    _plant(self.skill_dir, "notes.md", f"See {token.upper()} here.\n")
                    findings = coupling_rules.find_skill_violations(self.skill_dir, "review-prep")
                    self.assertIn((rule, token), [(finding.rule, finding.detail) for finding in findings])

    def test_the_package_scan_reports_only_private_tooling(self) -> None:
        for token in PRIVATE_TOOLING_TERMS:
            with self.subTest(token=token):
                _plant(self.skill_dir / "docs", "notes.md", f"Open localhost.\nRun {token.upper()} first.\n")
                findings = coupling_rules.find_private_tooling_violations(self.skill_dir)
                self.assertEqual([(finding.line, finding.rule, finding.detail) for finding in findings], [(2, "private tooling", token)])

    def test_a_public_repository_under_a_personal_account_is_allowed(self) -> None:
        _plant(self.skill_dir, "notes.md", "Install https://github.com/jpsyx/markdown-to-pdf first.\n")
        self.assertEqual(self._details(), [])

    def test_every_forbidden_pattern_is_reported(self) -> None:
        for sample in PATTERN_SAMPLES:
            with self.subTest(sample=sample):
                _plant(self.skill_dir, "notes.md", f"{sample}\n")
                self.assertTrue(self._details(), sample)

    def test_sibling_and_legacy_names_are_reported_but_the_own_name_is_not(self) -> None:
        for token in ("review-critique", "review-respond", "diff-review", "review-protocol"):
            with self.subTest(token=token):
                _plant(self.skill_dir, "notes.md", f"Use {token} next.\n")
                self.assertIn(token, self._details())
        _plant(self.skill_dir, "notes.md", "This is review-prep.\n")
        self.assertEqual(self._details(), [])

    def test_an_em_dash_is_reported(self) -> None:
        _plant(self.skill_dir, "notes.md", "One clause \u2014 another.\n")
        self.assertIn("em dash (U+2014)", self._details())

    def test_python_requests_that_send_data_are_reported(self) -> None:
        for call in NETWORK_VIOLATIONS:
            with self.subTest(call=call):
                _plant(self.skill_dir, "tool.py", f"import urllib.request\nfrom urllib.request import Request, urlopen\n{call}\n")
                self.assertTrue(any(v.rule == "python network" for v in coupling_rules.find_skill_violations(self.skill_dir, "review-prep")))

    def test_read_only_requests_are_allowed(self) -> None:
        for call in NETWORK_ALLOWED:
            with self.subTest(call=call):
                _plant(self.skill_dir, "tool.py", f"import urllib.request\n{call}\n")
                self.assertEqual(self._details(), [])

    def test_python_subprocess_commands_that_post_are_reported(self) -> None:
        for args in (["gh", "pr", "comment", "7"], ["gh", "api", "--method=POST", "endpoint"]):
            with self.subTest(args=args):
                _plant(self.skill_dir, "tool.py", f"import subprocess\nsubprocess.run({args!r})\n")
                self.assertTrue(self._details())

    def test_python_subprocess_can_read_pr_metadata(self) -> None:
        _plant(self.skill_dir, "tool.py", "import subprocess\nsubprocess.run(['gh', 'pr', 'view', '7'])\n")
        self.assertEqual(self._details(), [])

    def test_png_files_are_skipped(self) -> None:
        self.skill_dir.mkdir(parents=True)
        (self.skill_dir / "shot.png").write_bytes(b"\x89PNG difit localhost")
        self.assertEqual(self._details(), [])

    def test_bytecode_caches_are_skipped(self) -> None:
        _plant(self.skill_dir / "scripts" / "__pycache__", "x.md", "difit\n")
        self.assertEqual(self._details(), [])


if __name__ == "__main__":
    unittest.main()
