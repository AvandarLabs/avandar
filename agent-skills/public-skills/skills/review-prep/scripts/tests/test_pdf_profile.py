"""Tests for pdf_profile.py with temporary Git repositories."""

from __future__ import annotations

import json
import os
import stat
import subprocess
import tempfile
import unittest
from pathlib import Path

import pdf_profile

CLEAN_ENV = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}


class ProfileTestCase(unittest.TestCase):
    """A temporary Git repository with no user, global, or system Git config."""

    def setUp(self) -> None:
        self._temp_dir = tempfile.TemporaryDirectory()
        self.root = Path(self._temp_dir.name).resolve()
        self.repo = self.root / "repo"
        self.repo.mkdir()
        self.env = {**CLEAN_ENV, "HOME": str(self.root / "home"), "GIT_CONFIG_NOSYSTEM": "1", "GIT_CONFIG_GLOBAL": os.devnull}
        subprocess.run(["git", "init", "-q", "-b", "main"], cwd=self.repo, env=self.env, check=True)
        self.profile_dir = self.repo / ".ava-review"
        self.profile_path = self.profile_dir / "pdf-profile.json"

    def tearDown(self) -> None:
        self._temp_dir.cleanup()

    def write_profile(self, profile: object) -> Path:
        """Write a profile from a JSON value, or from raw text when given a string."""
        self.profile_dir.mkdir(exist_ok=True)
        text = profile if isinstance(profile, str) else json.dumps(profile)
        self.profile_path.write_text(text, encoding="utf-8")
        return self.profile_path

    def set_email(self, email: str) -> None:
        subprocess.run(["git", "config", "user.email", email], cwd=self.repo, env=self.env, check=True)


class LoadProfileTests(ProfileTestCase):
    def test_find_profile_returns_none_without_a_profile(self) -> None:
        self.assertIsNone(pdf_profile.find_profile(self.repo))

    def test_find_profile_returns_the_profile_path(self) -> None:
        path = self.write_profile({"version": 1})
        self.assertEqual(pdf_profile.find_profile(self.repo), path)

    def test_load_profile_returns_a_valid_envelope(self) -> None:
        profile = {"version": 1, "when": {"gitEmailDomain": ["example.com", "example.org"]}}
        self.assertEqual(pdf_profile.load_profile(self.write_profile(profile)), profile)

    def test_load_profile_rejects_each_bad_envelope(self) -> None:
        bad_envelopes: list[object] = [
            "not json",
            [1],
            {},
            {"version": 2},
            {"version": True},
            {"version": 1, "when": []},
            {"version": 1, "when": {"repoOwner": "example"}},
            {"version": 1, "when": {"gitEmailDomain": ""}},
            {"version": 1, "when": {"gitEmailDomain": []}},
            {"version": 1, "when": {"gitEmailDomain": ["example.com", 3]}},
            {"version": 1, "when": {"gitEmailDomain": "dev@example.com"}},
        ]
        for envelope in bad_envelopes:
            with self.subTest(envelope=envelope):
                with self.assertRaises(pdf_profile.ProfileError):
                    pdf_profile.load_profile(self.write_profile(envelope))

    def test_load_profile_leaves_the_body_unchecked(self) -> None:
        profile = {"version": 1, "header": "nonsense", "surprise": True}
        self.assertEqual(pdf_profile.load_profile(self.write_profile(profile)), profile)

    def test_a_profile_error_names_the_file_and_carries_a_remedy(self) -> None:
        path = self.write_profile({"version": 2})
        with self.assertRaises(pdf_profile.ProfileError) as raised:
            pdf_profile.load_profile(path)
        self.assertIn(str(path), str(raised.exception))
        self.assertIn(str(path), raised.exception.remedy)


class ApplicabilityTests(ProfileTestCase):
    def is_applicable(self, when: dict[str, object] | None) -> tuple[bool, str]:
        profile: dict[str, object] = {"version": 1} if when is None else {"version": 1, "when": when}
        return pdf_profile.is_profile_applicable(profile, self.repo, self.env)

    def test_a_profile_without_conditions_applies(self) -> None:
        self.assertTrue(self.is_applicable(None)[0])

    def test_a_matching_domain_applies_ignoring_case(self) -> None:
        self.set_email("Dev@Example.COM")
        self.assertTrue(self.is_applicable({"gitEmailDomain": "example.com"})[0])

    def test_any_domain_in_a_list_applies(self) -> None:
        self.set_email("dev@example.org")
        self.assertTrue(self.is_applicable({"gitEmailDomain": ["example.com", "example.org"]})[0])

    def test_another_domain_does_not_apply_and_says_why(self) -> None:
        self.set_email("dev@elsewhere.test")
        is_applicable, reason = self.is_applicable({"gitEmailDomain": "example.com"})
        self.assertFalse(is_applicable)
        self.assertIn("elsewhere.test", reason)

    def test_a_subdomain_does_not_apply(self) -> None:
        self.set_email("dev@mail.example.com")
        self.assertFalse(self.is_applicable({"gitEmailDomain": "example.com"})[0])

    def test_an_unset_email_does_not_apply(self) -> None:
        is_applicable, reason = self.is_applicable({"gitEmailDomain": "example.com"})
        self.assertFalse(is_applicable)
        self.assertIn("not set", reason)


class BuildConverterArgsTests(ProfileTestCase):
    def setUp(self) -> None:
        super().setUp()
        self.assets = self.profile_dir / "assets"
        self.assets.mkdir(parents=True)
        for name in ("header.png", "watermark.jpg"):
            (self.assets / name).write_bytes(b"image")

    def build(self, body: dict[str, object] | str, year: int = 2031) -> list[str]:
        """Load a profile from a body (or raw JSON text) and build its arguments."""
        profile = body if isinstance(body, str) else {"version": 1, **body}
        loaded = pdf_profile.load_profile(self.write_profile(profile))
        return pdf_profile.build_converter_args(loaded, self.profile_dir, year)

    def test_every_key_maps_to_its_converter_option_in_order(self) -> None:
        args = self.build(
            {
                "header": {"image": "assets/header.png", "x": 235.5, "y": 730, "width": 141, "opacity": 1},
                "watermark": {"image": "assets/watermark.jpg", "x": 72, "y": 72, "width": 318.75, "opacity": 0.5},
                "footer": {"template": "Example Inc | ${year}", "x": 77.25, "y": 20, "width": 440, "opacity": 1},
                "margins": {"left": 66, "right": 66, "top": 72, "bottom": 54},
                "callout": "**Copyright ${year} Example Inc.**",
            }
        )
        self.assertEqual(
            args,
            [
                f"--header={self.assets / 'header.png'}",
                "--header-x", "235.5", "--header-y", "730", "--header-width", "141", "--header-opacity", "1",
                f"--watermark={self.assets / 'watermark.jpg'}",
                "--watermark-x", "72", "--watermark-y", "72", "--watermark-width", "318.75", "--watermark-opacity", "0.5",
                "--footer=Example Inc | ${year}",
                "--footer-x", "77.25", "--footer-y", "20", "--footer-width", "440", "--footer-opacity", "1",
                "--margin-left", "66", "--margin-right", "66", "--margin-top", "72", "--margin-bottom", "54",
                "--copyright-callout=**Copyright 2031 Example Inc.**",
            ],
        )

    def test_optional_placement_keys_are_omitted(self) -> None:
        self.assertEqual(self.build({"header": {"image": "assets/header.png"}}), [f"--header={self.assets / 'header.png'}"])

    def test_a_whole_float_prints_without_a_fraction(self) -> None:
        self.assertEqual(self.build({"margins": {"left": 66.0}}), ["--margin-left", "66"])

    def test_an_empty_body_builds_no_arguments(self) -> None:
        self.assertEqual(self.build({}), [])

    def test_each_invalid_body_is_rejected(self) -> None:
        outside = self.repo / "outside.png"
        outside.write_bytes(b"image")
        (self.assets / "link.png").symlink_to(outside)
        (self.assets / "vector.svg").write_text("<svg/>", encoding="utf-8")
        bad_bodies: list[dict[str, object] | str] = [
            {"surprise": True},
            {"header": "assets/header.png"},
            {"header": {"image": "assets/header.png", "rotate": 3}},
            {"header": {"x": 1}},
            {"header": {"image": str(self.assets / "header.png")}},
            {"header": {"image": "../outside.png"}},
            {"header": {"image": "assets/link.png"}},
            {"header": {"image": "assets/vector.svg"}},
            {"header": {"image": "assets/missing.png"}},
            {"header": {"image": "assets/header.png", "x": -1}},
            {"watermark": {"image": "assets/watermark.jpg", "opacity": 1.5}},
            {"margins": {"left": True}},
            {"margins": {"left": "66"}},
            {"margins": {"middle": 1}},
            '{"version": 1, "margins": {"left": NaN}}',
            '{"version": 1, "margins": {"left": Infinity}}',
            {"footer": {"x": 1}},
            {"footer": {"template": "  "}},
            {"callout": ""},
            {"callout": 3},
        ]
        for body in bad_bodies:
            with self.subTest(body=body):
                with self.assertRaises(pdf_profile.ProfileError):
                    self.build(body)


if __name__ == "__main__":
    unittest.main()
