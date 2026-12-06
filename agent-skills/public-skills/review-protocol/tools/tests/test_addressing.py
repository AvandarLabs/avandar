"""Conformance and Git integration tests for review_store_lib.addressing."""

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parents[1]
FIXTURES_DIR = Path(__file__).resolve().parents[2] / "fixtures"
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from review_store_lib import addressing  # noqa: E402


class TestAddressingConformance(unittest.TestCase):
    """Verify byte-exact compliance against fixtures/paths.json."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.vectors = json.loads(
            (FIXTURES_DIR / "paths.json").read_text(encoding="utf-8")
        )

    def test_slugify_matches_conformance_vectors(self) -> None:
        for case in self.vectors["slugifyCases"]:
            with self.subTest(input=case["input"]):
                actual = addressing.slugify(
                    case["input"], case["maxLen"], case["fallback"]
                )
                self.assertEqual(actual, case["expected"])

    def test_parse_origin_owner_repo_matches_conformance_vectors(self) -> None:
        for case in self.vectors["originUrlCases"]:
            with self.subTest(url=case["url"]):
                parsed = addressing.parse_origin_owner_repo(case["url"])
                expected = tuple(case["expected"]) if case["expected"] else None
                self.assertEqual(parsed, expected)

    def test_create_review_paths_matches_conformance_vectors(self) -> None:
        for case in self.vectors["reviewPathCases"]:
            with self.subTest(name=case["name"]):
                resolved = addressing.create_review_paths_from_inputs(
                    xdg_state_home=case["xdgStateHome"],
                    home_dir=Path(case["home"]),
                    origin_url=case["originUrl"],
                    common_git_dir=Path(case["commonGitDir"]),
                    branch=case["branch"],
                    comparison=case["comparison"],
                )
                self.assertEqual(resolved.repo_key, case["expectedRepoKey"])
                self.assertEqual(resolved.branch_key, case["expectedBranchKey"])
                self.assertEqual(resolved.scope_key, case["expectedScopeKey"])
                self.assertEqual(resolved.scope_slug, case["expectedScopeSlug"])
                self.assertEqual(resolved.pdf_name, case["expectedPdfName"])
                self.assertEqual(str(resolved.review_dir), case["expectedReviewDir"])

    def test_is_safe_repo_path_accepts_valid_and_rejects_unsafe_paths(self) -> None:
        for good in ("src/a.ts", ".github/workflows/ci.yml", ".gitignore", "a/b.gitkeep"):
            self.assertTrue(addressing.is_safe_repo_path(good), good)
        for bad in (
            "",
            "/etc/passwd",
            "src/",
            "src//a.ts",
            "./a.ts",
            "a/./b.ts",
            "../a.ts",
            "a/../b.ts",
            ".git/config",
            "sub/.GIT/HEAD",
            "a\\b.ts",
            "a\nb.ts",
            "a\x00b.ts",
        ):
            self.assertFalse(addressing.is_safe_repo_path(bad), repr(bad))


class TestGitResolution(unittest.TestCase):
    """Verify Git repo, default base branch, and worktree common-dir sharing."""

    def test_local_repo_and_linked_worktree_share_repo_key(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            temp_path = Path(temp_dir)
            main_repo = temp_path / "plain-project"
            main_repo.mkdir()
            subprocess.run(["git", "init", "-b", "develop"], cwd=main_repo, check=True, capture_output=True)
            subprocess.run(["git", "config", "user.email", "t@example.com"], cwd=main_repo, check=True)
            subprocess.run(["git", "config", "user.name", "Test"], cwd=main_repo, check=True)
            (main_repo / "README.md").write_text("hi\n", encoding="utf-8")
            subprocess.run(["git", "add", "README.md"], cwd=main_repo, check=True)
            subprocess.run(["git", "commit", "-m", "init"], cwd=main_repo, check=True, capture_output=True)
            worktree_dir = temp_path / "wt-feature"
            subprocess.run(
                ["git", "worktree", "add", "-b", "feat/demo", str(worktree_dir)],
                cwd=main_repo,
                check=True,
                capture_output=True,
            )

            env = {"XDG_STATE_HOME": str(temp_path / "state"), "HOME": str(temp_path / "home")}
            main_paths = addressing.resolve_review_paths_from_git(main_repo, None, env)
            worktree_paths = addressing.resolve_review_paths_from_git(worktree_dir, None, env)

            self.assertEqual(main_paths.repo_key, worktree_paths.repo_key)
            self.assertTrue(main_paths.repo_key.startswith("_local/plain-project-"))
            self.assertEqual(worktree_paths.comparison, "develop")
            self.assertEqual(worktree_paths.branch, "feat/demo")


if __name__ == "__main__":
    unittest.main()
