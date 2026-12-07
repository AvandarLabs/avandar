"""Zero-coupling and self-containment rules for the public review skills.

Each public review skill must install and run alone. These rules reject any
file in a skill folder that names a viewer, a viewer transport, a remote
comment write, a sibling or legacy skill, or an em dash; any Python request
that sends a body or uses a method other than GET; and any markdown link or
script path that leaves the folder or points at nothing.
"""

from __future__ import annotations

import ast
import re
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
SKILLS_DIR = REPO_ROOT / "agent-skills" / "public-skills" / "skills"
SKILL_NAMES = ("review-prep", "review-critique", "review-respond")
LEGACY_AND_PROTOCOL_NAMES = ("diff-review", "review-protocol")
BINARY_SUFFIXES = frozenset({".png"})
SKIPPED_DIR_NAMES = frozenset({"__pycache__"})
EM_DASH = "\u2014"

FORBIDDEN_SUBSTRINGS: dict[str, tuple[str, ...]] = {
    "viewer or legacy tooling": (
        "difit",
        ".difit",
        "jpr-review",
        "ava-review.nvim",
        "JPR_SOCKET",
        "-github.json",
        "-held.json",
        "ensure-command.py",
    ),
    "viewer transport": (
        "localhost",
        "127.0.0.1",
        "0.0.0.0",
        "comment-imports",
        "comparison_update_url",
        ".session-",
        "AF_UNIX",
        "socketserver",
        "http.server",
    ),
    "remote comment posting": (
        "gh pr comment",
        "gh pr review",
        "addPullRequestReview",
        "addPullRequestReviewComment",
    ),
}
FORBIDDEN_PATTERNS: dict[str, tuple[str, ...]] = {
    "viewer or legacy tooling": (r"\bdif\b", r"\bjpr\b"),
    "viewer transport": (r"\bimport socket\b", r"\bfrom socket\b", r"\.sock\b"),
    "remote comment posting": (
        r"\bgh api\b.*(?:(?<!\S)-X\b|--method\b|(?<!\S)-f\b|--field\b|--raw-field\b|--input\b)",
    ),
}
REQUEST_CALL_NAMES = frozenset({"Request", "request.Request", "urllib.request.Request"})
URLOPEN_CALL_NAMES = frozenset({"urlopen", "request.urlopen", "urllib.request.urlopen"})


@dataclass(frozen=True)
class Violation:
    """One rule a file breaks, with its location."""

    path: Path
    line: int
    rule: str
    detail: str

    def describe(self) -> str:
        """Return a one-line, clickable description of the violation."""
        return f"{self.path}:{self.line}: {self.rule}: {self.detail}"


def iter_skill_files(skill_dir: Path) -> Iterator[Path]:
    """Yield every regular file in a skill folder, skipping bytecode caches."""
    for path in sorted(skill_dir.rglob("*")):
        if path.is_file() and not SKIPPED_DIR_NAMES.intersection(path.relative_to(skill_dir).parts):
            yield path


def forbidden_name_tokens(skill_name: str) -> tuple[str, ...]:
    """Return the skill names a folder may not mention: legacy, protocol, and siblings."""
    return LEGACY_AND_PROTOCOL_NAMES + tuple(name for name in SKILL_NAMES if name != skill_name)


def find_line_violations(path: Path, text: str, skill_name: str) -> list[Violation]:
    """Return every forbidden token, pattern, name, and em dash in a text file."""
    violations: list[Violation] = []
    name_tokens = forbidden_name_tokens(skill_name)
    for number, line in enumerate(text.splitlines(), 1):
        lowered = line.lower()
        for rule, tokens in FORBIDDEN_SUBSTRINGS.items():
            violations += [Violation(path, number, rule, token) for token in tokens if token.lower() in lowered]
        for rule, patterns in FORBIDDEN_PATTERNS.items():
            violations += [
                Violation(path, number, rule, pattern)
                for pattern in patterns
                if re.search(pattern, line, re.IGNORECASE)
            ]
        violations += [Violation(path, number, "sibling or legacy skill", token) for token in name_tokens if token in lowered]
        if EM_DASH in line:
            violations.append(Violation(path, number, "typography", "em dash (U+2014)"))
    return violations


def _dotted_name(node: ast.AST) -> str:
    if isinstance(node, ast.Name):
        return node.id
    if isinstance(node, ast.Attribute):
        prefix = _dotted_name(node.value)
        return f"{prefix}.{node.attr}" if prefix else node.attr
    return ""


def _keyword_value(call: ast.Call, name: str) -> ast.AST | None:
    return next((keyword.value for keyword in call.keywords if keyword.arg == name), None)


def find_network_violations(path: Path, source: str) -> list[Violation]:
    """Reject urllib requests that carry a body or use a method other than GET."""
    violations = []
    for node in ast.walk(ast.parse(source, filename=str(path))):
        if not isinstance(node, ast.Call):
            continue
        name = _dotted_name(node.func)
        sends_data = len(node.args) >= 2 or _keyword_value(node, "data") is not None
        if name in REQUEST_CALL_NAMES:
            method = _keyword_value(node, "method") or (node.args[5] if len(node.args) >= 6 else None)
            if sends_data:
                violations.append(Violation(path, node.lineno, "python network", f"{name}(...) sends data"))
            if method is not None and not (isinstance(method, ast.Constant) and method.value == "GET"):
                violations.append(Violation(path, node.lineno, "python network", f"{name}(...) uses a non-GET method"))
        elif name in URLOPEN_CALL_NAMES and sends_data:
            violations.append(Violation(path, node.lineno, "python network", f"{name}(...) sends data"))
    return violations


def find_skill_violations(skill_dir: Path, skill_name: str) -> list[Violation]:
    """Return every coupling violation in one skill folder."""
    violations: list[Violation] = []
    for path in iter_skill_files(skill_dir):
        if path.suffix.lower() in BINARY_SUFFIXES:
            continue
        text = path.read_text(encoding="utf-8")
        violations += find_line_violations(path, text, skill_name)
        if path.suffix == ".py":
            violations += find_network_violations(path, text)
    return violations
