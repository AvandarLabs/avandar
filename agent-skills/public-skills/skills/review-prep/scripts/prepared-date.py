#!/usr/bin/env python3
"""Print the walkthrough's prepared-date line.

The line is the first line after the H1, before the Blast radius callout.
It names the local calendar day this walkthrough run finishes: month, day,
and year, with no time of day. An inline <small> sets it two points under
the body size and leaves the body's space beneath it, so the date sits with
the title and stays clear of the callout.

Usage:
    prepared-date.py

Exit 0. The date is the machine's local date at the moment of the run.
Month names are English, so the line does not follow the locale.
"""

from datetime import date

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


def render_prepared_date(when: date) -> str:
    """The one line a walkthrough pastes under its title."""
    return f"<small>Prepared {MONTHS[when.month - 1]} {when.day}, {when.year}</small>"


def main() -> int:
    """Print today's prepared-date line."""
    print(render_prepared_date(date.today()))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
