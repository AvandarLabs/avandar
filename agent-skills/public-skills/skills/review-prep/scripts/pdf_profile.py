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
PROFILE_KEYS = frozenset({"version", "when", "header", "headerText", "watermark", "footer", "margins", "callout"})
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
    """Return the repository's profile path, or None when it has none.

    Raises ProfileError when something other than a readable file, such as a
    directory or a broken symlink, sits at the profile path, so a profile that
    was meant to apply is never dropped silently.
    """
    path = repository_root / PROFILE_DIR_NAME / PROFILE_FILE_NAME
    if path.is_file():
        return path
    if path.exists() or path.is_symlink():
        raise _invalid(path, "it is not a regular file")
    return None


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
    # ValueError covers JSONDecodeError, invalid UTF-8, and integers over the digit limit.
    # RecursionError covers JSON nested past the interpreter's recursion limit.
    try:
        profile = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, RecursionError, ValueError) as exc:
        raise _invalid(path, f"it cannot be read as JSON ({exc})") from exc
    if not isinstance(profile, dict):
        raise _invalid(path, "the top level must be a JSON object")
    version = profile.get("version")
    if type(version) is not int or version != SUPPORTED_VERSION:
        raise _invalid(path, f'"version" must be {SUPPORTED_VERSION}')
    _validate_when(profile.get("when", {}), path)
    return profile


def read_git_email(repository_root: Path, env: Mapping[str, str]) -> str:
    """Return the repository's `git config user.email`, or "" when it is unset."""
    command = ["git", "-C", str(repository_root), "config", "user.email"]
    try:
        completed = subprocess.run(command, stdin=subprocess.DEVNULL, capture_output=True, text=True, errors="replace", env=dict(env), check=False)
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
    problem = f'"{name}.image" must name a .png, .jpg, or .jpeg file inside {PROFILE_DIR_NAME}/'
    # A NUL byte, an unpaired surrogate, an overlong name, or a symlink loop makes the
    # image unusable, so the filesystem error is reported as a bad image.
    try:
        image = (profile_dir / value).resolve()
        is_inside = image.is_relative_to(profile_dir.resolve())
        is_image_file = is_inside and image.suffix.lower() in IMAGE_SUFFIXES and image.is_file()
    except (OSError, RuntimeError, ValueError) as exc:
        raise _invalid(path, problem) from exc
    if not is_image_file:
        raise _invalid(path, problem)
    return image


def _image_args(name: str, value: Any, profile_dir: Path) -> list[str]:
    path = profile_dir / PROFILE_FILE_NAME
    section = _section(value, name, ("image", *PLACEMENT_KEYS), path)
    image = _resolve_image(section.get("image"), name, profile_dir)
    return [f"--{name}={image}", *_placement_args(name, section, path)]


def _validate_argument_text(text: str, label: str, path: Path) -> None:
    """Reject text that cannot be a converter argument: a NUL character or text that is not valid UTF-8."""
    if "\x00" in text:
        raise _invalid(path, f"{label} must not contain a NUL character")
    try:
        text.encode("utf-8")
    except UnicodeEncodeError as exc:
        raise _invalid(path, f"{label} must be valid UTF-8 text") from exc


def _template_band_args(label: str, flag: str, value: Any, path: Path) -> list[str]:
    """Map one templated text band to its converter arguments."""
    section = _section(value, label, ("template", *PLACEMENT_KEYS), path)
    template = section.get("template")
    if not isinstance(template, str) or not template.strip():
        raise _invalid(path, f'"{label}.template" must be non-empty text')
    _validate_argument_text(template, f'"{label}.template"', path)
    return [f"--{flag}={template}", *_placement_args(flag, section, path)]


def _footer_args(value: Any, path: Path) -> list[str]:
    return _template_band_args("footer", "footer", value, path)


def _header_text_args(value: Any, path: Path) -> list[str]:
    return _template_band_args("headerText", "header-text", value, path)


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
    _validate_argument_text(value, '"callout"', path)
    return "--copyright-callout=" + value.replace(YEAR_TOKEN, str(year))


def build_converter_args(profile: Mapping[str, Any], profile_dir: Path, year: int) -> list[str]:
    """Validate the profile body and return its extra markdown-to-pdf arguments."""
    path = profile_dir / PROFILE_FILE_NAME
    _reject_unknown_keys(profile, PROFILE_KEYS, "the profile", path)
    args: list[str] = []
    if "header" in profile:
        args += _image_args("header", profile["header"], profile_dir)
    if "headerText" in profile:
        args += _header_text_args(profile["headerText"], path)
    if "watermark" in profile:
        args += _image_args("watermark", profile["watermark"], profile_dir)
    if "footer" in profile:
        args += _footer_args(profile["footer"], path)
    if "margins" in profile:
        args += _margin_args(profile["margins"], path)
    if "callout" in profile:
        args.append(_callout_arg(profile["callout"], year, path))
    return args


def check_converter_version(converter: str, env: Mapping[str, str]) -> None:
    """Raise ProfileError unless the converter is new enough for profile options."""
    required = ".".join(str(part) for part in MINIMUM_CONVERTER_VERSION)
    remedy = "Update markdown-to-pdf, confirm `markdown-to-pdf --version`, and retry."
    try:
        completed = subprocess.run([converter, "--version"], stdin=subprocess.DEVNULL, capture_output=True, text=True, errors="replace", env=dict(env), check=False)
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
        completed = subprocess.run(command, stdin=subprocess.DEVNULL, capture_output=True, text=True, errors="replace", env=dict(env), check=False)
    except OSError:
        return None
    root = completed.stdout.rstrip("\n")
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
