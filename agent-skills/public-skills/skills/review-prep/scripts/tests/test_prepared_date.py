#!/usr/bin/env python3
"""Tests for prepared-date.py. Run: python3 test_prepared_date.py"""

import importlib.util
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


if __name__ == "__main__":
    unittest.main(verbosity=2)
