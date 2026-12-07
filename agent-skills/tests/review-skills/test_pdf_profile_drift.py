"""The legacy skill carries a byte-identical copy of review-prep's pdf_profile.py."""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

import sync_review_skills

RELATIVE_PATH = sync_review_skills.PROFILE_MODULE_RELATIVE_PATH
SOURCE_SKILL = sync_review_skills.PROFILE_MODULE_SOURCE_SKILL
COPY_SKILL = sync_review_skills.PROFILE_MODULE_COPY_SKILL


class PdfProfileDriftTests(unittest.TestCase):
    def test_the_real_copy_matches_the_source(self) -> None:
        problems = sync_review_skills.compare_profile_module_copy(sync_review_skills.SKILLS_DIR)
        self.assertEqual(problems, [], f"pdf_profile.py drifted. Run: {sync_review_skills.SYNC_COMMAND}")


class PdfProfileDriftSelfTests(unittest.TestCase):
    """The comparison reports every kind of drift, so it cannot pass by matching nothing."""

    def setUp(self) -> None:
        self._temp_dir = tempfile.TemporaryDirectory()
        self.skills_dir = Path(self._temp_dir.name)
        self.source = self.skills_dir / SOURCE_SKILL / RELATIVE_PATH
        self.copy = self.skills_dir / COPY_SKILL / RELATIVE_PATH
        for path in (self.source, self.copy):
            path.parent.mkdir(parents=True)
            path.write_text("VALUE = 1\n", encoding="utf-8")

    def tearDown(self) -> None:
        self._temp_dir.cleanup()

    def problems(self) -> list[str]:
        return sync_review_skills.compare_profile_module_copy(self.skills_dir)

    def test_identical_copies_report_nothing(self) -> None:
        self.assertEqual(self.problems(), [])

    def test_a_changed_copy_is_reported(self) -> None:
        self.copy.write_text("VALUE = 2\n", encoding="utf-8")
        self.assertEqual(self.problems(), [f"changed {self.copy}"])

    def test_a_missing_copy_is_reported(self) -> None:
        self.copy.unlink()
        self.assertEqual(self.problems(), [f"missing {self.copy}"])

    def test_a_copy_without_a_source_is_reported(self) -> None:
        self.source.unlink()
        self.assertEqual(self.problems(), [f"extra {self.copy}"])

    def test_a_retired_legacy_skill_reports_nothing(self) -> None:
        self.copy.unlink()
        self.copy.parent.rmdir()
        (self.skills_dir / COPY_SKILL).rmdir()
        self.assertEqual(self.problems(), [])

    def test_sync_restores_a_changed_copy(self) -> None:
        self.copy.write_text("VALUE = 2\n", encoding="utf-8")
        self.assertEqual(sync_review_skills.sync_profile_module(self.skills_dir), [f"copied {self.copy}"])
        self.assertEqual(self.copy.read_bytes(), self.source.read_bytes())
        self.assertEqual(sync_review_skills.sync_profile_module(self.skills_dir), [])

    def test_find_drift_includes_the_profile_module(self) -> None:
        self.copy.write_text("VALUE = 2\n", encoding="utf-8")
        problems = sync_review_skills.find_drift(sync_review_skills.CANONICAL_TOOLS_DIR, self.skills_dir)
        self.assertIn(f"changed {self.copy}", problems)


if __name__ == "__main__":
    unittest.main()
