"""The limits the orchestration contract puts on which dispatch a walkthrough
round may start next.

`start` calls `check_can_start` before it opens a dispatch, and takes the
role's tier, brief, and route from `ROLES` and `ROUTES`. `build_parser`
offers the `ROLES` keys as the `--role` choices, and `summary` counts the
round against `MAX_DISPATCHES`.
"""

from __future__ import annotations

from typing import Any

# Each role's tier and the brief file, relative to the skill directory.
ROLES: dict[str, tuple[str, str]] = {
    "author": ("author", "roles/author.md"),
    "background": ("author", "walkthrough/pass-background.md"),
    "clarity": ("reader", "walkthrough/pass-clarity.md"),
    "reviser": ("author", "roles/reviser.md"),
    "content-review": ("verifier", "walkthrough/pass-content-review.md"),
    "open-questions": ("author", "roles/open-questions.md"),
    "style": ("reader", "walkthrough/pass-style-check.md"),
    "thread-writer": ("author", "roles/thread-writer.md"),
}

# Attempts a role may make in a row before `check_can_start` refuses one.
MAX_ATTEMPTS = 3

# Dispatches a round may start before `check_can_start` refuses one more.
MAX_DISPATCHES = 14

# The route of each attempt in a row, the first attempt's route first.
ROUTES = ("tier", "retry", "escalation")

# The pass tiers a round may begin with. A small round skips the background
# and clarity passes, because the author writes their sections itself.
PASS_TIERS = ("small", "full")
_SMALL_TIER_SKIPPED_ROLES = ("background", "clarity")

# A dispatch may start only after the role it follows has finished `done`, and,
# where a second role is named, after a `done` of that second role. The
# content review checks the first reviser's rewrites, so it waits for a
# reviser that finished after the clarity pass.
_PREDECESSORS: dict[str, tuple[str, str | None]] = {
    "background": ("author", None),
    "clarity": ("background", None),
    "content-review": ("reviser", "clarity"),
    "open-questions": ("content-review", None),
    "style": ("open-questions", None),
}


class RefusalError(Exception):
    """A dispatch the orchestration contract forbids, or an unreadable
    record. `main` prints the message and its `remedy`, then exits 1.
    """

    def __init__(self, message: str, remedy: str) -> None:
        super().__init__(message)
        self.remedy = remedy


def _last_done_index(record: dict[str, Any], role: str) -> int:
    """Return the position of this role's last `done` dispatch, or -1."""
    positions = [index for index, entry in enumerate(record["dispatches"]) if entry["role"] == role and entry["outcome"] == "done"]
    return positions[-1] if positions else -1


def _attempt_for(record: dict[str, Any], role: str) -> int:
    """Return this role's attempt number: its failures since its last
    success, plus one.
    """
    entries_since_done = record["dispatches"][_last_done_index(record, role) + 1 :]
    return 1 + sum(1 for entry in entries_since_done if entry["role"] == role)


def _predecessor_for(record: dict[str, Any], role: str) -> tuple[str, str | None] | None:
    """Return the role a pass waits for in this round's pass tier, and the
    role it must finish after, or None when the pass waits for nothing.
    """
    if role == "content-review" and record["passTier"] == "small":
        return ("author", None)
    # Open questions are optional, so a round that can no longer ask for them
    # still gets its style check.
    if role == "style" and _attempt_for(record, "open-questions") > MAX_ATTEMPTS:
        return _PREDECESSORS["open-questions"]
    return _PREDECESSORS.get(role)


def _predecessor_missing(record: dict[str, Any], role: str) -> str | None:
    """Return what a pass still waits for, or None when it may start."""
    predecessors = _predecessor_for(record, role)
    if predecessors is None:
        return None
    predecessor, after_role = predecessors
    floor = _last_done_index(record, after_role) if after_role else -1
    if after_role and floor < 0:
        return f"a {after_role} dispatch that finished done"
    if _last_done_index(record, predecessor) <= floor:
        return f"a {predecessor} dispatch that finished done" + (f" after the {after_role} pass" if after_role else "")
    return None


def check_can_start(record: dict[str, Any], role: str) -> int:
    """Refuse a start the contract forbids; return the attempt number."""
    open_entry = next((entry for entry in record["dispatches"] if entry["outcome"] is None), None)
    if open_entry:
        raise RefusalError(f"Dispatch {open_entry['id']} ({open_entry['role']}) is still open.", "Finish it with its outcome before starting another.")
    if len(record["dispatches"]) >= MAX_DISPATCHES:
        raise RefusalError(f"The round has reached its cap of {MAX_DISPATCHES} dispatches.", "Stop the round and report what failed and the user's choices.")
    if record["passTier"] == "small" and role in _SMALL_TIER_SKIPPED_ROLES:
        raise RefusalError(f"The small pass tier skips the {role} pass.", "The author writes its section in a small round. Run the content review next.")
    attempt = _attempt_for(record, role)
    if attempt > MAX_ATTEMPTS:
        raise RefusalError(f"The {role} role has failed {MAX_ATTEMPTS} times in a row.", "Stop this phase and report what failed and the user's choices.")
    missing_requirement = _predecessor_missing(record, role)
    if missing_requirement:
        raise RefusalError(f"The {role} pass needs {missing_requirement}.", "Run that dispatch first.")
    return attempt
