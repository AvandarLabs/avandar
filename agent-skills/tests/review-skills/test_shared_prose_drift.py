"""The three shared prose copies are byte-identical and link only to their own headings."""

from __future__ import annotations

import unittest

import coupling_rules
import sync_review_skills

SOURCE = coupling_rules.SKILLS_DIR / "review-prep" / "contracts" / "prose.md"


class SharedProseDriftTests(unittest.TestCase):
    """review-prep's prose.md is the source; the other two skills carry exact copies."""

    def test_every_skill_carries_the_review_prep_copy(self) -> None:
        self.assertTrue(SOURCE.is_file(), f"missing {SOURCE}")
        expected = SOURCE.read_bytes()
        for name in coupling_rules.SKILL_NAMES:
            with self.subTest(skill=name):
                copy = coupling_rules.SKILLS_DIR / name / "contracts" / "prose.md"
                self.assertTrue(copy.is_file(), f"missing {copy}. Run: {sync_review_skills.SYNC_COMMAND}")
                self.assertEqual(copy.read_bytes(), expected, f"{copy} drifted. Run: {sync_review_skills.SYNC_COMMAND}")

    def test_every_link_is_a_same_file_anchor_that_resolves(self) -> None:
        anchors = coupling_rules.heading_anchors(SOURCE)
        targets = [
            target
            for line in coupling_rules.strip_fenced_blocks(SOURCE.read_text(encoding="utf-8"))
            for target in coupling_rules.LINK_RE.findall(coupling_rules.CODE_SPAN_RE.sub("", line))
        ]
        self.assertTrue(targets, "the contents list should link to the file's own headings")
        for target in targets:
            with self.subTest(target=target):
                self.assertTrue(target.startswith("#"), f"{target} leaves the file")
                self.assertIn(target[1:], anchors)


if __name__ == "__main__":
    unittest.main()
