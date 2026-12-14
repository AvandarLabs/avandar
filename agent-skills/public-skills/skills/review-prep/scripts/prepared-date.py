#!/usr/bin/env python3
"""Print the walkthrough's prepared-date line, or refresh it in a draft.

The line is the first line after the H1, before the Blast radius callout.
It names the local calendar day this walkthrough run finishes: month, day,
and year, with no time of day. An inline <small> sets it two points under
the body size and leaves the body's space beneath it, so the date sits with
the title and stays clear of the callout.

Usage:
    prepared-date.py
    prepared-date.py --update <draft>

With no arguments it prints today's line. With --update it rewrites the
prepared-date line under the draft's title to today's date and changes
nothing else, so the controller can refresh the date immediately before
publishing without reading the draft.

Exit 0 on success, 1 when --update finds no prepared-date line directly
under the title, and 2 on a usage error. The date is the machine's local
date at the moment of the run. Month names are English, so the line does
not follow the locale.
"""

import argparse
import re
import sys
from datetime import date
from pathlib import Path

MONTHS = (
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
)

_PREPARED_DATE_LINE_RE = re.compile(r"^<small>Prepared [^<]*</small>$")


class MissingPreparedDateError(Exception):
    """The draft has no prepared-date line as its first line after the H1."""


def render_prepared_date(when: date) -> str:
    """The one line a walkthrough pastes under its title."""
    return f"<small>Prepared {MONTHS[when.month - 1]} {when.day}, {when.year}</small>"


def update_prepared_date(draft: Path, when: date) -> None:
    """Rewrite the prepared-date line under the draft's H1 to the given day.

    Only the first non-blank line after the title is considered, so a quoted
    prepared-date line elsewhere in the body is never touched.
    """
    lines = draft.read_text(encoding="utf-8").split("\n")
    content_indexes = [index for index, line in enumerate(lines) if line.strip()]
    if len(content_indexes) < 2 or not lines[content_indexes[0]].startswith("# "):
        raise MissingPreparedDateError(f"{draft} does not open with an H1 title and a line under it.")
    date_index = content_indexes[1]
    if not _PREPARED_DATE_LINE_RE.fullmatch(lines[date_index].strip()):
        raise MissingPreparedDateError(f"{draft} has no prepared-date line directly under its title.")
    lines[date_index] = render_prepared_date(when)
    draft.write_text("\n".join(lines), encoding="utf-8")


def main(argv: list[str]) -> int:
    """Print today's prepared-date line, or refresh it in the named draft."""
    parser = argparse.ArgumentParser(prog="prepared-date.py", description="Print or refresh the walkthrough's prepared-date line.")
    parser.add_argument("--update", metavar="<draft>", help="rewrite the prepared-date line under the draft's title to today")
    args = parser.parse_args(argv)
    if args.update is None:
        print(render_prepared_date(date.today()))
        return 0
    try:
        update_prepared_date(Path(args.update), date.today())
    except MissingPreparedDateError as error:
        print(f"prepared-date.py: {error} Paste the line prepared-date.py prints under the title, then run --update again.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
