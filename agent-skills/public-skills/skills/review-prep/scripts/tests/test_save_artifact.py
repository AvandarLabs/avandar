"""Tests for save-artifact.py, run in temporary Git repositories and XDG state."""

from __future__ import annotations

import importlib.util
import io
import json
import os
import re
import stat
import subprocess
import sys
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest import mock

SCRIPTS_DIR = Path(__file__).resolve().parents[1]
GIT_IDENTITY = ("-c", "user.name=Review Prep Test", "-c", "user.email=review-prep-test@example.com")
CLEAN_ENV = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}


def _load(module_name: str, file_name: str):
    spec = importlib.util.spec_from_file_location(module_name, SCRIPTS_DIR / file_name)
    module = importlib.util.module_from_spec(spec)
    sys.modules[module_name] = module
    spec.loader.exec_module(module)
    return module


save_artifact = _load("save_artifact", "save-artifact.py")
render_guide = _load("render_guide", "render-guide.py")


def git(repo: Path, *args: str) -> str:
    completed = subprocess.run(["git", *GIT_IDENTITY, *args], cwd=repo, env=CLEAN_ENV, check=True, capture_output=True, text=True)
    return completed.stdout


def make_repo(root: Path) -> Path:
    """Create a repository whose feat/share branch adds two files on top of develop."""
    repo = root / "repo"
    repo.mkdir()
    git(repo, "init", "-b", "develop")
    (repo / "base.txt").write_text("base\n", encoding="utf-8")
    git(repo, "add", ".")
    git(repo, "commit", "-m", "base")
    git(repo, "checkout", "-b", "feat/share")
    (repo / "src").mkdir()
    (repo / "src" / "a.ts").write_text("export const a = 1;\n", encoding="utf-8")
    (repo / "pnpm-lock.yaml").write_text("lockfileVersion: 9\n", encoding="utf-8")
    git(repo, "add", ".")
    git(repo, "commit", "-m", "change")
    return repo


def guide_doc(comparison: str = "develop", files=(("src/a.ts", "adds a"),), generated=(("pnpm-lock.yaml", "lockfile"),)) -> dict:
    return {
        "version": 1,
        "comparison": comparison,
        "generatedAt": "2000-01-01T00:00:00Z",
        "groups": [
            {"n": 1, "kind": "feature", "ticket": None, "name": "core", "orient": "", "files": [{"path": p, "tag": t} for p, t in files]},
            {"n": 2, "kind": "generated", "ticket": None, "name": "Generated: review not required", "orient": "", "files": [{"path": p, "tag": t} for p, t in generated]},
        ],
    }


class SaveArtifactTests(unittest.TestCase):
    def setUp(self) -> None:
        self._temp_dir = tempfile.TemporaryDirectory()
        self.root = Path(self._temp_dir.name)
        self.repo = make_repo(self.root)
        self.state = self.root / "state"
        self.env = {**CLEAN_ENV, "XDG_STATE_HOME": str(self.state), "PYTHONDONTWRITEBYTECODE": "1"}

    def tearDown(self) -> None:
        self._temp_dir.cleanup()

    def run_save(self, *args: str, stdin_text: str = "") -> tuple[int, str, str]:
        stdout, stderr = io.StringIO(), io.StringIO()
        code = save_artifact.main(
            ["save-artifact.py", "--repo", str(self.repo), *args],
            stdin=io.StringIO(stdin_text),
            stdout=stdout,
            stderr=stderr,
            env=self.env,
        )
        return code, stdout.getvalue(), stderr.getvalue()

    def source(self, name: str, content: str) -> str:
        path = self.root / name
        path.write_text(content, encoding="utf-8")
        return str(path)

    def review_dir(self) -> Path:
        completed = subprocess.run(
            [sys.executable, str(SCRIPTS_DIR / "review_store.py"), "--repo", str(self.repo), "--comparison", "develop", "resolve-dir", "--raw"],
            env=self.env,
            capture_output=True,
            text=True,
            check=True,
        )
        return Path(completed.stdout.strip())

    def state_files(self) -> list[Path]:
        return sorted(path for path in self.state.rglob("*") if path.is_file()) if self.state.exists() else []

    def save_guide(self, guide: dict) -> tuple[int, str, str]:
        return self.run_save("--comparison", "develop", "guide.json", self.source("guide.json", json.dumps(guide)))

    def test_guide_json_and_guide_md_are_written_in_lockstep(self) -> None:
        code, stdout, _ = self.save_guide(guide_doc())
        self.assertEqual(code, 0)
        review_dir = self.review_dir()
        self.assertEqual(json.loads(stdout), {"written": [str(review_dir / "guide.json"), str(review_dir / "guide.md")]})
        saved = json.loads((review_dir / "guide.json").read_text(encoding="utf-8"))
        self.assertEqual((review_dir / "guide.md").read_text(encoding="utf-8"), render_guide.render_guide_markdown(saved, "feat/share"))

    def test_generated_at_is_stamped_in_utc(self) -> None:
        before = datetime.now(timezone.utc).replace(microsecond=0)
        self.assertEqual(self.save_guide(guide_doc())[0], 0)
        after = datetime.now(timezone.utc).replace(microsecond=0)
        saved = json.loads((self.review_dir() / "guide.json").read_text(encoding="utf-8"))
        self.assertRegex(saved["generatedAt"], r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$")
        saved_at = datetime.fromisoformat(saved["generatedAt"].replace("Z", "+00:00"))
        self.assertLessEqual(before, saved_at)
        self.assertLessEqual(saved_at, after)

    def test_directories_are_0700_and_files_are_0600(self) -> None:
        self.assertEqual(self.save_guide(guide_doc())[0], 0)
        review_dir = self.review_dir()
        directory = review_dir
        while directory != self.state:
            self.assertEqual(stat.S_IMODE(directory.stat().st_mode), 0o700, directory)
            directory = directory.parent
        for name in ("guide.json", "guide.md"):
            self.assertEqual(stat.S_IMODE((review_dir / name).stat().st_mode), 0o600, name)

    def test_a_comparison_mismatch_writes_nothing(self) -> None:
        code, _, stderr = self.save_guide(guide_doc(comparison="main"))
        self.assertEqual(code, 1)
        self.assertIn("does not match", stderr)
        self.assertEqual(self.state_files(), [])

    def test_a_schema_failure_writes_nothing(self) -> None:
        guide = guide_doc()
        del guide["groups"][0]["kind"]
        code, _, stderr = self.save_guide(guide)
        self.assertEqual(code, 1)
        self.assertIn("schema", stderr)
        self.assertEqual(self.state_files(), [])

    def test_a_coverage_failure_reports_missing_and_extra_and_writes_nothing(self) -> None:
        guide = guide_doc(files=(("src/a.ts", "adds a"), ("src/ghost.ts", "not in diff")), generated=())
        code, _, stderr = self.save_guide(guide)
        self.assertEqual(code, 1)
        self.assertIn("pnpm-lock.yaml", stderr)
        self.assertIn("src/ghost.ts", stderr)
        self.assertEqual(self.state_files(), [])

    def test_no_temporary_file_survives_a_failed_write(self) -> None:
        self.assertEqual(self.save_guide(guide_doc())[0], 0)
        before = {path: path.read_bytes() for path in self.state_files()}
        with mock.patch.object(save_artifact.os, "replace", side_effect=OSError("disk full")):
            code, _, stderr = self.run_save("--comparison", "develop", "summary.md", self.source("s.md", "- Adds a.\n"))
        self.assertEqual(code, 1)
        self.assertIn("disk full", stderr)
        self.assertEqual({path: path.read_bytes() for path in self.state_files()}, before)

    def test_a_second_replacement_failure_preserves_the_previous_guide_pair(self) -> None:
        self.assertEqual(self.save_guide(guide_doc())[0], 0)
        before = {path: path.read_bytes() for path in self.state_files()}
        update = guide_doc()
        update["groups"][0]["name"] = "New name"
        replace = os.replace

        def fail_markdown(source, target):
            if Path(target).name == "guide.md":
                raise OSError("cannot install guide markdown")
            replace(source, target)

        with mock.patch.object(save_artifact.os, "replace", side_effect=fail_markdown):
            code, _, stderr = self.save_guide(update)
        self.assertEqual(code, 1)
        self.assertIn("cannot install guide markdown", stderr)
        self.assertEqual({path: path.read_bytes() for path in self.state_files()}, before)

    def test_asset_creation_refuses_a_symlinked_review_directory(self) -> None:
        review_dir = self.review_dir()
        review_dir.parent.mkdir(parents=True)
        review_dir.symlink_to(self.repo, target_is_directory=True)
        code, _, stderr = self.run_save("--comparison", "develop", "--assets-dir")
        self.assertEqual(code, 1)
        self.assertIn("symbolic link", stderr)
        self.assertFalse((self.repo / "walkthrough-assets").exists())

    def test_a_direct_guide_md_save_is_refused(self) -> None:
        code, _, stderr = self.run_save("--comparison", "develop", "guide.md", self.source("g.md", "# x\n"))
        self.assertEqual(code, 2)
        self.assertIn("guide.md", stderr)
        self.assertEqual(self.state_files(), [])

    def test_summary_allows_one_to_three_bullets_and_nothing_else(self) -> None:
        cases = {
            "- One.\n": 0,
            "- One.\n- Two.\n": 0,
            "- One.\n- Two.\n- Three.\n": 0,
            "- One.\n- Two.\n- Three.\n- Four.\n": 1,
            "- One.\nA trailing note.\n": 1,
            "\n": 1,
        }
        for content, expected in cases.items():
            with self.subTest(content=content):
                self.assertEqual(self.run_save("--comparison", "develop", "summary.md", self.source("s.md", content))[0], expected)

    def test_test_plan_needs_a_numbered_step(self) -> None:
        self.assertEqual(self.run_save("--comparison", "develop", "test-plan.md", self.source("t.md", "Steps:\n- click\n"))[0], 1)
        self.assertEqual(self.run_save("--comparison", "develop", "test-plan.md", self.source("t.md", "1. Run the app.\n"))[0], 0)

    def test_walkthrough_must_open_with_an_h1(self) -> None:
        self.assertEqual(self.run_save("--comparison", "develop", "walkthrough.md", self.source("w.md", "Intro\n# Title\n"))[0], 1)

    def test_walkthrough_needs_a_prepared_date_under_the_title(self) -> None:
        missing = self.run_save("--comparison", "develop", "walkthrough.md", self.source("w.md", "\n# Title\n\nBody\n"))
        self.assertEqual(missing[0], 1)
        self.assertIn("prepared-date", missing[2])
        dated = "\n# Title\n\n<small>Prepared December 11, 2026</small>\n\nBody\n\n## 8. Open questions\n\nThere are no open questions for the reviewer.\n"
        self.assertEqual(self.run_save("--comparison", "develop", "walkthrough.md", self.source("w.md", dated))[0], 0)
        padded = self.run_save("--comparison", "develop", "walkthrough.md", self.source("w.md", "# Title\n\n<small>Prepared December 01, 2026</small>\n"))
        self.assertEqual(padded[0], 1)

    def save_walkthrough(self, body: str) -> tuple[int, str]:
        """Save a walkthrough with this body and return the exit code and stderr."""
        text = f"# Title\n\n<small>Prepared December 11, 2026</small>\n\n{body}"
        code, _, stderr = self.run_save("--comparison", "develop", "walkthrough.md", self.source("w.md", text))
        return code, stderr

    def test_walkthrough_needs_an_open_questions_section(self) -> None:
        code, stderr = self.save_walkthrough("## 3. Decisions\n\n- **Retry three times.** Not forever.\n")
        self.assertEqual(code, 1)
        self.assertIn("open questions section", stderr)

    def test_walkthrough_accepts_the_no_open_questions_statement_in_either_form(self) -> None:
        statement = "There are no open questions for the reviewer.\n"
        for opening in ("## 8. Open questions\n\n", "## 3. Shape of the solution\n\nQuestions for the reviewer:\n\n"):
            with self.subTest(opening=opening):
                code, stderr = self.save_walkthrough(opening + statement + "\n## Appendix A. Manual testing\n\n1. Run the app.\n")
                self.assertEqual(code, 0, stderr)

    def test_walkthrough_questions_need_a_recommendation_and_an_alternative(self) -> None:
        question = "1. **Should an upload stop retrying after three failures?**\n"
        recommendation = "   - **Recommendation:** Yes, because a rejected file never succeeds.\n     - **No action required.** The change already stops.\n"
        alternative = "   - **Alternative:** Retry until it succeeds, which hides the error.\n     - **Required before merging:** The author removes the limit.\n"
        cases = {
            question + recommendation + alternative: 0,
            question + recommendation + alternative + alternative: 0,
            question: 1,
            question + recommendation: 1,
            question + alternative: 1,
            question + "   - **Recommendation:**\n" + alternative: 1,
            question + recommendation + alternative + question.replace("1.", "2."): 1,
            "There are no open questions for the reviewer.\n": 0,
            "There are no open questions for the reviewer.\n" + question + recommendation + alternative: 1,
            question + recommendation + alternative + "There are no open questions for the reviewer.\n": 1,
            "None.\n": 1,
            "": 1,
        }
        for opening in ("## 8. Open questions\n\n", "## 3. Shape of the solution\n\nQuestions for the reviewer:\n\n"):
            for body, expected in cases.items():
                with self.subTest(opening=opening, body=body):
                    code, stderr = self.save_walkthrough(opening + body + "\n## Appendix A. Manual testing\n\n1. Run the app.\n")
                    self.assertEqual(code, expected, stderr)

    def test_every_option_of_a_question_says_what_choosing_it_takes(self) -> None:
        none = "**No action required.** The change already stops."
        before = "**Required before merging:** The author removes the limit."
        after = "**Required after merging:** The reviewer files a ticket for a Retry button."
        cases = {
            ((none,), (before,)): 0,
            ((none,), (after,)): 0,
            ((before,), (none,)): 0,
            ((before,), (after,)): 0,
            ((none,), (before, after)): 0,
            ((none,), (before.replace("merging:", "merging<sup>G3</sup>:"),)): 0,
            ((), (before,)): 1,
            ((none,), ()): 1,
            ((none,), ("Keep it.",)): 1,
            ((none,), ("**Required before merging:**",)): 1,
            ((none,), (f"Keep it. {before}",)): 1,
            ((none,), (none,)): 1,
        }
        for (recommended, alternative), expected in cases.items():
            with self.subTest(recommended=recommended, alternative=alternative):
                lines = [
                    "## 8. Open questions\n",
                    "1. **Should an upload stop retrying after three failures?**",
                    "   - **Recommendation:** Stop after three.",
                    *(f"     - {action}" for action in recommended),
                    "   - **Alternative:** Retry until it succeeds.",
                    *(f"     - {action}" for action in alternative),
                ]
                code, stderr = self.save_walkthrough("\n".join(lines) + "\n")
                self.assertEqual(code, expected, stderr)

    def test_a_refused_question_is_named(self) -> None:
        _, stderr = self.save_walkthrough("## 8. Open questions\n\n1. Why three?\n")
        self.assertIn("Why three?", stderr)
        self.assertIn("remove the question", stderr)

    def test_a_quoted_open_questions_heading_is_not_a_section(self) -> None:
        quoted_only = "## 4. The format\n\n```markdown\n## 8. Open questions\n\n1. Why three?\n```\n"
        self.assertEqual(self.save_walkthrough(quoted_only)[0], 1)
        with_real_section = quoted_only + "\n## 8. Open questions\n\nThere are no open questions for the reviewer.\n"
        self.assertEqual(self.save_walkthrough(with_real_section)[0], 0)

    def test_check_validates_a_draft_and_writes_nothing(self) -> None:
        dated = "# Title\n\n<small>Prepared December 11, 2026</small>\n\n"
        cases = {
            dated + "## 3. Decisions\n\n- **Retry three times.** Not forever.\n\n## 8. Open questions\n\nThere are no open questions for the reviewer.\n": 0,
            dated + "## 3. Decisions\n\n- **Retry three times.** Not forever.\n": 1,
            dated + "## 8. Open questions\n\n1. Why three?\n": 1,
        }
        for text, expected in cases.items():
            with self.subTest(text=text):
                code, _, stderr = self.run_save("--comparison", "develop", "--check", "walkthrough.md", self.source("w.md", text))
                self.assertEqual(code, expected, stderr)
                self.assertEqual(self.state_files(), [])

    def test_stdin_is_read_for_a_dash_source(self) -> None:
        code, _, _ = self.run_save("--comparison", "develop", "summary.md", "-", stdin_text="- Adds a guide.\n")
        self.assertEqual(code, 0)
        self.assertEqual((self.review_dir() / "summary.md").read_text(encoding="utf-8"), "- Adds a guide.\n")

    def test_assets_dir_is_created_private_and_printed(self) -> None:
        code, stdout, _ = self.run_save("--comparison", "develop", "--assets-dir")
        assets = self.review_dir() / "walkthrough-assets"
        self.assertEqual((code, stdout), (0, f"{assets}\n"))
        self.assertEqual(stat.S_IMODE(assets.stat().st_mode), 0o700)

    def test_usage_errors_exit_2(self) -> None:
        for args in (
            ("--comparison", "develop", "notes.md", "x"),
            ("--comparison", "develop", "summary.md"),
            ("--comparison", "develop", "--assets-dir", "summary.md"),
            ("--comparison", "develop", "--assets-dir", "--check"),
            ("summary.md", "x"),
        ):
            with self.subTest(args=args):
                code, _, stderr = self.run_save(*args)
                self.assertEqual(code, 2)
                self.assertIn("❌ save-artifact.py:", stderr)

    def test_help_exits_zero_without_side_effects(self) -> None:
        code, stdout, _ = self.run_save("--help")
        self.assertEqual(code, 0)
        self.assertIn("usage:", stdout.lower())
        self.assertFalse(self.state.exists())


if __name__ == "__main__":
    unittest.main()
