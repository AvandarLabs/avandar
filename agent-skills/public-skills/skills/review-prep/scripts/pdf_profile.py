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
