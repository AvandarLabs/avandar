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

    def test_find_profile_rejects_a_directory_in_place_of_the_profile(self) -> None:
        self.profile_path.mkdir(parents=True)
        with self.assertRaises(pdf_profile.ProfileError):
            pdf_profile.find_profile(self.repo)

    def test_find_profile_rejects_a_broken_symlink_profile(self) -> None:
        self.profile_dir.mkdir()
        self.profile_path.symlink_to(self.profile_dir / "missing.json")
        with self.assertRaises(pdf_profile.ProfileError):
            pdf_profile.find_profile(self.repo)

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
            {"version": 1.0},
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

    def test_a_huge_integer_is_a_profile_error_or_a_loaded_envelope(self) -> None:
        # Recent Python releases cap integer digits, so json.loads may raise ValueError instead of returning.
        path = self.write_profile('{"version": 1, "x": ' + "9" * 5000 + "}")
        try:
            loaded = pdf_profile.load_profile(path)
        except pdf_profile.ProfileError as raised:
            self.assertIn(str(path), str(raised))
            self.assertIn(str(path), raised.remedy)
        else:
            self.assertEqual(loaded["version"], 1)

    def test_a_deeply_nested_profile_is_a_profile_error(self) -> None:
        # json.loads raises RecursionError, not ValueError, once nesting passes the recursion limit.
        nested_texts = [
            "[" * 200_000,
            '{"version": 1, "x": ' + "[" * 200_000 + "]" * 200_000 + "}",
        ]
        for text in nested_texts:
            with self.subTest(prefix=text[:24]):
                path = self.write_profile(text)
                with self.assertRaises(pdf_profile.ProfileError) as raised:
                    pdf_profile.load_profile(path)
                self.assertIn("cannot be read as JSON", str(raised.exception))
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

    def test_a_git_email_that_is_not_utf8_is_read_without_raising(self) -> None:
        subprocess.run(["git", "config", "user.email", b"dev@ex\xffample.com"], cwd=self.repo, env=self.env, check=True)
        self.assertTrue(pdf_profile.read_git_email(self.repo, self.env).startswith("dev@ex"))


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

    def test_header_text_maps_to_its_converter_option(self) -> None:
        self.assertEqual(
            self.build({"headerText": {"template": "pages ${pageNum} of ${totalPages}", "x": 66, "y": 746, "width": 480, "opacity": 1}}),
            [
                "--header-text=pages ${pageNum} of ${totalPages}",
                "--header-text-x", "66", "--header-text-y", "746", "--header-text-width", "480", "--header-text-opacity", "1",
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
        (self.assets / "loop-a.png").symlink_to("loop-b.png")
        (self.assets / "loop-b.png").symlink_to("loop-a.png")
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
            {"header": {"image": "assets/header\u0000.png"}},
            {"header": {"image": "\ud800.png"}},
            {"header": {"image": "assets/" + "a" * 300 + ".png"}},
            {"header": {"image": "assets/loop-a.png"}},
            {"header": {"image": "assets/header.png", "x": -1}},
            {"watermark": {"image": "assets/watermark.jpg", "opacity": 1.5}},
            {"margins": {"left": True}},
            {"margins": {"left": "66"}},
            {"margins": {"middle": 1}},
            '{"version": 1, "margins": {"left": NaN}}',
            '{"version": 1, "margins": {"left": Infinity}}',
            {"footer": {"x": 1}},
            {"footer": {"template": "  "}},
            {"footer": {"template": "Example Inc\u0000"}},
            {"footer": {"template": "Example Inc \ud800"}},
            {"headerText": {"x": 1}},
            {"headerText": {"template": "  "}},
            {"headerText": {"template": "pages ${pageNum}\u0000"}},
            {"callout": ""},
            {"callout": 3},
            {"callout": "**Copyright\u0000**"},
            {"callout": "**Copyright \ud800**"},
        ]
        for body in bad_bodies:
            with self.subTest(body=body):
                with self.assertRaises(pdf_profile.ProfileError):
                    self.build(body)


class ResolveProfileArgsTests(ProfileTestCase):
    def setUp(self) -> None:
        super().setUp()
        self.bin_dir = self.root / "bin"
        self.bin_dir.mkdir()

    def write_converter(self, version_output: str) -> str:
        """Write a fake converter that answers --version and return its path."""
        converter = self.bin_dir / "markdown-to-pdf"
        converter.write_text(f'#!/bin/sh\necho "{version_output}"\n', encoding="utf-8")
        converter.chmod(converter.stat().st_mode | stat.S_IXUSR)
        return str(converter)

    def resolve(self, directory: Path, version_output: str = "markdown-to-pdf 0.21.0") -> tuple[list[str], str]:
        return pdf_profile.resolve_profile_args(directory, self.write_converter(version_output), self.env, 2031)

    def test_supported_converter_versions_pass(self) -> None:
        for version_output in ("markdown-to-pdf 0.16.0", "markdown-to-pdf 0.21.0", "markdown-to-pdf 1.0.0"):
            with self.subTest(version_output=version_output):
                pdf_profile.check_converter_version(self.write_converter(version_output), self.env)

    def test_old_or_unreadable_converter_versions_fail(self) -> None:
        for version_output in ("markdown-to-pdf 0.15.9", "no version here"):
            with self.subTest(version_output=version_output):
                with self.assertRaises(pdf_profile.ProfileError) as raised:
                    pdf_profile.check_converter_version(self.write_converter(version_output), self.env)
                self.assertIn("0.16.0", str(raised.exception))

    def test_a_missing_converter_fails(self) -> None:
        with self.assertRaises(pdf_profile.ProfileError):
            pdf_profile.check_converter_version(str(self.bin_dir / "absent"), self.env)

    def test_a_converter_printing_non_utf8_bytes_still_passes(self) -> None:
        converter = self.bin_dir / "markdown-to-pdf"
        converter.write_text("#!/bin/sh\nprintf 'markdown-to-pdf 0.21.0 \\377\\n'\n", encoding="utf-8")
        converter.chmod(converter.stat().st_mode | stat.S_IXUSR)
        pdf_profile.check_converter_version(str(converter), self.env)

    def test_the_repository_root_is_found_from_a_subdirectory(self) -> None:
        nested = self.repo / "docs" / "deep"
        nested.mkdir(parents=True)
        self.assertEqual(pdf_profile.resolve_repository_root(nested, self.env), self.repo)

    def test_a_repository_name_ending_in_a_space_keeps_the_space(self) -> None:
        spaced_repo = self.root / "spaced repo "
        spaced_repo.mkdir()
        subprocess.run(["git", "init", "-q", "-b", "main"], cwd=spaced_repo, env=self.env, check=True)
        self.assertEqual(pdf_profile.resolve_repository_root(spaced_repo, self.env), spaced_repo)

    def test_there_is_no_repository_root_outside_a_repository(self) -> None:
        self.assertIsNone(pdf_profile.resolve_repository_root(self.root, self.env))

    def test_no_profile_gives_no_arguments_and_no_note(self) -> None:
        self.assertEqual(self.resolve(self.repo), ([], ""))

    def test_outside_a_repository_gives_no_arguments_and_no_note(self) -> None:
        self.assertEqual(self.resolve(self.root), ([], ""))

    def test_an_applicable_profile_gives_arguments_and_a_note(self) -> None:
        self.write_profile({"version": 1, "margins": {"left": 66}})
        args, note = self.resolve(self.repo)
        self.assertEqual(args, ["--margin-left", "66"])
        self.assertIn("Applying PDF profile", note)
        self.assertIn(str(self.profile_path), note)

    def test_a_failed_condition_skips_the_body_and_the_version_check(self) -> None:
        self.write_profile({"version": 1, "when": {"gitEmailDomain": "example.com"}, "surprise": True})
        self.set_email("dev@elsewhere.test")
        args, note = self.resolve(self.repo, "markdown-to-pdf 0.1.0")
        self.assertEqual(args, [])
        self.assertIn("skipped", note)

    def test_an_applicable_profile_needs_a_supported_converter(self) -> None:
        self.write_profile({"version": 1, "margins": {"left": 66}})
        with self.assertRaises(pdf_profile.ProfileError):
            self.resolve(self.repo, "markdown-to-pdf 0.15.9")

    def test_an_invalid_envelope_fails_even_when_it_would_not_apply(self) -> None:
        self.write_profile({"version": 2, "when": {"gitEmailDomain": "example.com"}})
        with self.assertRaises(pdf_profile.ProfileError):
            self.resolve(self.repo)


if __name__ == "__main__":
    unittest.main()
