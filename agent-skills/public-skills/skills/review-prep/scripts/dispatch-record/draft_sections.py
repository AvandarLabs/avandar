"""Compare two versions of a walkthrough draft section by section.

`confirmation_sections` uses it to scope a style confirmation to the sections
edited since the round's first style check finished.
"""

from __future__ import annotations

import re
from itertools import accumulate

_HEADING_RE = re.compile(r"^\s{0,3}#{1,2}\s+(.*?)\s*#*\s*$")
_FENCE_RE = re.compile(r"^\s*(`{3,}|~{3,})")


def _fence_after(open_fence: str, line: str) -> str:
    """Return the fence marker open after `line`, given the one open before
    it, or "" outside a code fence.
    """
    fence_match = _FENCE_RE.match(line)
    if not fence_match:
        return open_fence
    marker = fence_match.group(1)
    if not open_fence:
        return marker
    is_closing = marker[0] == open_fence[0] and len(marker) >= len(open_fence)
    return "" if is_closing else open_fence


def _split_sections(text: str) -> list[tuple[str, str]]:
    """Split at the title and top-level sections outside code fences.

    Keep nested headings and their text with the numbered section that
    owns them, since labels like 'The Problem' can repeat.
    """
    lines = text.splitlines()
    fences_before = accumulate(lines, _fence_after, initial="")
    heading_rows = [
        (index, heading_match.group(1))
        for index, (line, open_fence) in enumerate(zip(lines, fences_before))
        if not open_fence and not _FENCE_RE.match(line) and (heading_match := _HEADING_RE.match(line))
    ]
    section_bounds = [(-1, ""), *heading_rows, (len(lines), "")]
    return [(heading, "\n".join(lines[start + 1 : end]).strip()) for (start, heading), (end, _) in zip(section_bounds, section_bounds[1:])]


def get_changed_sections_from_drafts(old_draft: str, new_draft: str) -> list[str]:
    """Return the headings in `new_draft` whose section is new or differs
    from `old_draft`.
    """
    old_body_by_heading = dict(_split_sections(old_draft))
    return [heading for heading, body in _split_sections(new_draft) if heading and old_body_by_heading.get(heading) != body]
