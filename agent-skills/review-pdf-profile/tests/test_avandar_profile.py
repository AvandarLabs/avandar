"""This repository's own PDF profile is valid and matches the official template values."""

from __future__ import annotations

import importlib.util
import sys
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
PROFILE_DIR = REPO_ROOT / ".ava-review"
MODULE_PATH = REPO_ROOT / "agent-skills" / "public-skills" / "skills" / "review-prep" / "scripts" / "pdf_profile.py"


def _load_pdf_profile():
    spec = importlib.util.spec_from_file_location("pdf_profile", MODULE_PATH)
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


pdf_profile = _load_pdf_profile()


class AvandarProfileTests(unittest.TestCase):
    def setUp(self) -> None:
        self.profile = pdf_profile.load_profile(PROFILE_DIR / "pdf-profile.json")

    def test_it_applies_only_to_the_company_email_domain(self) -> None:
        self.assertEqual(self.profile["when"], {"gitEmailDomain": "avandarlabs.com"})

    def test_it_maps_to_the_official_template_arguments(self) -> None:
        assets = (PROFILE_DIR / "assets").resolve()
        args = pdf_profile.build_converter_args(self.profile, PROFILE_DIR, 2031)
        self.assertEqual(
            args[:-1],
            [
                f"--header={assets / 'header.png'}",
                "--header-x", "235.5", "--header-y", "730", "--header-width", "141", "--header-opacity", "1",
                '--header-text=${right}<font color="#94A4B8">pages ${pageNum} of ${totalPages}</font>',
                "--header-text-x", "66", "--header-text-y", "746", "--header-text-width", "480", "--header-text-opacity", "1",
                f"--watermark={assets / 'watermark.png'}",
                "--watermark-x", "72", "--watermark-y", "72", "--watermark-width", "318.75", "--watermark-opacity", "1",
                '--footer=${left}<font color="#94A4B8">Avandar Labs | Copyright © ${year}</font>${right}<font color="#94A4B8">${title}</font>',
                "--footer-x", "66", "--footer-y", "20", "--footer-width", "480", "--footer-opacity", "1",
                "--margin-left", "66", "--margin-right", "66", "--margin-top", "72", "--margin-bottom", "54",
            ],
        )

    def test_the_rights_notice_carries_the_current_year(self) -> None:
        callout = pdf_profile.build_converter_args(self.profile, PROFILE_DIR, 2031)[-1]
        self.assertTrue(callout.startswith("--copyright-callout=**Copyright © 2031 Avandar Labs. All rights reserved.**\n\n"))
        self.assertIn("All text and data mining rights are expressly reserved.", callout)
        self.assertNotIn("${year}", callout)


if __name__ == "__main__":
    unittest.main()
