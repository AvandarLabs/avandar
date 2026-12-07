# Walkthrough PDF Profile Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The review skills format a walkthrough PDF from an optional, declarative profile committed in the repository, and this repository ships Avandar's profile plus a script that fans it out to the other AvandarLabs repositories.

**Architecture:** One standard-library module, `pdf_profile.py`, finds `<repo root>/.ava-review/pdf-profile.json`, validates it, evaluates its `when` condition against `git config user.email`, and returns extra `markdown-to-pdf` arguments. Both renderers (`review-prep` and legacy `diff-review`) call it and append the arguments. The canonical module lives in `review-prep`; the existing sync tool keeps a byte-identical copy in `diff-review`. Avandar's own profile lives at the repository root, outside the MIT `public-skills` package, and a fan-out script copies it to sibling repositories.

**Tech Stack:** Python 3.10+ standard library, `unittest`, `git`, `gh`, `markdown-to-pdf` 0.16.0+.

**Spec:** `docs/superpowers/specs/2026-12-07-review-pdf-profile-design.md`

---

## Ground rules for every task

- Work in the worktree `/Users/pablo/src/worktrees/avandar/feat/review-pdf-profile` on branch `feat/review-pdf-profile`. Do not push, merge, or open a pull request.
- Read the root `AGENTS.md` first. Before touching any script, read `.claude/skills/cli-command-conventions/SKILL.md` (fall back to `~/.claude/skills/cli-command-conventions/SKILL.md`).
- No em dashes in code, comments, docs, or commit messages. Functions stay at 45 lines or fewer.
- Nothing under `agent-skills/public-skills/` may name Avandar, its domain, or its artwork. Examples there use `example.com`.
- Files under `agent-skills/public-skills/skills/review-prep/` must not contain the substrings `difit`, `diff-review`, `review-critique`, `review-respond`, `review-protocol`, or `localhost`. The coupling tests reject them.
- Commit messages follow Conventional Commits. End each with your own `Co-Authored-By` trailer. Never use `--no-verify`. If the pre-commit hook reformats a file, stage the result and commit again.
- Path shorthand used below:
  - `PREP` = `agent-skills/public-skills/skills/review-prep`
  - `LEGACY` = `agent-skills/public-skills/skills/diff-review`

## File map

| File | Action | Responsibility |
| --- | --- | --- |
| `PREP/scripts/pdf_profile.py` | Create | Canonical profile module: find, load, condition, arguments, converter version |
| `PREP/scripts/tests/test_pdf_profile.py` | Create | Unit tests for the module |
| `PREP/scripts/render-pdf.py` | Modify | Append profile arguments to the converter call |
| `PREP/scripts/tests/test_render_pdf.py` | Modify | Renderer tests with a profile |
| `LEGACY/scripts/pdf_profile.py` | Create by sync | Byte-identical copy |
| `LEGACY/scripts/render-pdf.py` | Modify | Append profile arguments to the converter call |
| `LEGACY/scripts/test_render_pdf.py` | Modify | Renderer tests with a profile |
| `agent-skills/tests/review-skills/sync_review_skills.py` | Modify | Copy and drift-check the module |
| `agent-skills/tests/review-skills/test_pdf_profile_drift.py` | Create | Drift tests |
| `agent-skills/tests/review-skills/run-tests.sh` | Modify | Run the fan-out suite |
| `PREP/contracts/pdf-profile.md`, `LEGACY/contracts/pdf-profile.md` | Create | The profile contract |
| `PREP/SKILL.md`, `PREP/contracts/artifacts.md`, `LEGACY/SKILL.md`, `agent-skills/public-skills/README.md` | Modify | One-line pointers and the public description |
| `.ava-review/pdf-profile.json`, `.ava-review/assets/*.png`, `.ava-review/README.md` | Create | Avandar's profile, artwork, rights note |
| `agent-skills/review-pdf-profile/sync_review_pdf_profile.py` | Create | Fan-out script |
| `agent-skills/review-pdf-profile/tests/` | Create | Fan-out tests and the Avandar profile test |
| `package.json`, `agent-skills/README.md` | Modify | `review-profile:sync` script and its docs |

---

### Task 1: Profile envelope and conditions

**Files:**
- Create: `PREP/scripts/pdf_profile.py`
- Create: `PREP/scripts/tests/test_pdf_profile.py`

- [ ] **Step 1: Write the failing tests**

Create `PREP/scripts/tests/test_pdf_profile.py`:

```python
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


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd agent-skills/public-skills/skills/review-prep/scripts && python3 -m unittest tests.test_pdf_profile -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'pdf_profile'`

- [ ] **Step 3: Write the module**

Create `PREP/scripts/pdf_profile.py`:

```python
#!/usr/bin/env python3
"""Apply a repository's optional PDF profile to a walkthrough render.

A profile is the JSON file <repository root>/.ava-review/pdf-profile.json. It
is data only. It names images inside .ava-review/, a footer template, margins,
and a notice, and each key maps to one markdown-to-pdf option. A profile can
never name a command, pass a raw converter option, or read a file outside
.ava-review/.

Validation runs in two steps. load_profile checks the envelope: valid JSON, a
JSON object, the version, and the `when` block. build_converter_args checks
every other key, and runs only for a profile whose conditions pass.
"""

from __future__ import annotations

import json
import re
import subprocess
from collections.abc import Collection, Mapping
from pathlib import Path
from typing import Any

PROFILE_DIR_NAME = ".ava-review"
PROFILE_FILE_NAME = "pdf-profile.json"
SUPPORTED_VERSION = 1
MINIMUM_CONVERTER_VERSION = (0, 16, 0)
MAXIMUM_POINTS = 100_000
IMAGE_SUFFIXES = frozenset({".png", ".jpg", ".jpeg"})
PROFILE_KEYS = frozenset({"version", "when", "header", "watermark", "footer", "margins", "callout"})
WHEN_KEYS = frozenset({"gitEmailDomain"})
PLACEMENT_KEYS = ("x", "y", "width", "opacity")
MARGIN_KEYS = ("left", "right", "top", "bottom")
YEAR_TOKEN = "${year}"


class ProfileError(Exception):
    """An invalid profile or an unsupported converter, with a remedy."""

    def __init__(self, message: str, remedy: str) -> None:
        super().__init__(message)
        self.remedy = remedy


def _invalid(path: Path, problem: str) -> ProfileError:
    return ProfileError(f"Invalid PDF profile {path}: {problem}.", f"Fix {path} or remove it, then retry.")


def _reject_unknown_keys(value: Mapping[str, Any], allowed: Collection[str], label: str, path: Path) -> None:
    unknown = sorted(set(value) - set(allowed))
    if unknown:
        raise _invalid(path, f"{label} has unknown key(s) {', '.join(unknown)}")


def find_profile(repository_root: Path) -> Path | None:
    """Return the repository's profile path, or None when it has none."""
    path = repository_root / PROFILE_DIR_NAME / PROFILE_FILE_NAME
    return path if path.is_file() else None


def _validate_when(when: Any, path: Path) -> None:
    if not isinstance(when, dict):
        raise _invalid(path, '"when" must be a JSON object')
    _reject_unknown_keys(when, WHEN_KEYS, '"when"', path)
    if "gitEmailDomain" not in when:
        return
    value = when["gitEmailDomain"]
    domains = [value] if isinstance(value, str) else value
    is_valid = isinstance(domains, list) and bool(domains) and all(
        isinstance(domain, str) and domain.strip() and "@" not in domain for domain in domains
    )
    if not is_valid:
        raise _invalid(path, '"when.gitEmailDomain" must be a domain or a non-empty list of domains')


def load_profile(path: Path) -> dict[str, Any]:
    """Parse the profile and validate its envelope, leaving the body unchecked."""
    try:
        profile = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise _invalid(path, f"it cannot be read as JSON ({exc})") from exc
    if not isinstance(profile, dict):
        raise _invalid(path, "the top level must be a JSON object")
    version = profile.get("version")
    if isinstance(version, bool) or version != SUPPORTED_VERSION:
        raise _invalid(path, f'"version" must be {SUPPORTED_VERSION}')
    _validate_when(profile.get("when", {}), path)
    return profile


def read_git_email(repository_root: Path, env: Mapping[str, str]) -> str:
    """Return the repository's `git config user.email`, or "" when it is unset."""
    command = ["git", "-C", str(repository_root), "config", "user.email"]
    try:
        completed = subprocess.run(command, stdin=subprocess.DEVNULL, capture_output=True, text=True, env=dict(env), check=False)
    except OSError:
        return ""
    return completed.stdout.strip() if completed.returncode == 0 else ""


def is_profile_applicable(profile: Mapping[str, Any], repository_root: Path, env: Mapping[str, str]) -> tuple[bool, str]:
    """Evaluate the profile's `when` block and return the result with its reason."""
    when = profile.get("when", {})
    if "gitEmailDomain" not in when:
        return True, "the profile has no conditions"
    value = when["gitEmailDomain"]
    domains = {domain.strip().casefold() for domain in ([value] if isinstance(value, str) else value)}
    email = read_git_email(repository_root, env)
    if "@" not in email:
        return False, "git config user.email is not set"
    domain = email.rsplit("@", 1)[1].casefold()
    if domain in domains:
        return True, f"the Git email domain is {domain}"
    return False, f"the Git email domain {domain} is not listed in when.gitEmailDomain"
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd agent-skills/public-skills/skills/review-prep/scripts && python3 -m unittest tests.test_pdf_profile -v`
Expected: PASS, 12 tests

- [ ] **Step 5: Commit**

```bash
git add agent-skills/public-skills/skills/review-prep/scripts/pdf_profile.py agent-skills/public-skills/skills/review-prep/scripts/tests/test_pdf_profile.py
git commit -m "feat(review-skills): load a PDF profile and evaluate its conditions"
```

---

### Task 2: Profile body to converter arguments

**Files:**
- Modify: `PREP/scripts/pdf_profile.py`
- Modify: `PREP/scripts/tests/test_pdf_profile.py`

Free-text and path values are passed in the `--option=value` form, so a value that starts with a hyphen can never be read as another option. Numbers are passed as a separate argument.

- [ ] **Step 1: Write the failing tests**

In `PREP/scripts/tests/test_pdf_profile.py`, add this class above the `if __name__ == "__main__":` block:

```python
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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd agent-skills/public-skills/skills/review-prep/scripts && python3 -m unittest tests.test_pdf_profile.BuildConverterArgsTests -v`
Expected: FAIL with `AttributeError: module 'pdf_profile' has no attribute 'build_converter_args'`

- [ ] **Step 3: Implement the body validation**

Append to `PREP/scripts/pdf_profile.py`:

```python
def _section(value: Any, name: str, allowed: Collection[str], path: Path) -> dict[str, Any]:
    if not isinstance(value, dict):
        raise _invalid(path, f'"{name}" must be a JSON object')
    _reject_unknown_keys(value, allowed, f'"{name}"', path)
    return value


def _number(value: Any, label: str, path: Path, maximum: int = MAXIMUM_POINTS) -> str:
    """Return a validated number as converter text. NaN and infinities fail the range check."""
    is_number = isinstance(value, (int, float)) and not isinstance(value, bool)
    if not is_number or not 0 <= value <= maximum:
        raise _invalid(path, f"{label} must be a number between 0 and {maximum}")
    return str(int(value)) if float(value).is_integer() else str(value)


def _placement_args(option: str, section: Mapping[str, Any], path: Path) -> list[str]:
    args: list[str] = []
    for key in PLACEMENT_KEYS:
        if key in section:
            maximum = 1 if key == "opacity" else MAXIMUM_POINTS
            args += [f"--{option}-{key}", _number(section[key], f'"{option}.{key}"', path, maximum)]
    return args


def _resolve_image(value: Any, name: str, profile_dir: Path) -> Path:
    """Return the image's real path, which must be an image file inside the profile directory."""
    path = profile_dir / PROFILE_FILE_NAME
    if not isinstance(value, str) or not value or Path(value).is_absolute():
        raise _invalid(path, f'"{name}.image" must be a relative path inside {PROFILE_DIR_NAME}/')
    image = (profile_dir / value).resolve()
    is_inside = image.is_relative_to(profile_dir.resolve())
    if not is_inside or image.suffix.lower() not in IMAGE_SUFFIXES or not image.is_file():
        raise _invalid(path, f'"{name}.image" must name a .png, .jpg, or .jpeg file inside {PROFILE_DIR_NAME}/')
    return image


def _image_args(name: str, value: Any, profile_dir: Path) -> list[str]:
    path = profile_dir / PROFILE_FILE_NAME
    section = _section(value, name, ("image", *PLACEMENT_KEYS), path)
    image = _resolve_image(section.get("image"), name, profile_dir)
    return [f"--{name}={image}", *_placement_args(name, section, path)]


def _footer_args(value: Any, path: Path) -> list[str]:
    section = _section(value, "footer", ("template", *PLACEMENT_KEYS), path)
    template = section.get("template")
    if not isinstance(template, str) or not template.strip():
        raise _invalid(path, '"footer.template" must be non-empty text')
    return [f"--footer={template}", *_placement_args("footer", section, path)]


def _margin_args(value: Any, path: Path) -> list[str]:
    section = _section(value, "margins", MARGIN_KEYS, path)
    args: list[str] = []
    for key in MARGIN_KEYS:
        if key in section:
            args += [f"--margin-{key}", _number(section[key], f'"margins.{key}"', path)]
    return args


def _callout_arg(value: Any, year: int, path: Path) -> str:
    if not isinstance(value, str) or not value.strip():
        raise _invalid(path, '"callout" must be non-empty text')
    return "--copyright-callout=" + value.replace(YEAR_TOKEN, str(year))


def build_converter_args(profile: Mapping[str, Any], profile_dir: Path, year: int) -> list[str]:
    """Validate the profile body and return its extra markdown-to-pdf arguments."""
    path = profile_dir / PROFILE_FILE_NAME
    _reject_unknown_keys(profile, PROFILE_KEYS, "the profile", path)
    args: list[str] = []
    for name in ("header", "watermark"):
        if name in profile:
            args += _image_args(name, profile[name], profile_dir)
    if "footer" in profile:
        args += _footer_args(profile["footer"], path)
    if "margins" in profile:
        args += _margin_args(profile["margins"], path)
    if "callout" in profile:
        args.append(_callout_arg(profile["callout"], year, path))
    return args
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd agent-skills/public-skills/skills/review-prep/scripts && python3 -m unittest tests.test_pdf_profile -v`
Expected: PASS, 17 tests

- [ ] **Step 5: Commit**

```bash
git add agent-skills/public-skills/skills/review-prep/scripts/pdf_profile.py agent-skills/public-skills/skills/review-prep/scripts/tests/test_pdf_profile.py
git commit -m "feat(review-skills): map a PDF profile body to converter arguments"
```

---

### Task 3: Converter version check and the one-call entry point

**Files:**
- Modify: `PREP/scripts/pdf_profile.py`
- Modify: `PREP/scripts/tests/test_pdf_profile.py`

- [ ] **Step 1: Write the failing tests**

In `PREP/scripts/tests/test_pdf_profile.py`, add above the `if __name__ == "__main__":` block:

```python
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

    def test_the_repository_root_is_found_from_a_subdirectory(self) -> None:
        nested = self.repo / "docs" / "deep"
        nested.mkdir(parents=True)
        self.assertEqual(pdf_profile.resolve_repository_root(nested, self.env), self.repo)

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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd agent-skills/public-skills/skills/review-prep/scripts && python3 -m unittest tests.test_pdf_profile.ResolveProfileArgsTests -v`
Expected: FAIL with `AttributeError: module 'pdf_profile' has no attribute 'resolve_profile_args'` (and `check_converter_version`, `resolve_repository_root`)

- [ ] **Step 3: Implement**

Append to `PREP/scripts/pdf_profile.py`:

```python
def check_converter_version(converter: str, env: Mapping[str, str]) -> None:
    """Raise ProfileError unless the converter is new enough for profile options."""
    required = ".".join(str(part) for part in MINIMUM_CONVERTER_VERSION)
    remedy = "Update markdown-to-pdf, confirm `markdown-to-pdf --version`, and retry."
    try:
        completed = subprocess.run([converter, "--version"], stdin=subprocess.DEVNULL, capture_output=True, text=True, env=dict(env), check=False)
    except OSError as exc:
        raise ProfileError(f"The PDF profile needs markdown-to-pdf {required} or later, and its version cannot be read ({exc}).", remedy) from exc
    match = re.search(r"(\d+)\.(\d+)\.(\d+)", completed.stdout + completed.stderr)
    if match is None or tuple(int(part) for part in match.groups()) < MINIMUM_CONVERTER_VERSION:
        found = match.group(0) if match else "an unknown version"
        raise ProfileError(f"The PDF profile needs markdown-to-pdf {required} or later, found {found}.", remedy)


def resolve_repository_root(directory: Path, env: Mapping[str, str]) -> Path | None:
    """Return the Git work tree root that contains directory, or None outside a repository."""
    command = ["git", "-C", str(directory), "rev-parse", "--show-toplevel"]
    try:
        completed = subprocess.run(command, stdin=subprocess.DEVNULL, capture_output=True, text=True, env=dict(env), check=False)
    except OSError:
        return None
    root = completed.stdout.strip()
    return Path(root) if completed.returncode == 0 and root else None


def resolve_profile_args(directory: Path, converter: str, env: Mapping[str, str], year: int) -> tuple[list[str], str]:
    """Return the extra converter arguments for directory's repository and a status note.

    The note is "" when the repository has no profile. A profile whose
    conditions fail gives no arguments and a note saying why. Raises
    ProfileError for an invalid profile or a converter too old to apply one.
    """
    root = resolve_repository_root(directory, env)
    path = find_profile(root) if root is not None else None
    if root is None or path is None:
        return [], ""
    profile = load_profile(path)
    is_applicable, reason = is_profile_applicable(profile, root, env)
    if not is_applicable:
        return [], f"PDF profile {path} skipped: {reason}."
    check_converter_version(converter, env)
    return build_converter_args(profile, path.parent, year), f"Applying PDF profile {path}."
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd agent-skills/public-skills/skills/review-prep/scripts && python3 -m unittest tests.test_pdf_profile -v`
Expected: PASS, 28 tests

- [ ] **Step 5: Commit**

```bash
git add agent-skills/public-skills/skills/review-prep/scripts/pdf_profile.py agent-skills/public-skills/skills/review-prep/scripts/tests/test_pdf_profile.py
git commit -m "feat(review-skills): resolve PDF profile arguments for a repository"
```

---

### Task 4: `review-prep` renderer applies the profile

**Files:**
- Modify: `PREP/scripts/render-pdf.py`
- Modify: `PREP/scripts/tests/test_render_pdf.py`

- [ ] **Step 1: Write the failing tests**

In `PREP/scripts/tests/test_render_pdf.py`:

Add `from datetime import date` to the imports. Add this constant below `FAILING_CONVERTER`:

```python
PROFILE_CONVERTER = """#!/bin/sh
set -eu
if [ "${{1:-}}" = "--version" ]; then
  echo "markdown-to-pdf {version}"
  exit 0
fi
printf '%s\\n' "$*" >> "{log}"
out=""
while [ $# -gt 0 ]; do
  case "$1" in
    --out) out="$2"; shift 2 ;;
    *) shift ;;
  esac
done
printf '%%PDF-1.4\\n' > "$out"
"""
```

Add these methods to the existing `RenderPdfTests` class:

```python
    def install_profile_converter(self, version: str = "0.21.0") -> None:
        _write_executable(self.bin_dir / "markdown-to-pdf", PROFILE_CONVERTER.format(log=self.log, version=version))

    def write_profile(self, profile: dict[str, object], email: str = "dev@example.com") -> Path:
        """Commit nothing: write a profile into the working tree and set the Git email."""
        assets = self.repo / ".ava-review" / "assets"
        assets.mkdir(parents=True, exist_ok=True)
        (assets / "header.png").write_bytes(b"image")
        (self.repo / ".ava-review" / "pdf-profile.json").write_text(json.dumps(profile), encoding="utf-8")
        subprocess.run(["git", "config", "user.email", email], cwd=self.repo, env=CLEAN_ENV, check=True)
        return assets.resolve()

    def test_no_profile_never_asks_the_converter_for_its_version(self) -> None:
        self.write_walkthrough()
        code, _, stderr = self.run_render()
        self.assertEqual(code, 0)
        logged = self.log.read_text(encoding="utf-8").splitlines()
        self.assertEqual(len(logged), 1)
        self.assertTrue(logged[0].endswith("--compact"))
        self.assertNotIn("PDF profile", stderr)

    def test_an_applicable_profile_appends_its_arguments(self) -> None:
        self.write_walkthrough()
        self.install_profile_converter()
        assets = self.write_profile(
            {
                "version": 1,
                "when": {"gitEmailDomain": "example.com"},
                "header": {"image": "assets/header.png", "width": 141},
                "callout": "Notice ${year}",
            }
        )
        code, _, stderr = self.run_render()
        self.assertEqual(code, 0)
        logged = self.log.read_text(encoding="utf-8").strip()
        expected = f"--compact --header={assets / 'header.png'} --header-width 141 --copyright-callout=Notice {date.today().year}"
        self.assertTrue(logged.endswith(expected), logged)
        self.assertIn("Applying PDF profile", stderr)

    def test_a_failed_condition_renders_the_plain_pdf(self) -> None:
        self.write_walkthrough()
        self.install_profile_converter()
        self.write_profile({"version": 1, "when": {"gitEmailDomain": "example.com"}, "margins": {"left": 66}}, email="dev@elsewhere.test")
        code, _, stderr = self.run_render()
        self.assertEqual(code, 0)
        self.assertTrue(self.log.read_text(encoding="utf-8").strip().endswith("--compact"))
        self.assertIn("skipped", stderr)

    def test_an_invalid_profile_fails_and_keeps_the_existing_pdf(self) -> None:
        self.write_walkthrough()
        self.install_profile_converter()
        self.assertEqual(self.run_render()[0], 0)
        before = self.pdf.read_bytes()
        self.pdf.write_bytes(before + b"previous render\n")
        self.write_profile({"version": 1, "header": {"image": "../outside.png"}})
        code, stdout, stderr = self.run_render()
        self.assertEqual((code, stdout), (1, ""))
        self.assertIn("Invalid PDF profile", stderr)
        self.assertEqual(self.pdf.read_bytes(), before + b"previous render\n")

    def test_an_old_converter_fails_when_a_profile_applies(self) -> None:
        self.write_walkthrough()
        self.install_profile_converter(version="0.15.9")
        self.write_profile({"version": 1, "margins": {"left": 66}})
        code, _, stderr = self.run_render()
        self.assertEqual(code, 1)
        self.assertIn("0.16.0", stderr)
        self.assertFalse(self.pdf.parent.exists())
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd agent-skills/public-skills/skills/review-prep/scripts && python3 -m unittest tests.test_render_pdf -v`
Expected: the four profile tests FAIL (the rendered arguments end at `--compact` and no profile lines appear). `test_no_profile_never_asks_the_converter_for_its_version` and every earlier test PASS.

- [ ] **Step 3: Implement**

In `PREP/scripts/render-pdf.py`:

Add `from datetime import date` to the standard-library imports, and add this import below the existing `from artifact_io import ...` line:

```python
import pdf_profile
```

Replace the `run_converter` signature and its `subprocess.run` command list so the function accepts and appends the extra arguments:

```python
def run_converter(converter: str, markdown: Path, target: Path, env: Mapping[str, str], extra_args: Sequence[str] = ()) -> None:
    """Render into a staging directory inside pdfs/ and atomically replace target."""
    with tempfile.TemporaryDirectory(dir=target.parent, prefix=".tmp-pdf-") as staging_dir:
        staged = Path(staging_dir) / target.name
        completed = subprocess.run(
            [converter, str(markdown), "--out", str(staged), "--compact", *extra_args],
```

Leave the rest of `run_converter` unchanged. Add this function above `render`:

```python
def resolve_profile_args(repo: str | None, converter: str, env: Mapping[str, str], stderr: TextIO) -> list[str]:
    """Return the converter arguments from the repository's PDF profile, when one applies."""
    directory = Path(repo) if repo else Path.cwd()
    try:
        args, note = pdf_profile.resolve_profile_args(directory, converter, env, date.today().year)
    except pdf_profile.ProfileError as exc:
        raise RenderError(str(exc), exc.remedy) from exc
    if note:
        stderr.write(f"{note}\n")
    return args
```

In `render`, resolve the profile before the `pdfs/` directory is created, and pass the arguments on. The block that starts at `if not markdown.is_file():` becomes:

```python
    if not markdown.is_file():
        raise RenderError(f"No walkthrough.md in {paths['reviewDir']}.", "Save the walkthrough with save-artifact.py walkthrough.md first, then retry.")
    profile_args = resolve_profile_args(repo, converter, env, stderr)
    pdfs_dir = markdown.parent / "pdfs"
```

and the converter call becomes:

```python
        run_converter(converter, markdown, target, env, profile_args)
```

In the module docstring, replace the sentence fragment `with markdown-to-pdf --compact. It renders` with:

```text
with markdown-to-pdf --compact, plus the options from the repository's PDF
profile (.ava-review/pdf-profile.json) when one exists and applies. It renders
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd agent-skills/public-skills/skills/review-prep/scripts && python3 -m unittest discover -s tests -t .`
Expected: PASS for the whole `review-prep` script suite

- [ ] **Step 5: Commit**

```bash
git add agent-skills/public-skills/skills/review-prep/scripts/render-pdf.py agent-skills/public-skills/skills/review-prep/scripts/tests/test_render_pdf.py
git commit -m "feat(review-prep): apply the repository PDF profile when rendering"
```

---

### Task 5: Keep a byte-identical module copy in `diff-review`

**Files:**
- Modify: `agent-skills/tests/review-skills/sync_review_skills.py`
- Create: `agent-skills/tests/review-skills/test_pdf_profile_drift.py`
- Create by sync: `LEGACY/scripts/pdf_profile.py`

- [ ] **Step 1: Write the failing tests**

Create `agent-skills/tests/review-skills/test_pdf_profile_drift.py`:

```python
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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `python3 -m unittest discover -s agent-skills/tests/review-skills -p 'test_pdf_profile_drift.py' -v`
Expected: ERROR with `AttributeError: module 'sync_review_skills' has no attribute 'PROFILE_MODULE_RELATIVE_PATH'`

- [ ] **Step 3: Implement in the sync tool**

In `agent-skills/tests/review-skills/sync_review_skills.py`:

Replace the first paragraph of the module docstring's body (the lines from `Copies the canonical review store helper` through `into the other two skills.`) with:

```text
Copies the canonical review store helper (review_store.py and every *.py file
under review_store_lib/) from agent-skills/public-skills/review-protocol/tools/
into each skill's scripts/ folder, preserving file modes and deleting vendored
helper files that no longer exist upstream. Also copies review-prep's
contracts/prose.md, the shared prose rules, into the other two skills, and
review-prep's scripts/pdf_profile.py into the legacy diff-review skill while
that skill still exists.
```

Add these constants below `PROSE_RELATIVE_PATH`:

```python
PROFILE_MODULE_SOURCE_SKILL = "review-prep"
PROFILE_MODULE_COPY_SKILL = "diff-review"
PROFILE_MODULE_RELATIVE_PATH = Path("scripts") / "pdf_profile.py"
```

Add these functions above `find_drift`:

```python
def compare_profile_module_copy(skills_dir: Path) -> list[str]:
    """Describe how the legacy skill's pdf_profile.py differs from review-prep's."""
    source = skills_dir / PROFILE_MODULE_SOURCE_SKILL / PROFILE_MODULE_RELATIVE_PATH
    copy_skill = skills_dir / PROFILE_MODULE_COPY_SKILL
    copy = copy_skill / PROFILE_MODULE_RELATIVE_PATH
    if not source.is_file():
        return [f"extra {copy}"] if copy.exists() or copy.is_symlink() else []
    if not copy_skill.is_dir():
        return []
    if copy.is_symlink() or not copy.is_file():
        return [f"missing {copy}"]
    return [] if copy.read_bytes() == source.read_bytes() else [f"changed {copy}"]


def sync_profile_module(skills_dir: Path) -> list[str]:
    """Copy review-prep's pdf_profile.py into the legacy skill, or delete an orphan copy."""
    if not compare_profile_module_copy(skills_dir):
        return []
    source = skills_dir / PROFILE_MODULE_SOURCE_SKILL / PROFILE_MODULE_RELATIVE_PATH
    copy = skills_dir / PROFILE_MODULE_COPY_SKILL / PROFILE_MODULE_RELATIVE_PATH
    if copy.is_symlink() or not source.is_file():
        copy.unlink()
    if not source.is_file():
        return [f"deleted {copy}"]
    copy.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, copy)
    shutil.copymode(source, copy)
    return [f"copied {copy}"]
```

Change the last line of `find_drift` to:

```python
    return problems + compare_prose_copies(skills_dir) + compare_profile_module_copy(skills_dir)
```

In `main`, add one line after `actions += sync_prose(skills_dir)`:

```python
    actions += sync_profile_module(skills_dir)
```

- [ ] **Step 4: Run the tests to see the real copy is still missing**

Run: `python3 -m unittest discover -s agent-skills/tests/review-skills -p 'test_pdf_profile_drift.py' -v`
Expected: the self tests PASS. `test_the_real_copy_matches_the_source` FAILS with `missing .../diff-review/scripts/pdf_profile.py`.

- [ ] **Step 5: Create the copy with the sync tool**

Run: `python3 agent-skills/tests/review-skills/sync_review_skills.py`
Expected: stderr lists `copied .../diff-review/scripts/pdf_profile.py` and ends with `✅ Synced with 1 change(s).`

- [ ] **Step 6: Run the cross-folder suite**

Run: `python3 -m unittest discover -s agent-skills/tests/review-skills -p 'test_*.py'`
Expected: PASS for every test, including the existing drift, coupling, self-containment, and wiring tests

- [ ] **Step 7: Commit**

```bash
git add agent-skills/tests/review-skills/sync_review_skills.py agent-skills/tests/review-skills/test_pdf_profile_drift.py agent-skills/public-skills/skills/diff-review/scripts/pdf_profile.py
git commit -m "feat(review-skills): vendor the PDF profile module into diff-review"
```

---

### Task 6: `diff-review` renderer applies the profile

**Files:**
- Modify: `LEGACY/scripts/render-pdf.py`
- Modify: `LEGACY/scripts/test_render_pdf.py`

- [ ] **Step 1: Write the failing tests**

In `LEGACY/scripts/test_render_pdf.py`, add `import json`, `import shutil`, `import subprocess`, and `from datetime import date` to the imports. Add this class above the `if __name__ == "__main__":` block:

```python
PROFILE_CONVERTER = """#!/bin/sh
set -eu
if [ "${{1:-}}" = "--version" ]; then
  echo "markdown-to-pdf {version}"
  exit 0
fi
printf '%s\\n' "$*" >> "{log}"
out=""
while [ $# -gt 0 ]; do
  case "$1" in
    --out) out="$2"; shift 2 ;;
    *) shift ;;
  esac
done
printf '%%PDF-1.4\\n' > "$out"
"""


class PdfProfileTests(unittest.TestCase):
    """render-pdf.py applies the repository's PDF profile when one exists and applies."""

    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.root = Path(self.temp_dir.name).resolve()
        self.repo = self.root / "repo"
        (self.repo / ".difit").mkdir(parents=True)
        self.bin_dir = self.root / "bin"
        self.bin_dir.mkdir()
        self.log = self.root / "invocations.log"
        git_dir = str(Path(shutil.which("git") or "/usr/bin/git").parent)
        self.env = {
            "PATH": f"{self.bin_dir}:{git_dir}:/usr/bin:/bin",
            "HOME": str(self.root / "home"),
            "GIT_CONFIG_NOSYSTEM": "1",
            "GIT_CONFIG_GLOBAL": os.devnull,
        }
        subprocess.run(["git", "init", "-q", "-b", "main"], cwd=self.repo, env=self.env, check=True)
        self.markdown = self.repo / ".difit" / "feat-a-difit-at-main-walkthrough.md"
        self.markdown.write_text("# Walkthrough\n\nBody.\n", encoding="utf-8")
        self.pdf = self.repo / ".difit" / "pdfs" / "feat-a-difit-at-main-walkthrough.pdf"
        self.install_converter()

    def tearDown(self):
        self.temp_dir.cleanup()

    def install_converter(self, version="0.21.0"):
        _write_executable(self.bin_dir, "markdown-to-pdf", PROFILE_CONVERTER.format(log=self.log, version=version))

    def write_profile(self, profile, email="dev@example.com"):
        assets = self.repo / ".ava-review" / "assets"
        assets.mkdir(parents=True, exist_ok=True)
        (assets / "header.png").write_bytes(b"image")
        (self.repo / ".ava-review" / "pdf-profile.json").write_text(json.dumps(profile), encoding="utf-8")
        subprocess.run(["git", "config", "user.email", email], cwd=self.repo, env=self.env, check=True)
        return assets

    def run_render(self):
        stdout, stderr = io.StringIO(), io.StringIO()
        code = render_pdf.main(["render-pdf.py", str(self.markdown)], stdin=io.StringIO(), stdout=stdout, stderr=stderr, env=self.env)
        return code, stdout.getvalue(), stderr.getvalue()

    def test_no_profile_renders_with_only_compact(self):
        code, _, stderr = self.run_render()
        self.assertEqual(code, 0)
        logged = self.log.read_text(encoding="utf-8").splitlines()
        self.assertEqual(len(logged), 1)
        self.assertTrue(logged[0].endswith("--compact"))
        self.assertNotIn("PDF profile", stderr)

    def test_an_applicable_profile_appends_its_arguments(self):
        assets = self.write_profile(
            {
                "version": 1,
                "when": {"gitEmailDomain": "example.com"},
                "header": {"image": "assets/header.png", "width": 141},
                "callout": "Notice ${year}",
            }
        )
        code, _, stderr = self.run_render()
        self.assertEqual(code, 0)
        logged = self.log.read_text(encoding="utf-8").strip()
        expected = f"--compact --header={assets / 'header.png'} --header-width 141 --copyright-callout=Notice {date.today().year}"
        self.assertTrue(logged.endswith(expected), logged)
        self.assertIn("Applying PDF profile", stderr)

    def test_a_failed_condition_renders_the_plain_pdf(self):
        self.write_profile({"version": 1, "when": {"gitEmailDomain": "example.com"}, "margins": {"left": 66}}, email="dev@elsewhere.test")
        code, _, stderr = self.run_render()
        self.assertEqual(code, 0)
        self.assertTrue(self.log.read_text(encoding="utf-8").strip().endswith("--compact"))
        self.assertIn("skipped", stderr)

    def test_an_invalid_profile_fails_and_keeps_the_existing_pdf(self):
        self.assertEqual(self.run_render()[0], 0)
        self.pdf.write_bytes(b"previous render\n")
        self.write_profile({"version": 1, "header": {"image": "../outside.png"}})
        code, stdout, stderr = self.run_render()
        self.assertEqual((code, stdout), (1, ""))
        self.assertIn("Invalid PDF profile", stderr)
        self.assertEqual(self.pdf.read_bytes(), b"previous render\n")

    def test_an_old_converter_fails_when_a_profile_applies(self):
        self.install_converter(version="0.15.9")
        self.write_profile({"version": 1, "margins": {"left": 66}})
        code, _, stderr = self.run_render()
        self.assertEqual(code, 1)
        self.assertIn("0.16.0", stderr)
        self.assertFalse(self.pdf.exists())
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `python3 agent-skills/public-skills/skills/diff-review/scripts/test_render_pdf.py`
Expected: `test_no_profile_renders_with_only_compact` and every earlier test PASS. The other four `PdfProfileTests` FAIL (arguments end at `--compact`, exit codes are 0).

- [ ] **Step 3: Implement**

In `LEGACY/scripts/render-pdf.py`:

Change the module docstring to:

```python
"""Render a Markdown artifact to a co-located pdfs/ subdirectory with --compact.

When the repository that holds the Markdown file has a PDF profile at
.ava-review/pdf-profile.json and its conditions pass, the profile's options
are added to the converter call.
"""
```

Change `from collections.abc import Callable, Mapping` to `from collections.abc import Callable, Mapping, Sequence`, add `from datetime import date` to the imports, and add this block directly after the import block (above `PROGRAM_NAME`):

```python
sys.path.insert(0, str(Path(__file__).resolve().parent))

import pdf_profile  # noqa: E402
```

Change `run_converter` to accept and append the extra arguments. Its signature and command list become:

```python
def run_converter(
    converter_bin: str,
    markdown_path: Path,
    target_pdf: Path,
    env: Mapping[str, str],
    extra_args: Sequence[str] = (),
) -> tuple[bool, str]:
```

```python
                [converter_bin, str(markdown_path), "--out", str(staged_pdf), "--compact", *extra_args],
```

Add these two functions above `execute_render`:

```python
def resolve_profile_args(
    markdown_path: Path,
    converter_bin: str,
    env: Mapping[str, str],
    stderr: TextIO,
    theme: Theme,
) -> list[str] | None:
    """Return the repository PDF profile's converter arguments, or None after reporting an invalid profile."""
    try:
        args, note = pdf_profile.resolve_profile_args(markdown_path.resolve().parent, converter_bin, env, date.today().year)
    except pdf_profile.ProfileError as exc:
        emit_error(stderr, theme, str(exc), exc.remedy)
        return None
    if note:
        stderr.write(f"{theme.muted(note)}\n")
        stderr.flush()
    return args


def report_render_result(
    did_succeed: bool,
    failure_details: str,
    markdown_path: Path,
    target_pdf: Path,
    stdout: TextIO,
    stderr: TextIO,
    theme: Theme,
) -> int:
    """Report a finished render and return its exit code."""
    if not did_succeed:
        emit_error(
            stderr,
            theme,
            f"Failed to render '{markdown_path}': {failure_details}",
            f"Fix the Markdown or Mermaid syntax in '{markdown_path}' and re-run python3 scripts/{PROGRAM_NAME} {markdown_path}",
        )
        return 1
    stderr.write(f"{theme.success(f'✅ Wrote {target_pdf}')}\n")
    stderr.flush()
    stdout.write(f"{target_pdf}\n")
    stdout.flush()
    return 0
```

In `execute_render`, keep everything through the `converter_bin is None` block. Replace the rest of the function body (from the `stderr.write(` call that prints `⏳ Rendering` to the final `return 0`) with:

```python
    profile_args = resolve_profile_args(markdown_path, converter_bin, env, stderr, stderr_theme)
    if profile_args is None:
        return 1
    stderr.write(
        f"{stderr_theme.muted(f'⏳ Rendering {markdown_path} -> {target_pdf} (--compact)...')}\n"
    )
    stderr.flush()
    did_succeed, failure_details = run_converter(converter_bin, markdown_path, target_pdf, env, profile_args)
    return report_render_result(did_succeed, failure_details, markdown_path, target_pdf, stdout, stderr, stderr_theme)
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `python3 agent-skills/public-skills/skills/diff-review/scripts/test_render_pdf.py`
Expected: PASS for every test

- [ ] **Step 5: Confirm the copies did not drift**

Run: `python3 agent-skills/tests/review-skills/sync_review_skills.py --check`
Expected: `✅ Vendored helper and shared prose copies are in sync.`

- [ ] **Step 6: Commit**

```bash
git add agent-skills/public-skills/skills/diff-review/scripts/render-pdf.py agent-skills/public-skills/skills/diff-review/scripts/test_render_pdf.py
git commit -m "feat(diff-review): apply the repository PDF profile when rendering"
```

---

### Task 7: Document the profile in the public skills

**Files:**
- Create: `PREP/contracts/pdf-profile.md`
- Create: `LEGACY/contracts/pdf-profile.md`
- Modify: `PREP/contracts/artifacts.md`
- Modify: `PREP/SKILL.md`
- Modify: `LEGACY/SKILL.md`
- Modify: `agent-skills/public-skills/README.md`

- [ ] **Step 1: Write the contract**

Create `PREP/contracts/pdf-profile.md` with this content, then copy the file unchanged to `LEGACY/contracts/pdf-profile.md`:

````markdown
# PDF profile

A repository can give its walkthrough PDFs its own formatting by committing a
profile. The renderer finds and applies it on its own. No mode passes
formatting options, and the agent has nothing to do.

## Location

`<repository root>/.ava-review/pdf-profile.json`. Image paths in the profile
are relative to the `.ava-review/` directory. The renderer reads the file in
the working tree.

## Shape

```json
{
  "version": 1,
  "when": { "gitEmailDomain": "example.com" },
  "header": { "image": "assets/header.png", "x": 235.5, "y": 730, "width": 141, "opacity": 1 },
  "watermark": { "image": "assets/watermark.png", "x": 72, "y": 72, "width": 318.75, "opacity": 1 },
  "footer": { "template": "Example Inc | Copyright © ${year}", "x": 77.25, "y": 20, "width": 440, "opacity": 1 },
  "margins": { "left": 66, "right": 66, "top": 72, "bottom": 54 },
  "callout": "**Copyright © ${year} Example Inc.** All rights reserved."
}
```

| Key | Required | Meaning |
| --- | --- | --- |
| `version` | Yes | Must be `1`. |
| `when` | No | Conditions that must all pass for the profile to apply. Absent means it always applies. |
| `when.gitEmailDomain` | No | A domain, or a list of domains. Passes when the part of `git config user.email` after the last `@` equals one of them, ignoring case. An unset email fails. |
| `header`, `watermark` | No | A raster image repeated on every page. `image` is required. `x`, `y`, `width`, and `opacity` are optional. |
| `footer` | No | `template` is required and goes to `markdown-to-pdf` unchanged, so its footer variables work. `x`, `y`, `width`, and `opacity` are optional. |
| `margins` | No | Any of `left`, `right`, `top`, `bottom`, in PDF points. |
| `callout` | No | Inline Markdown shown once in a shaded box before the content. `${year}` becomes the current year. |

Coordinates, widths, and margins are PDF points measured from the bottom left
of the page. Opacity runs from 0 to 1.

## Rules

- Unknown keys are rejected at every level.
- An `image` must be a relative path that stays inside `.ava-review/` after
  symlinks are resolved, and must name a `.png`, `.jpg`, or `.jpeg` file.
- A profile is data. It cannot name a command, pass a raw converter option,
  or read a file outside `.ava-review/`.
- The `when` condition picks a default format. It is not access control.

## Outcomes

| Situation | Result |
| --- | --- |
| No profile | The plain compact PDF. |
| The file is not valid JSON, or `version` or `when` is invalid | The render fails with exit 1. No PDF is written or replaced. |
| A `when` condition fails | The plain compact PDF, with one stderr line saying why. The rest of the profile is not checked. |
| The profile applies | The formatted PDF, with one stderr line naming the profile. |
| The profile applies but another key is invalid, or `markdown-to-pdf` is older than 0.16.0 | The render fails with exit 1. No PDF is written or replaced. |

A profile that applies never falls back to a plain PDF, so a rights notice is
not dropped silently.
````

- [ ] **Step 2: Point the `review-prep` docs at the contract**

In `PREP/contracts/artifacts.md`, replace the row

```markdown
| `pdfs/<pdfName>` | `scripts/render-pdf.py` | `markdown-to-pdf --compact` output, replaced atomically |
```

with

```markdown
| `pdfs/<pdfName>` | `scripts/render-pdf.py` | `markdown-to-pdf --compact` output, formatted by the repository's [PDF profile](pdf-profile.md) when one applies, replaced atomically |
```

In `PREP/SKILL.md`, replace

```text
contracts/      the review directory and its files, the guide and viewed
                state, explainer threads, chat reports, and the prose rules
                every artifact follows
```

with

```text
contracts/      the review directory and its files, the guide and viewed
                state, explainer threads, chat reports, the optional PDF
                profile, and the prose rules every artifact follows
```

- [ ] **Step 3: Point the `diff-review` docs at the contract**

In `LEGACY/SKILL.md`, replace

```markdown
in `.difit/pdfs/` rather than the top-level `.difit/` directory. The TUI reads
```

with

```markdown
in `.difit/pdfs/` rather than the top-level `.difit/` directory. The renderer
applies the repository's optional [PDF profile](contracts/pdf-profile.md) on
its own; no mode passes formatting options. The TUI reads
```

- [ ] **Step 4: Describe the feature in the public README**

In `agent-skills/public-skills/README.md`, in the `### review-prep` section, add this paragraph directly after the `**Prerequisites:**` paragraph that ends with `POSIX only (macOS and Linux).`:

```markdown
**PDF profile:** to give your walkthrough PDFs your own header image,
watermark, footer, margins, or rights notice, commit
`.ava-review/pdf-profile.json` at the repository root. The renderer applies
it with no extra tokens, and a `when.gitEmailDomain` condition can limit it
to your own team so outside contributors get the plain PDF. The contract is
in the skill's `contracts/pdf-profile.md`. Profile options need
`markdown-to-pdf` 0.16.0 or later.
```

- [ ] **Step 5: Run the cross-folder suite**

Run: `pnpm test:review-skills`
Expected: `✅ All review skills suites passed.` The coupling and self-containment tests read the new contract and links.

- [ ] **Step 6: Commit**

```bash
git add agent-skills/public-skills
git commit -m "docs(review-skills): document the PDF profile contract"
```

---

### Task 8: Avandar's profile in this repository

**Files:**
- Create: `.ava-review/pdf-profile.json`
- Create: `.ava-review/assets/header.png`, `.ava-review/assets/watermark.png`
- Create: `.ava-review/README.md`
- Create: `agent-skills/review-pdf-profile/tests/__init__.py` (empty)
- Create: `agent-skills/review-pdf-profile/tests/test_avandar_profile.py`

- [ ] **Step 1: Write the failing test**

Create an empty `agent-skills/review-pdf-profile/tests/__init__.py`, then create `agent-skills/review-pdf-profile/tests/test_avandar_profile.py`:

```python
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
                f"--watermark={assets / 'watermark.png'}",
                "--watermark-x", "72", "--watermark-y", "72", "--watermark-width", "318.75", "--watermark-opacity", "1",
                '--footer=<font color="#94A4B8">Avandar Labs | Copyright © ${year}</font>',
                "--footer-x", "77.25", "--footer-y", "20", "--footer-width", "440", "--footer-opacity", "1",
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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd agent-skills/review-pdf-profile && python3 -m unittest discover -s tests -t . -v`
Expected: ERROR with `Invalid PDF profile .../.ava-review/pdf-profile.json: it cannot be read as JSON`

- [ ] **Step 3: Add the artwork**

```bash
mkdir -p .ava-review/assets
cp "$HOME/src/jpsyx/jpsyx-configs/home/scripts/assets/avandar/header.png" .ava-review/assets/header.png
cp "$HOME/src/jpsyx/jpsyx-configs/home/scripts/assets/avandar/watermark.png" .ava-review/assets/watermark.png
```

Expected: two PNG files, about 21 KB and 12 KB. If the source directory does not exist on this machine, stop and report it. Do not substitute other artwork.

- [ ] **Step 4: Write the profile**

Create `.ava-review/pdf-profile.json`:

```json
{
  "version": 1,
  "when": { "gitEmailDomain": "avandarlabs.com" },
  "header": { "image": "assets/header.png", "x": 235.5, "y": 730, "width": 141, "opacity": 1 },
  "watermark": { "image": "assets/watermark.png", "x": 72, "y": 72, "width": 318.75, "opacity": 1 },
  "footer": {
    "template": "<font color=\"#94A4B8\">Avandar Labs | Copyright © ${year}</font>",
    "x": 77.25,
    "y": 20,
    "width": 440,
    "opacity": 1
  },
  "margins": { "left": 66, "right": 66, "top": 72, "bottom": 54 },
  "callout": "**Copyright © ${year} Avandar Labs. All rights reserved.**\n\nThis document and its original content are the property of Avandar Labs. You may not falsely claim authorship or ownership of this document, or remove or alter Avandar Labs’ copyright notices. Except as permitted by applicable law or with prior written permission, no part may be reproduced, redistributed, adapted, or used to train, fine-tune, evaluate, or otherwise develop any artificial-intelligence or machine-learning model. All text and data mining rights are expressly reserved. Third-party and separately licensed materials remain subject to their existing licenses and rights; this notice does not change those terms."
}
```

- [ ] **Step 5: Write the README**

Create `.ava-review/README.md`:

```markdown
# Walkthrough PDF profile

`pdf-profile.json` formats the walkthrough PDFs that the review skills render
in this repository: a logo header, a watermark, a footer, page margins, and a
rights notice. It applies only when `git config user.email` ends in
`@avandarlabs.com`. Everyone else gets the plain PDF.

The profile contract is documented in
`agent-skills/public-skills/skills/review-prep/contracts/pdf-profile.md`.

## Source of truth

This directory in the `avandar` repository is the single source. Other
AvandarLabs repositories receive a copy from `pnpm review-profile:sync`, so
edit the files here and rerun that script. A private repository's copy omits
the rights notice.

## Rights

`assets/header.png` and `assets/watermark.png` are Avandar Labs artwork from
the official document template. They are the property of Avandar Labs. They
are not covered by this repository's CPAL-1.0 license or by the MIT license
of `agent-skills/public-skills/`, and they may not be reused without written
permission.
```

- [ ] **Step 6: Run the test to verify it passes**

Run: `cd agent-skills/review-pdf-profile && python3 -m unittest discover -s tests -t . -v`
Expected: PASS, 3 tests

- [ ] **Step 7: Render a real walkthrough and compare it with the current `jpr mk` output**

```bash
mkdir -p .difit
printf '# Sample walkthrough\n\nA paragraph of body text.\n\n## Section\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n' > .difit/sample-profile-walkthrough.md
python3 agent-skills/public-skills/skills/diff-review/scripts/render-pdf.py .difit/sample-profile-walkthrough.md
python3 - <<'EOF'
import subprocess, sys
from datetime import date
from pathlib import Path
sys.path.insert(0, str(Path.home() / "src/jpsyx/jpsyx-configs/home/scripts/lib"))
from mkpr_pdf import branding_arguments
subprocess.run(
    ["markdown-to-pdf", ".difit/sample-profile-walkthrough.md", "--out", ".difit/pdfs/sample-profile-reference.pdf", "--compact",
     *branding_arguments(public=True, year=date.today().year)],
    check=True,
)
EOF
```

Expected: the first command prints `Applying PDF profile .../.ava-review/pdf-profile.json.` on stderr and the PDF path on stdout. Open page 1 of `.difit/pdfs/sample-profile-walkthrough.pdf` and `.difit/pdfs/sample-profile-reference.pdf` and confirm they show the same header, watermark, footer, margins, and rights notice. Report any visible difference instead of adjusting values by eye.

- [ ] **Step 8: Confirm an outside email gets the plain PDF, then clean up**

```bash
GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=user.email GIT_CONFIG_VALUE_0=outsider@example.org \
  python3 agent-skills/public-skills/skills/diff-review/scripts/render-pdf.py .difit/sample-profile-walkthrough.md
rm -f .difit/sample-profile-walkthrough.md .difit/pdfs/sample-profile-walkthrough.pdf .difit/pdfs/sample-profile-reference.pdf
```

Expected: stderr contains `skipped: the Git email domain example.org is not listed in when.gitEmailDomain.` `.difit/` is ignored by Git, so nothing from this step is committed.

- [ ] **Step 9: Commit**

```bash
git add .ava-review agent-skills/review-pdf-profile/tests
git commit -m "feat: add the Avandar walkthrough PDF profile"
```

---

### Task 9: Fan-out script

**Files:**
- Create: `agent-skills/review-pdf-profile/sync_review_pdf_profile.py`
- Create: `agent-skills/review-pdf-profile/tests/test_sync_review_pdf_profile.py`
- Modify: `package.json`
- Modify: `agent-skills/tests/review-skills/run-tests.sh`

- [ ] **Step 1: Write the failing tests**

Create `agent-skills/review-pdf-profile/tests/test_sync_review_pdf_profile.py`:

```python
"""Tests for sync_review_pdf_profile.py against local bare repositories and a fake gh."""

from __future__ import annotations

import io
import json
import os
import stat
import subprocess
import tempfile
import unittest
from pathlib import Path

import sync_review_pdf_profile as sync

CLEAN_ENV = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}
IDENTITY = {
    "GIT_AUTHOR_NAME": "Sync Test",
    "GIT_AUTHOR_EMAIL": "sync-test@example.com",
    "GIT_COMMITTER_NAME": "Sync Test",
    "GIT_COMMITTER_EMAIL": "sync-test@example.com",
}
PROFILE = {"version": 1, "header": {"image": "assets/header.png"}, "callout": "Notice ${year}"}


class SyncTestCase(unittest.TestCase):
    def setUp(self) -> None:
        self._temp_dir = tempfile.TemporaryDirectory()
        self.root = Path(self._temp_dir.name).resolve()
        self.source = self.root / "source" / ".ava-review"
        (self.source / "assets").mkdir(parents=True)
        (self.source / "assets" / "header.png").write_bytes(b"image-bytes")
        (self.source / "pdf-profile.json").write_text(json.dumps(PROFILE, indent=2) + "\n", encoding="utf-8")
        self.bin_dir = self.root / "bin"
        self.bin_dir.mkdir()
        self.env = {
            **CLEAN_ENV,
            **IDENTITY,
            "HOME": str(self.root / "home"),
            "GIT_CONFIG_NOSYSTEM": "1",
            "GIT_CONFIG_GLOBAL": os.devnull,
            "PATH": f"{self.bin_dir}:{os.environ['PATH']}",
        }
        self.public_remote = self.create_remote("public-repo")
        self.private_remote = self.create_remote("private-repo")
        self.write_fake_gh(
            [
                self.repository("avandar", self.public_remote, "PUBLIC"),
                self.repository("homebrew-tap", self.public_remote, "PUBLIC"),
                self.repository("old-repo", self.public_remote, "PUBLIC", is_archived=True),
                self.repository("public-repo", self.public_remote, "PUBLIC"),
                self.repository("private-repo", self.private_remote, "PRIVATE"),
            ]
        )

    def tearDown(self) -> None:
        self._temp_dir.cleanup()

    def git(self, *args: str, cwd: Path) -> str:
        completed = subprocess.run(["git", *args], cwd=cwd, env=self.env, capture_output=True, text=True, check=True)
        return completed.stdout

    def create_remote(self, name: str) -> Path:
        """Create a bare repository with one commit on main and return its path."""
        remote = self.root / "remotes" / f"{name}.git"
        remote.mkdir(parents=True)
        self.git("init", "-q", "--bare", "-b", "main", cwd=remote)
        seed = self.root / "seeds" / name
        seed.mkdir(parents=True)
        self.git("init", "-q", "-b", "main", cwd=seed)
        self.git("commit", "-q", "--allow-empty", "-m", "base", cwd=seed)
        self.git("push", "-q", str(remote), "main", cwd=seed)
        return remote

    @staticmethod
    def repository(name: str, remote: Path, visibility: str, is_archived: bool = False) -> dict[str, object]:
        return {"name": name, "url": str(remote), "visibility": visibility, "isArchived": is_archived, "defaultBranchRef": {"name": "main"}}

    def write_fake_gh(self, repositories: list[dict[str, object]]) -> None:
        listing = self.root / "repositories.json"
        listing.write_text(json.dumps(repositories), encoding="utf-8")
        fake = self.bin_dir / "gh"
        fake.write_text(f'#!/bin/sh\ncat "{listing}"\n', encoding="utf-8")
        fake.chmod(fake.stat().st_mode | stat.S_IXUSR)

    def run_sync(self, *args: str) -> tuple[int, str, str]:
        stdout, stderr = io.StringIO(), io.StringIO()
        code = sync.main(["sync_review_pdf_profile.py", *args], stdout=stdout, stderr=stderr, env=self.env, source_dir=self.source)
        return code, stdout.getvalue(), stderr.getvalue()

    def remote_file(self, remote: Path, path: str) -> str:
        return self.git("show", f"main:{path}", cwd=remote)

    def commit_count(self, remote: Path) -> int:
        return int(self.git("rev-list", "--count", "main", cwd=remote).strip())


class SelectTargetsTests(unittest.TestCase):
    def test_it_skips_the_source_the_exclusions_archived_and_empty_repositories(self) -> None:
        repositories = [
            {"name": "avandar", "url": "u", "visibility": "PUBLIC", "isArchived": False, "defaultBranchRef": {"name": "develop"}},
            {"name": "homebrew-tap", "url": "u", "visibility": "PUBLIC", "isArchived": False, "defaultBranchRef": {"name": "main"}},
            {"name": "homebrew-diff-duet", "url": "u", "visibility": "PUBLIC", "isArchived": False, "defaultBranchRef": {"name": "main"}},
            {"name": "archived", "url": "u", "visibility": "PUBLIC", "isArchived": True, "defaultBranchRef": {"name": "main"}},
            {"name": "empty", "url": "u", "visibility": "PRIVATE", "isArchived": False, "defaultBranchRef": None},
            {"name": "zeta", "url": "z", "visibility": "INTERNAL", "isArchived": False, "defaultBranchRef": {"name": "trunk"}},
            {"name": "alpha", "url": "a", "visibility": "PUBLIC", "isArchived": False, "defaultBranchRef": {"name": "main"}},
        ]
        self.assertEqual(
            sync.select_targets(repositories),
            [sync.Target("alpha", "a", "main", True), sync.Target("zeta", "z", "trunk", False)],
        )


class SyncModesTests(SyncTestCase):
    def test_the_default_reports_differences_and_writes_nothing(self) -> None:
        code, stdout, stderr = self.run_sync()
        self.assertEqual(code, 0)
        self.assertEqual(stdout, "private-repo\tdiffers\npublic-repo\tdiffers\n")
        self.assertIn("Nothing was written", stderr)
        self.assertEqual(self.commit_count(self.public_remote), 1)

    def test_check_exits_1_on_a_difference(self) -> None:
        code, stdout, _ = self.run_sync("--check")
        self.assertEqual(code, 1)
        self.assertIn("public-repo\tdiffers", stdout)
        self.assertEqual(self.commit_count(self.public_remote), 1)

    def test_push_writes_the_public_and_private_variants(self) -> None:
        code, stdout, _ = self.run_sync("--push")
        self.assertEqual((code, stdout), (0, "private-repo\tpushed\npublic-repo\tpushed\n"))
        public_profile = json.loads(self.remote_file(self.public_remote, ".ava-review/pdf-profile.json"))
        private_profile = json.loads(self.remote_file(self.private_remote, ".ava-review/pdf-profile.json"))
        self.assertEqual(public_profile, PROFILE)
        self.assertEqual(private_profile, {key: value for key, value in PROFILE.items() if key != "callout"})
        self.assertEqual(self.remote_file(self.private_remote, ".ava-review/assets/header.png"), "image-bytes")
        subject = self.git("log", "-1", "--format=%s", "main", cwd=self.public_remote).strip()
        self.assertEqual(subject, "chore: sync the walkthrough PDF profile [skip ci]")

    def test_a_second_push_reports_in_sync_and_adds_no_commit(self) -> None:
        self.run_sync("--push")
        code, stdout, _ = self.run_sync("--push")
        self.assertEqual((code, stdout), (0, "private-repo\tin sync\npublic-repo\tin sync\n"))
        self.assertEqual(self.commit_count(self.public_remote), 2)
        self.assertEqual(self.run_sync("--check")[0], 0)

    def test_a_stale_file_in_a_target_is_removed(self) -> None:
        self.run_sync("--push")
        (self.source / "assets" / "header.png").unlink()
        (self.source / "pdf-profile.json").write_text(json.dumps({"version": 1}) + "\n", encoding="utf-8")
        self.assertEqual(self.run_sync("--push")[0], 0)
        listing = self.git("ls-tree", "-r", "--name-only", "main", cwd=self.public_remote).split()
        self.assertEqual(listing, [".ava-review/pdf-profile.json"])

    def test_a_rejected_push_fails_that_repository_and_continues(self) -> None:
        hook = self.private_remote / "hooks" / "pre-receive"
        hook.write_text("#!/bin/sh\necho protected branch >&2\nexit 1\n", encoding="utf-8")
        hook.chmod(hook.stat().st_mode | stat.S_IXUSR)
        code, stdout, _ = self.run_sync("--push")
        self.assertEqual(code, 1)
        self.assertIn("public-repo\tpushed", stdout)
        self.assertIn("private-repo\tfailed: push", stdout)
        self.assertEqual(self.commit_count(self.private_remote), 1)

    def test_help_prints_usage_and_exits_0(self) -> None:
        code, stdout, _ = self.run_sync("--help")
        self.assertEqual(code, 0)
        self.assertIn("Usage:", stdout)

    def test_unsupported_arguments_exit_2(self) -> None:
        for args in (("--force",), ("--check", "--push")):
            with self.subTest(args=args):
                self.assertEqual(self.run_sync(*args)[0], 2)

    def test_a_missing_source_profile_exits_1(self) -> None:
        (self.source / "pdf-profile.json").unlink()
        code, _, stderr = self.run_sync()
        self.assertEqual(code, 1)
        self.assertIn("No profile", stderr)


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd agent-skills/review-pdf-profile && python3 -m unittest tests.test_sync_review_pdf_profile -v`
Expected: ERROR with `ModuleNotFoundError: No module named 'sync_review_pdf_profile'`

- [ ] **Step 3: Write the script**

Create `agent-skills/review-pdf-profile/sync_review_pdf_profile.py` and make it executable (`chmod +x`):

```python
#!/usr/bin/env python3
"""Fan this repository's walkthrough PDF profile out to the organization's repositories.

This repository's .ava-review/ directory is the single source. Every other
active repository in the organization receives a copy, except the excluded
ones. A public repository gets the profile as is. A private or internal
repository gets it without the rights notice (the "callout" key). Each target
is cloned fresh into a temporary directory, so no local working clone is
touched.

Usage:
  python3 agent-skills/review-pdf-profile/sync_review_pdf_profile.py [--check | --push]

Options:
  --check     Report each repository and change nothing. Exit 1 when any differs.
  --push      Commit the profile in each differing repository and push its
              default branch.
  -h, --help  Show this help on stdout and exit 0.

With no option, report what --push would change and write nothing.

Examples:
  pnpm review-profile:sync
  pnpm review-profile:sync --check
  pnpm review-profile:sync --push

Output: one line per repository on stdout, "<name><TAB><status>", where status
is "in sync", "differs", "pushed", or "failed: <step>: <reason>".

Exit codes: 0 done, 1 a difference found by --check or any repository failed,
2 usage error.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import TextIO

REPO_ROOT = Path(__file__).resolve().parents[2]
ORGANIZATION = "AvandarLabs"
SOURCE_REPOSITORY = "avandar"
EXCLUDED_REPOSITORIES = frozenset({"homebrew-tap", "homebrew-diff-duet"})
PROFILE_DIR_NAME = ".ava-review"
PROFILE_FILE_NAME = "pdf-profile.json"
IGNORED_FILE_NAMES = frozenset({".DS_Store"})
COMMIT_MESSAGE = "chore: sync the walkthrough PDF profile [skip ci]"
SYNC_COMMAND = "pnpm review-profile:sync"
PROGRAM_NAME = "sync_review_pdf_profile.py"
MODES: dict[tuple[str, ...], str] = {(): "preview", ("--check",): "check", ("--push",): "push"}


@dataclass(frozen=True)
class Target:
    """One repository that receives the profile."""

    name: str
    clone_url: str
    default_branch: str
    is_public: bool


class SyncError(Exception):
    """A failure that stops the whole run, with a remedy."""

    def __init__(self, message: str, remedy: str) -> None:
        super().__init__(message)
        self.remedy = remedy


def _paint(stream: TextIO, code: str, text: str) -> str:
    """Color text for a terminal stream unless NO_COLOR or TERM=dumb is set."""
    is_tty = bool(getattr(stream, "isatty", lambda: False)())
    is_plain = bool(os.environ.get("NO_COLOR")) or os.environ.get("TERM") == "dumb"
    return f"\x1b[{code}m{text}\x1b[0m" if is_tty and not is_plain else text


def emit_error(stream: TextIO, message: str, remedy: str) -> None:
    """Write a red error line and a yellow indented recovery line."""
    stream.write(_paint(stream, "1;31", f"❌ {PROGRAM_NAME}: {message}") + "\n")
    stream.write(_paint(stream, "1;33", f"  ⚠️ {remedy}") + "\n")
    stream.flush()


def run_command(args: Sequence[str], env: Mapping[str, str], cwd: Path | None = None) -> subprocess.CompletedProcess[str]:
    """Run a command without a terminal and capture its text output."""
    return subprocess.run(list(args), cwd=cwd, env=dict(env), stdin=subprocess.DEVNULL, capture_output=True, text=True, check=False)


def _last_line(text: str) -> str:
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    return lines[-1] if lines else "no output"


def select_targets(repositories: Sequence[Mapping[str, object]]) -> list[Target]:
    """Keep every active, non-empty repository except the source and the exclusions."""
    targets = []
    for repository in repositories:
        name = str(repository.get("name", ""))
        branch_ref = repository.get("defaultBranchRef")
        branch = branch_ref.get("name") if isinstance(branch_ref, Mapping) else None
        is_skipped = name == SOURCE_REPOSITORY or name in EXCLUDED_REPOSITORIES or bool(repository.get("isArchived"))
        if is_skipped or not branch:
            continue
        is_public = str(repository.get("visibility", "")).upper() == "PUBLIC"
        targets.append(Target(name, str(repository.get("url", "")), str(branch), is_public))
    return sorted(targets, key=lambda target: target.name)


def list_targets(env: Mapping[str, str]) -> list[Target]:
    """Ask gh for the organization's repositories and select the targets."""
    fields = "name,url,visibility,isArchived,defaultBranchRef"
    try:
        completed = run_command(["gh", "repo", "list", ORGANIZATION, "--limit", "1000", "--json", fields], env)
    except OSError as exc:
        raise SyncError("Required command 'gh' was not found on PATH.", "Install the GitHub CLI, run gh auth login, and retry.") from exc
    if completed.returncode != 0:
        raise SyncError(f"gh repo list failed: {_last_line(completed.stderr)}", "Run gh auth status, fix the login, and retry.")
    return select_targets(json.loads(completed.stdout))


def build_profile_files(source_dir: Path, is_public: bool) -> dict[Path, bytes]:
    """Return the profile directory's files for one visibility, keyed by relative path."""
    files = {
        path.relative_to(source_dir): path.read_bytes()
        for path in sorted(source_dir.rglob("*"))
        if path.is_file() and path.name not in IGNORED_FILE_NAMES
    }
    if not is_public:
        profile = json.loads(files[Path(PROFILE_FILE_NAME)])
        profile.pop("callout", None)
        files[Path(PROFILE_FILE_NAME)] = (json.dumps(profile, indent=2, ensure_ascii=False) + "\n").encode("utf-8")
    return files


def write_profile_files(clone_dir: Path, files: Mapping[Path, bytes]) -> None:
    """Make the clone's profile directory hold exactly these files."""
    target_dir = clone_dir / PROFILE_DIR_NAME
    if target_dir.exists():
        shutil.rmtree(target_dir)
    for relative, data in files.items():
        path = target_dir / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)


def sync_target(target: Target, files: Mapping[Path, bytes], mode: str, env: Mapping[str, str], work_dir: Path) -> str:
    """Bring one repository in line with the source and return its status."""
    clone_dir = work_dir / target.name
    clone = ["git", "clone", "--quiet", "--depth", "1", "--branch", target.default_branch, target.clone_url, str(clone_dir)]
    cloned = run_command(clone, env)
    if cloned.returncode != 0:
        return f"failed: clone: {_last_line(cloned.stderr)}"
    write_profile_files(clone_dir, files)
    run_command(["git", "add", "--all", PROFILE_DIR_NAME], env, clone_dir)
    if run_command(["git", "diff", "--cached", "--quiet"], env, clone_dir).returncode == 0:
        return "in sync"
    if mode != "push":
        return "differs"
    steps = (["git", "commit", "--quiet", "-m", COMMIT_MESSAGE], ["git", "push", "--quiet", "origin", f"HEAD:{target.default_branch}"])
    for step in steps:
        completed = run_command(step, env, clone_dir)
        if completed.returncode != 0:
            return f"failed: {step[1]}: {_last_line(completed.stderr or completed.stdout)}"
    return "pushed"


def sync_all(mode: str, env: Mapping[str, str], source_dir: Path, stderr: TextIO) -> dict[str, str]:
    """Sync every target and return each repository's status by name."""
    if not (source_dir / PROFILE_FILE_NAME).is_file():
        raise SyncError(f"No profile at {source_dir / PROFILE_FILE_NAME}.", "Run this from a full checkout of the source repository.")
    statuses: dict[str, str] = {}
    with tempfile.TemporaryDirectory(prefix="review-pdf-profile-") as work_dir:
        for target in list_targets(env):
            stderr.write(f"⏳ {target.name}...\n")
            stderr.flush()
            files = build_profile_files(source_dir, target.is_public)
            statuses[target.name] = sync_target(target, files, mode, env, Path(work_dir))
    return statuses


def report(statuses: Mapping[str, str], mode: str, stdout: TextIO, stderr: TextIO) -> int:
    """Print one line per repository and return the exit code."""
    for name, status in statuses.items():
        stdout.write(f"{name}\t{status}\n")
    stdout.flush()
    has_difference = any(status == "differs" for status in statuses.values())
    if any(status.startswith("failed") for status in statuses.values()):
        emit_error(stderr, "At least one repository failed.", f"Fix the reported cause and rerun {SYNC_COMMAND}. Repositories already in sync are left alone.")
        return 1
    if mode == "check" and has_difference:
        emit_error(stderr, "At least one repository differs from the source profile.", f"Run {SYNC_COMMAND} --push to update it.")
        return 1
    if mode == "preview" and has_difference:
        stderr.write(f"Nothing was written. Run {SYNC_COMMAND} --push to commit and push these changes.\n")
    return 0


def main(
    argv: Sequence[str],
    *,
    stdout: TextIO | None = None,
    stderr: TextIO | None = None,
    env: Mapping[str, str] | None = None,
    source_dir: Path = REPO_ROOT / PROFILE_DIR_NAME,
) -> int:
    """Preview, check, or push the profile fan-out; return 0, 1, or 2."""
    out = sys.stdout if stdout is None else stdout
    err = sys.stderr if stderr is None else stderr
    args = tuple(argv[1:])
    if any(arg in ("-h", "--help") for arg in args):
        out.write(__doc__ or "")
        return 0
    if args not in MODES:
        emit_error(err, f"Unsupported arguments: {' '.join(args)}", f"Pass --check, --push, or nothing. Run {SYNC_COMMAND} --help for usage.")
        return 2
    try:
        statuses = sync_all(MODES[args], os.environ if env is None else env, source_dir, err)
    except SyncError as exc:
        emit_error(err, str(exc), exc.remedy)
        return 1
    return report(statuses, MODES[args], out, err)


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd agent-skills/review-pdf-profile && python3 -m unittest discover -s tests -t . -v`
Expected: PASS, 13 tests (3 from `test_avandar_profile.py`, 10 from this file)

- [ ] **Step 5: Wire the package script and the test runner**

In `package.json`, add this entry to `"scripts"`, directly after the `"skills:update"` line:

```json
    "review-profile:sync": "python3 agent-skills/review-pdf-profile/sync_review_pdf_profile.py",
```

In `agent-skills/tests/review-skills/run-tests.sh`, change the header comment list to:

```bash
# Runs every check for the public review skills, in order:
#   1. the canonical review store helper suite;
#   2. each review skill's own script tests, skipping a skill without
#      scripts/tests;
#   3. the cross-folder drift, coupling, self-containment, and wiring tests;
#   4. the review PDF profile fan-out suite.
```

and add these two lines directly above the final `echo "✅ All review skills suites passed." >&2` line:

```bash
echo "⏳ Review PDF profile fan-out suite" >&2
(cd "$REPO_ROOT/agent-skills/review-pdf-profile" && python3 -m unittest discover -s tests -t .)
```

- [ ] **Step 6: Run the whole runner and the help**

Run: `pnpm test:review-skills && pnpm review-profile:sync --help`
Expected: `✅ All review skills suites passed.`, then the usage text and exit 0

- [ ] **Step 7: Commit**

```bash
git add agent-skills/review-pdf-profile package.json agent-skills/tests/review-skills/run-tests.sh
git commit -m "feat: add the walkthrough PDF profile fan-out script"
```

---

### Task 10: Internal docs and final verification

**Files:**
- Modify: `agent-skills/README.md`

- [ ] **Step 1: Document the new directory**

In `agent-skills/README.md`, add this bullet to the `## Layout` list, directly after the `tests/review-skills/` bullet:

```markdown
- [`review-pdf-profile/`](./review-pdf-profile): **internal** fan-out for the
  walkthrough PDF profile. The repository root's `.ava-review/` directory is
  the single source of Avandar's profile and artwork. `pnpm
  review-profile:sync` reports which AvandarLabs repositories differ from it,
  and `pnpm review-profile:sync --push` commits and pushes the copy to each
  one's default branch. It holds no `SKILL.md` and is never installed.
```

- [ ] **Step 2: Run every suite**

```bash
pnpm test:review-skills
python3 agent-skills/public-skills/skills/diff-review/scripts/test_render_pdf.py
python3 agent-skills/tests/review-skills/sync_review_skills.py --check
```

Expected: `✅ All review skills suites passed.`, then `OK` from the legacy renderer tests, then `✅ Vendored helper and shared prose copies are in sync.`

- [ ] **Step 3: Preview the real fan-out without writing anything**

Run: `pnpm review-profile:sync`
Expected: one line for each of the 13 AvandarLabs repositories other than `avandar`, `homebrew-tap`, and `homebrew-diff-duet`, each with status `differs`, and `Nothing was written.` on stderr. Do NOT run it with `--push`. Paste the output into your report.

- [ ] **Step 4: Check the hard rules**

```bash
git diff develop...HEAD --name-only
git diff develop...HEAD | grep -c "$(printf '\342\200\224')" || true
git grep -n -i 'avandar' -- agent-skills/public-skills/skills/review-prep/scripts/pdf_profile.py agent-skills/public-skills/skills/diff-review/scripts/pdf_profile.py agent-skills/public-skills/skills/review-prep/contracts/pdf-profile.md agent-skills/public-skills/skills/diff-review/contracts/pdf-profile.md || true
```

Expected: only files from the file map are listed, the em dash count is `0`, and the last command prints nothing.

- [ ] **Step 5: Commit**

```bash
git add agent-skills/README.md
git commit -m "docs: describe the walkthrough PDF profile fan-out"
```

---

## After the plan (not implementer tasks)

These steps belong to the coordinating session and need the approvals already recorded in the spec:

1. Code review and walkthrough, then merge `feat/review-pdf-profile` into `develop`.
2. `pnpm review-profile:sync --push`, which pushes to the default branch of 13 repositories.
3. Dispatch the `jpr mk` handoff described in the spec.
