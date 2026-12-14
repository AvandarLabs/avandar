#!/usr/bin/env python3
"""Tests for prepared-date.py. Run: python3 test_prepared_date.py"""

import importlib.util
import tempfile
import unittest
from datetime import date
from pathlib import Path

_spec = importlib.util.spec_from_file_location(
    "prepared_date", Path(__file__).resolve().parents[1] / "prepared-date.py"
)
prepared_date = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(prepared_date)


class RenderPreparedDate(unittest.TestCase):
    def test_writes_the_english_date_in_an_inline_small(self):
        self.assertEqual(
            prepared_date.render_prepared_date(date(2026, 12, 11)),
            "<small>Prepared December 11, 2026</small>",
        )

    def test_does_not_zero_pad_the_first_of_a_month(self):
        self.assertEqual(
            prepared_date.render_prepared_date(date(2026, 1, 1)),
            "<small>Prepared January 1, 2026</small>",
        )

    def test_the_line_is_a_single_line(self):
        self.assertNotIn("\n", prepared_date.render_prepared_date(date(2026, 12, 11)))


class UpdatePreparedDate(unittest.TestCase):
    def setUp(self):
        self._temp_dir = tempfile.TemporaryDirectory()
        self.draft = Path(self._temp_dir.name) / "walkthrough.md"

    def tearDown(self):
        self._temp_dir.cleanup()

    def test_rewrites_only_the_line_under_the_title(self):
        body = "Quoted: <small>Prepared March 3, 2025</small>\n"
        self.draft.write_text(f"# Title\n\n<small>Prepared March 3, 2025</small>\n\n{body}", encoding="utf-8")
        prepared_date.update_prepared_date(self.draft, date(2026, 12, 14))
        self.assertEqual(
            self.draft.read_text(encoding="utf-8"),
            f"# Title\n\n<small>Prepared December 14, 2026</small>\n\n{body}",
        )

    def test_refuses_a_draft_without_the_line_under_the_title(self):
        self.draft.write_text("# Title\n\nFirst paragraph.\n", encoding="utf-8")
        with self.assertRaises(prepared_date.MissingPreparedDateError):
            prepared_date.update_prepared_date(self.draft, date(2026, 12, 14))
        self.assertEqual(self.draft.read_text(encoding="utf-8"), "# Title\n\nFirst paragraph.\n")

    def test_update_flag_exits_one_without_the_line(self):
        self.draft.write_text("# Title\n", encoding="utf-8")
        self.assertEqual(prepared_date.main(["--update", str(self.draft)]), 1)


if __name__ == "__main__":
    unittest.main(verbosity=2)
