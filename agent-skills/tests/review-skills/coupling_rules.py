"""Zero-coupling and self-containment rules for the public review skills.

Each public review skill must install and run alone. These rules reject any
file in a skill folder that names a viewer, a viewer transport, a remote
comment write, a sibling or legacy skill, or an em dash; any Python request
that sends a body or uses a method other than GET; and any markdown link or
script path that leaves the folder or points at nothing.

One rule covers the whole public package, not only the review skills: no file
may name private tooling that a reader of the package cannot get.
"""

from __future__ import annotations

import ast
import re
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
PUBLIC_PACKAGE_DIR = REPO_ROOT / "agent-skills" / "public-skills"
SKILLS_DIR = PUBLIC_PACKAGE_DIR / "skills"
SKILL_NAMES = ("review-prep", "review-critique", "review-respond")
LEGACY_AND_PROTOCOL_NAMES = ("diff-review", "review-protocol")
BINARY_SUFFIXES = frozenset({".png"})
SKIPPED_DIR_NAMES = frozenset({"__pycache__"})
EM_DASH = "\u2014"
PRIVATE_TOOLING_RULE = "private tooling"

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
    PRIVATE_TOOLING_RULE: (
        "super-wrapper",
        "super wrapper",
        "jpsyx-configs",
        "$HOME/.agents/skills",
        "~/.agents/skills",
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
SUBPROCESS_CALLS = frozenset({"run", "Popen", "call", "check_call", "check_output"})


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
    """Reject remote writes expressed as requests or literal subprocess commands."""
    violations = []
    for node in ast.walk(ast.parse(source, filename=str(path))):
        if not isinstance(node, ast.Call):
            continue
        name = _dotted_name(node.func)
        if name.removeprefix("subprocess.") in SUBPROCESS_CALLS:
            violations.extend(_find_subprocess_violations(path, node))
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


def _find_subprocess_violations(path: Path, call: ast.Call) -> list[Violation]:
    args = call.args[0] if call.args else _keyword_value(call, "args")
    if not isinstance(args, (ast.List, ast.Tuple)):
        return []
    command = " ".join(
        item.value if isinstance(item, ast.Constant) and isinstance(item.value, str) else ""
        for item in args.elts
    )
    rule = "remote comment posting"
    matches = any(token.lower() in command.lower() for token in FORBIDDEN_SUBSTRINGS[rule])
    matches = matches or any(re.search(pattern, command, re.IGNORECASE) for pattern in FORBIDDEN_PATTERNS[rule])
    return [Violation(path, call.lineno, rule, "subprocess command performs a remote write")] if matches else []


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


def find_private_tooling_violations(root: Path) -> list[Violation]:
    """Return every mention of private tooling in the text files under root."""
    return [
        Violation(path, number, PRIVATE_TOOLING_RULE, token)
        for path in iter_skill_files(root)
        if path.suffix.lower() not in BINARY_SUFFIXES
        for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1)
        for token in FORBIDDEN_SUBSTRINGS[PRIVATE_TOOLING_RULE]
        if token.lower() in line.lower()
    ]


FENCE_RE = re.compile(r"^\s{0,3}(`{3,}|~{3,})")
HEADING_RE = re.compile(r"^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$")
LINK_RE = re.compile(r"!?\[(?:[^\[\]]|\[[^\]]*\])*\]\(\s*<?([^)\s>]+)>?(?:\s+\"[^\"]*\")?\s*\)")
CODE_SPAN_RE = re.compile(r"(`+)(?:(?!\1).)+?\1")
URL_SCHEME_RE = re.compile(r"^[a-z][a-z0-9+.-]*:", re.IGNORECASE)
SCRIPT_TOKEN_RE = re.compile(r"(?<![\w./-])(?:<skill-dir>/)?(scripts/[^\s`'\")\]>,;|]*)")
FENCE_INFO_RE = re.compile(r"^\s{0,3}(`{3,}|~{3,})\s*([^\s`]*)")
EXAMPLE_FENCE_LANGUAGES = frozenset({"markdown", "md"})


def strip_fenced_blocks(text: str) -> list[str]:
    """Return text's lines with every fenced code block blanked out."""
    lines: list[str] = []
    fence: str | None = None
    for line in text.splitlines():
        match = FENCE_RE.match(line)
        if fence is not None:
            if match and match.group(1)[0] == fence[0] and len(match.group(1)) >= len(fence):
                fence = None
            lines.append("")
        elif match:
            fence = match.group(1)
            lines.append("")
        else:
            lines.append(line)
    return lines


def slugify_heading(heading: str) -> str:
    """Return the GitHub anchor slug for a markdown heading's text."""
    text = re.sub(r"<[^>]+>", "", heading).strip().lower()
    return re.sub(r"[^\w\- ]", "", text).replace(" ", "-")


def heading_anchors(markdown_path: Path) -> set[str]:
    """Return every heading anchor in a markdown file, with GitHub's duplicate suffixes."""
    anchors: set[str] = set()
    seen: dict[str, int] = {}
    for line in strip_fenced_blocks(markdown_path.read_text(encoding="utf-8")):
        match = HEADING_RE.match(line)
        if not match:
            continue
        base = slugify_heading(match.group(2))
        count = seen.get(base, 0)
        seen[base] = count + 1
        anchors.add(base if count == 0 else f"{base}-{count}")
    return anchors


def _is_inside(root: Path, path: Path) -> bool:
    return path == root or root in path.parents


def _link_problem(root: Path, markdown_path: Path, target: str) -> str | None:
    if URL_SCHEME_RE.match(target):
        return None
    path_text, _, anchor = target.partition("#")
    resolved = (markdown_path.parent / path_text).resolve() if path_text else markdown_path
    if not _is_inside(root, resolved):
        return "leaves the skill folder"
    if not resolved.exists():
        return "target does not exist"
    if anchor and resolved.suffix == ".md" and anchor not in heading_anchors(resolved):
        return "anchor matches no heading"
    return None


def find_link_violations(skill_dir: Path) -> list[Violation]:
    """Return every relative markdown link or anchor that does not resolve inside skill_dir."""
    root = skill_dir.resolve()
    violations = []
    for markdown_path in sorted(root.rglob("*.md")):
        lines = strip_fenced_blocks(markdown_path.read_text(encoding="utf-8"))
        for number, line in enumerate(lines, 1):
            for target in LINK_RE.findall(CODE_SPAN_RE.sub("", line)):
                problem = _link_problem(root, markdown_path, target)
                if problem:
                    violations.append(Violation(markdown_path, number, "link closure", f"{target}: {problem}"))
    return violations


def script_path_candidates(line: str) -> list[str]:
    """Return the scripts/... paths a markdown line names, skipping placeholders and globs."""
    candidates = []
    for match in SCRIPT_TOKEN_RE.finditer(line):
        candidate = match.group(1).rstrip(".:")
        if not any(marker in candidate for marker in ("*", "<", "{", "...")):
            candidates.append(candidate)
    return candidates


def lines_outside_example_fences(text: str) -> list[tuple[int, str]]:
    """Return numbered lines, skipping fenced blocks labeled markdown, which quote example documents."""
    kept: list[tuple[int, str]] = []
    fence: str | None = None
    is_example = False
    for number, line in enumerate(text.splitlines(), 1):
        match = FENCE_INFO_RE.match(line)
        if fence is not None:
            if match and match.group(1)[0] == fence[0] and len(match.group(1)) >= len(fence) and not match.group(2):
                fence = None
            elif not is_example:
                kept.append((number, line))
            continue
        if match:
            fence, is_example = match.group(1), match.group(2).lower() in EXAMPLE_FENCE_LANGUAGES
            continue
        kept.append((number, line))
    return kept


def find_script_path_violations(skill_dir: Path) -> list[Violation]:
    """Return every scripts/... path in markdown that is missing or leaves skill_dir.

    Commands in code spans and in bash, sh, text, or unlabeled fences are
    checked. A fence labeled markdown quotes an example document, such as a
    walkthrough excerpt from another repository, so its paths are skipped.
    """
    root = skill_dir.resolve()
    violations = []
    for markdown_path in sorted(root.rglob("*.md")):
        for number, line in lines_outside_example_fences(markdown_path.read_text(encoding="utf-8")):
            for candidate in script_path_candidates(line):
                resolved = (root / candidate).resolve()
                if not _is_inside(root, resolved):
                    violations.append(Violation(markdown_path, number, "script path", f"{candidate}: leaves the skill folder"))
                elif not resolved.exists():
                    violations.append(Violation(markdown_path, number, "script path", f"{candidate}: does not exist"))
    return violations


def read_frontmatter(skill_md: Path) -> dict[str, str]:
    """Parse the flat `key: value` frontmatter block at the top of a SKILL.md."""
    lines = skill_md.read_text(encoding="utf-8").splitlines()
    if not lines or lines[0].strip() != "---":
        return {}
    fields: dict[str, str] = {}
    for line in lines[1:]:
        if line.strip() == "---":
            return fields
        key, separator, value = line.partition(":")
        if separator and not line.startswith((" ", "\t")):
            fields[key.strip()] = value.strip()
    return {}
