"""Read Git patch headers and group changed lines by declaration."""

import ast
import os
import re
from dataclasses import dataclass, field

# A top-level declaration in the common languages, at column 0. Indented lines
# never start a unit, so a method stays part of its class.
DECLARATION = re.compile(
    r"^(export\s+)?(default\s+)?(declare\s+)?(async\s+)?(abstract\s+)?"
    r"(function\*?|class|const|let|var|type|interface|enum|namespace|module"
    r"|def|fn|struct|trait|impl|mod|func"
    r"|pub(\([a-z]+\))?\s+(async\s+)?(fn|struct|enum|trait|const|mod|type|static))\b"
)
# A comment or blank line. One directly above a declaration documents it.
COMMENT_OR_BLANK = re.compile(r"^\s*$|^\s*(/\*|\*|//|#(?!include\b)|--)")
# An import or re-export statement, which may span several lines. A unit made
# only of these is not a unit.
IMPORT_STATEMENT = re.compile(
    r"""\bimport\s+(type\s+)?([\w*${}\s,]+?\s+from\s+)?['"][^'"]+['"]"""
    r"""|\bexport\s+(type\s+)?(\*(\s+as\s+\w+)?|\{[^}]*\})\s+from\s+['"][^'"]+['"]"""
    r"|\b(from\s+[\w.]+\s+)?import\s+(\([^)]*\)|[\w., ]+)"
    r"|\buse\s[^;]*;|#include\b[^\n]*"
)
HUNK = re.compile(r"^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@ ?(.*)$")

EXCLUSIONS = (
    (
        "tests",
        re.compile(
            r"(^|/)(tests?|__tests__|e2e|spec)/|\.(test|spec)\.[^/]+$"
            r"|(^|/)test_[^/]+\.py$|_test\.(go|py)$"
        ),
    ),
    (
        "generated",
        re.compile(
            r"\.gen\.|(^|/)generated/|\.po$|\.snap$|\.min\.(js|css)$|(^|/)dist/"
        ),
    ),
    (
        "lockfiles",
        re.compile(
            r"(^|/)(pnpm-lock\.yaml|package-lock\.json|yarn\.lock|Cargo\.lock"
            r"|poetry\.lock|uv\.lock|Gemfile\.lock|go\.sum|bun\.lockb?)$"
        ),
    ),
)


@dataclass
class Unit:
    """One declaration and its changed lines on each side of a patch."""

    path: str
    name: str
    added: int = 0
    removed: int = 0
    new_start: int | None = None
    new_end: int | None = None
    old_start: int | None = None
    old_end: int | None = None
    lines: list = field(default_factory=list, repr=False, compare=False)

    def touch_new(self, line_number, text):
        """Record one added line."""
        self.added += 1
        self.new_start = min(self.new_start or line_number, line_number)
        self.new_end = max(self.new_end or line_number, line_number)
        self.lines.append(text)

    def touch_old(self, line_number, text):
        """Record one removed line."""
        self.removed += 1
        self.old_start = min(self.old_start or line_number, line_number)
        self.old_end = max(self.old_end or line_number, line_number)
        self.lines.append(text)


def excluded_category(path):
    """The exclusion category a path falls in, or None for a source file."""
    for category, pattern in EXCLUSIONS:
        if pattern.search(path):
            return category
    return None


def _header_path(line):
    path = line[4:].removesuffix("\t")
    if path.startswith('"'):
        path = os.fsdecode(ast.literal_eval(path).encode("latin-1"))
    if path == "/dev/null":
        return None
    return path[2:] if path.startswith(("a/", "b/")) else path


class _DiffParser:
    def __init__(self):
        self.units = {}
        self.path = None
        self.current = None
        self.in_header = False
        self.old_line = 0
        self.new_line = 0
        # Wait to attach comments until their following code line is known.
        self.pending = []

    def _unit_named(self, name):
        key = (self.path, name)
        if key not in self.units:
            self.units[key] = Unit(self.path, name)
        return self.units[key]

    def _touch(self, sign, line_number, body):
        if sign == "+":
            self.current.touch_new(line_number, body)
        else:
            self.current.touch_old(line_number, body)

    def _flush(self):
        for sign, number, body in self.pending:
            self._touch(sign, number, body)
        self.pending.clear()

    def _start_declaration(self, body):
        # Blank lines above the comment block still belong to the preceding unit.
        first_comment = next(
            (index for index, (_, _, text) in enumerate(self.pending) if text.strip()),
            len(self.pending),
        )
        documenting = self.pending[first_comment:]
        del self.pending[first_comment:]
        self._flush()
        self.current = self._unit_named(body.strip())
        self.pending.extend(documenting)

    def _consume_hunk_line(self, line):
        if self.current is None or not line or line.startswith("\\"):
            return
        sign, body = line[0], line[1:]
        if sign not in "+-":
            self._flush()
            self.old_line += 1
            self.new_line += 1
            return
        line_number = self.new_line if sign == "+" else self.old_line
        if COMMENT_OR_BLANK.match(body):
            self.pending.append((sign, line_number, body))
        else:
            if DECLARATION.match(body):
                self._start_declaration(body)
            self._flush()
            self._touch(sign, line_number, body)
        if sign == "+":
            self.new_line += 1
        else:
            self.old_line += 1

    def consume(self, line):
        if line.startswith("diff --git "):
            self._flush()
            self.path, self.current, self.in_header = None, None, True
            return
        if self.in_header and line.startswith(("--- ", "+++ ")):
            self.path = _header_path(line) or self.path
            return
        hunk = HUNK.match(line)
        if hunk:
            self._flush()
            self.in_header = False
            self.old_line, self.new_line = int(hunk.group(1)), int(hunk.group(3))
            self.current = self._unit_named(hunk.group(5).strip() or "(top of file)")
        else:
            self._consume_hunk_line(line)

    def finish(self):
        self._flush()
        return [unit for unit in self.units.values() if unit.lines and not _only_imports(unit)]


def parse_diff(text):
    """Return changed units from a unified patch in order of first appearance."""
    parser = _DiffParser()
    for line in text.splitlines():
        parser.consume(line)
    return parser.finish()


def _only_imports(unit):
    remaining = IMPORT_STATEMENT.sub("", "\n".join(unit.lines))
    return not remaining.strip(" \t\n;")
