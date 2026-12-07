"""Each review skill folder is complete on its own: frontmatter, links, script paths, install."""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import coupling_rules

EXPECTED_DESCRIPTIONS = {
    "review-prep": (
        "Use when preparing a branch or working-tree diff for code review, including writing the diff guide, "
        "summary, manual test plan, explainer threads, or an as-built walkthrough with a compact PDF, managing "
        "the guide and viewed files, reprinting the review summary, or pruning review state left by deleted "
        "branches. Writes only tool-agnostic review files under the XDG state directory."
    ),
    "review-critique": (
        "Use when asked to critique a pull request or a local diff as the reviewer, reading the change against "
        "the project's own rules and recording each finding, with a severity, as a local review thread. Never "
        "edits the code and never posts to the forge."
    ),
    "review-respond": (
        "Use when answering open human comments on local review threads as the engineer, including answering "
        "questions, applying requested fixes under the comparison's commit policy, replying on each thread, "
        "updating thread state, and refreshing viewed files."
    ),
}
GIT_IDENTITY = ("-c", "user.name=Review Skills Test", "-c", "user.email=review-skills-test@example.com")


def _clean_env(work_dir: Path) -> dict[str, str]:
    """Return an environment with no inherited Git overrides and a private HOME and XDG state."""
    env = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}
    env.update(
        {
            "HOME": str(work_dir / "home"),
            "XDG_STATE_HOME": str(work_dir / "state"),
            "GIT_CONFIG_NOSYSTEM": "1",
            "PYTHONDONTWRITEBYTECODE": "1",
        }
    )
    (work_dir / "home").mkdir(exist_ok=True)
    return env


def _run(command: list[str], cwd: Path, env: dict[str, str]) -> subprocess.CompletedProcess[str]:
    return subprocess.run(command, cwd=cwd, env=env, capture_output=True, text=True, check=False)


def _make_repo(work_dir: Path, env: dict[str, str]) -> Path:
    repo = work_dir / "repo"
    repo.mkdir()
    _run(["git", "init", "-b", "develop"], repo, env)
    (repo / "README.md").write_text("scratch\n", encoding="utf-8")
    _run(["git", "add", "README.md"], repo, env)
    _run(["git", *GIT_IDENTITY, "commit", "-m", "base"], repo, env)
    return repo


def run_standalone_install(skill_dir: Path, work_dir: Path) -> list[str]:
    """Copy one skill folder alone into work_dir and return every failed check."""
    copy = work_dir / skill_dir.name
    shutil.copytree(skill_dir, copy, ignore=shutil.ignore_patterns("__pycache__"))
    env = _clean_env(work_dir)
    failures = []
    scripts_dir = copy / "scripts"
    if (scripts_dir / "tests").is_dir():
        tests = _run([sys.executable, "-m", "unittest", "discover", "-s", "tests", "-t", "."], scripts_dir, env)
        if tests.returncode != 0:
            failures.append(f"scripts/tests failed:\n{tests.stderr[-4000:]}")
    helper = str(scripts_dir / "review_store.py")
    help_run = _run([sys.executable, helper, "--help"], work_dir, env)
    if help_run.returncode != 0 or "resolve-dir" not in help_run.stdout:
        failures.append(f"review_store.py --help failed: {help_run.stderr}")
    repo = _make_repo(work_dir, env)
    resolved = _run([sys.executable, helper, "--repo", str(repo), "resolve-dir", "--raw"], work_dir, env)
    expected_root = work_dir / "state" / "ava-review"
    paths = resolved.stdout.splitlines()
    actual_path = Path(paths[0]) if len(paths) == 1 else Path()
    if resolved.returncode != 0 or expected_root not in actual_path.parents:
        failures.append(f"resolve-dir --raw failed: {resolved.stdout}{resolved.stderr}")
    return failures


class FrontmatterTests(unittest.TestCase):
    """Each SKILL.md names its folder and carries the approved description."""

    def test_frontmatter_names_the_folder_and_carries_the_description(self) -> None:
        for name in coupling_rules.SKILL_NAMES:
            with self.subTest(skill=name):
                fields = coupling_rules.read_frontmatter(coupling_rules.SKILLS_DIR / name / "SKILL.md")
                self.assertEqual(fields.get("name"), name)
                description = fields.get("description", "")
                self.assertTrue(description.startswith("Use when"))
                self.assertLessEqual(len(description), 1024)
                self.assertEqual(description, EXPECTED_DESCRIPTIONS[name])


class LinkAndPathTests(unittest.TestCase):
    """Every link, anchor, and script path in a skill resolves inside that skill."""

    def test_every_link_and_anchor_resolves_inside_the_skill(self) -> None:
        for name in coupling_rules.SKILL_NAMES:
            with self.subTest(skill=name):
                violations = coupling_rules.find_link_violations(coupling_rules.SKILLS_DIR / name)
                self.assertEqual([v.describe() for v in violations], [])

    def test_every_script_path_exists_inside_the_skill(self) -> None:
        for name in coupling_rules.SKILL_NAMES:
            with self.subTest(skill=name):
                violations = coupling_rules.find_script_path_violations(coupling_rules.SKILLS_DIR / name)
                self.assertEqual([v.describe() for v in violations], [])


class StandaloneInstallTests(unittest.TestCase):
    """Each folder, copied alone into an empty directory, passes its own checks."""

    def test_each_skill_runs_alone_from_an_empty_directory(self) -> None:
        for name in coupling_rules.SKILL_NAMES:
            with self.subTest(skill=name), tempfile.TemporaryDirectory() as temp_dir:
                failures = run_standalone_install(coupling_rules.SKILLS_DIR / name, Path(temp_dir))
                self.assertEqual(failures, [])


class RuleSelfTests(unittest.TestCase):
    """The link, anchor, path, and frontmatter rules fire on planted defects."""

    def setUp(self) -> None:
        self._temp_dir = tempfile.TemporaryDirectory()
        self.skill_dir = Path(self._temp_dir.name) / "review-prep"
        (self.skill_dir / "modes").mkdir(parents=True)
        (self.skill_dir / "scripts").mkdir()
        (self.skill_dir / "scripts" / "tool.py").write_text("VALUE = 1\n", encoding="utf-8")
        (self.skill_dir / "modes" / "target.md").write_text("# Target\n\n## Real heading, with a comma\n", encoding="utf-8")

    def tearDown(self) -> None:
        self._temp_dir.cleanup()

    def _write_skill(self, body: str) -> None:
        (self.skill_dir / "SKILL.md").write_text(f"---\nname: review-prep\ndescription: Use when testing.\n---\n\n{body}", encoding="utf-8")

    def _link_details(self) -> list[str]:
        return [v.detail for v in coupling_rules.find_link_violations(self.skill_dir)]

    def test_valid_links_and_anchors_pass(self) -> None:
        self._write_skill(
            "# Skill\n\n[target](modes/target.md#real-heading-with-a-comma), [self](#skill), "
            "[site](https://example.com/x), `[code](missing.md)`\n\n```text\n[fenced](missing.md)\n```\n"
        )
        self.assertEqual(self._link_details(), [])

    def test_a_missing_target_is_reported(self) -> None:
        self._write_skill("[gone](modes/gone.md)\n")
        self.assertTrue(any("does not exist" in d for d in self._link_details()))

    def test_a_missing_anchor_is_reported(self) -> None:
        self._write_skill("[bad](modes/target.md#no-such-heading)\n")
        self.assertTrue(any("anchor" in d for d in self._link_details()))

    def test_a_link_that_leaves_the_folder_is_reported(self) -> None:
        (self.skill_dir.parent / "outside.md").write_text("# Outside\n", encoding="utf-8")
        self._write_skill("[out](../outside.md)\n")
        self.assertTrue(any("leaves the skill folder" in d for d in self._link_details()))

    def test_script_paths_must_exist_and_stay_inside(self) -> None:
        self._write_skill(
            "Run `python3 <skill-dir>/scripts/tool.py`, then `scripts/missing.py`, "
            "then `scripts/../../escape.py`, but not `apps/other/scripts/elsewhere.py`.\n"
        )
        details = [v.detail for v in coupling_rules.find_script_path_violations(self.skill_dir)]
        self.assertEqual(len(details), 2, details)
        self.assertTrue(any("scripts/missing.py" in d and "does not exist" in d for d in details))
        self.assertTrue(any("escape.py" in d and "leaves the skill folder" in d for d in details))

    def test_script_paths_inside_markdown_example_fences_are_skipped(self) -> None:
        self._write_skill(
            "````markdown\n**File: `scripts/db/example.ts`**\n\n```ts\nconst x = 1;\n```\n````\n\n"
            "```bash\npython3 scripts/missing.py\n```\n"
        )
        details = [v.detail for v in coupling_rules.find_script_path_violations(self.skill_dir)]
        self.assertEqual(len(details), 1, details)
        self.assertIn("scripts/missing.py", details[0])

    def test_frontmatter_is_read_and_a_missing_block_yields_nothing(self) -> None:
        self._write_skill("# Skill\n")
        fields = coupling_rules.read_frontmatter(self.skill_dir / "SKILL.md")
        self.assertEqual(fields, {"name": "review-prep", "description": "Use when testing."})
        (self.skill_dir / "SKILL.md").write_text("# No frontmatter\n", encoding="utf-8")
        self.assertEqual(coupling_rules.read_frontmatter(self.skill_dir / "SKILL.md"), {})

    def test_heading_slugs_follow_github_rules(self) -> None:
        self.assertEqual(coupling_rules.slugify_heading("Size a diagram by its shape, not by shrinking its type"), "size-a-diagram-by-its-shape-not-by-shrinking-its-type")
        self.assertEqual(coupling_rules.slugify_heading("save-artifact.py"), "save-artifactpy")
        self.assertEqual(coupling_rules.slugify_heading("The default reply is `Done.`"), "the-default-reply-is-done")


if __name__ == "__main__":
    unittest.main()
