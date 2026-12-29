"""Pure v1 envelope and cross-field schema validators for protocol JSON files."""

from __future__ import annotations

import json
import re
from datetime import datetime
from pathlib import Path
from typing import Any

from review_store_lib.addressing import is_safe_repo_path

SUPPORTED_VERSION = 1
ALLOWED_ANCHOR_KINDS = frozenset({"line", "range", "file", "diff"})
ALLOWED_SIDES = frozenset({"LEFT", "RIGHT"})
ALLOWED_THREAD_STATES = frozenset({"open", "resolved"})
ALLOWED_CATEGORIES = frozenset({"comment", "finding", "explainer"})
ALLOWED_SEVERITIES = frozenset({"critical", "high", "medium", "low", "nit"})
ALLOWED_ROLES = frozenset({"human", "agent"})
ALLOWED_VIEWED_STATES = frozenset({"VIEWED", "UNVIEWED", "DISMISSED"})
ALLOWED_VIEWED_SOURCES = frozenset({"local", "github"})

_ISO_TZ_RE = re.compile(
    r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$"
)
_COMMIT_OID_RE = re.compile(r"^(?:[0-9a-f]{40}|[0-9a-f]{64})$")
_SHA256_HASH_RE = re.compile(r"^sha256:[0-9a-f]{64}$")


class UnsupportedVersionError(ValueError):
    """Raised when a state file declares a newer version than v1."""


def is_positive_int(value: Any) -> bool:
    """Return True iff value is a positive integer (excluding booleans)."""
    return isinstance(value, int) and not isinstance(value, bool) and value >= 1


def is_nonempty_str(value: Any) -> bool:
    """Return True iff value is a string containing non-whitespace characters."""
    return isinstance(value, str) and bool(value.strip())


def is_iso8601_with_tz(value: Any) -> bool:
    """Return True iff value is a valid RFC 3339 / ISO-8601 timestamp with timezone."""
    if not isinstance(value, str) or not _ISO_TZ_RE.match(value):
        return False
    try:
        datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return False
    return True


def check_envelope_version(data: Any) -> list[str]:
    """Validate top-level object and version == 1; raise UnsupportedVersionError if > 1."""
    if not isinstance(data, dict):
        return ["top-level value must be a JSON object"]
    version = data.get("version")
    if isinstance(version, bool) or not isinstance(version, int):
        return ["missing or non-integer 'version' field (expected 1)"]
    if version > SUPPORTED_VERSION:
        raise UnsupportedVersionError(
            f"file uses format version {version}, but this tool supports up to "
            f"version {SUPPORTED_VERSION} (upgrade before writing)"
        )
    if version < SUPPORTED_VERSION:
        return [f"unsupported format version {version} (expected {SUPPORTED_VERSION})"]
    return []


def _check_allowed_keys(
    mapping: dict[str, Any], allowed: frozenset[str], where: str, errors: list[str]
) -> None:
    for key in sorted(mapping.keys() - allowed):
        errors.append(f"{where}: unknown field '{key}'")


def _validate_anchor(anchor: Any, where: str, errors: list[str]) -> None:
    if not isinstance(anchor, dict):
        errors.append(f"{where}.anchor: must be an object")
        return
    _check_allowed_keys(
        anchor,
        frozenset({"kind", "file", "side", "start", "end", "commit", "snapshot"}),
        f"{where}.anchor",
        errors,
    )
    kind = anchor.get("kind")
    if kind not in ALLOWED_ANCHOR_KINDS:
        errors.append(f"{where}.anchor.kind: must be one of {sorted(ALLOWED_ANCHOR_KINDS)}")
        return
    if anchor.get("side") not in ALLOWED_SIDES:
        errors.append(f"{where}.anchor.side: must be 'LEFT' or 'RIGHT'")
    commit = anchor.get("commit")
    if commit is not None and (not isinstance(commit, str) or not _COMMIT_OID_RE.match(commit)):
        errors.append(f"{where}.anchor.commit: must be null or 40/64 lowercase hex chars")
    snapshot = anchor.get("snapshot")
    if snapshot is not None and not isinstance(snapshot, str):
        errors.append(f"{where}.anchor.snapshot: must be null or string")
    _validate_anchor_bounds(anchor, kind, where, errors)


def _validate_anchor_bounds(
    anchor: dict[str, Any], kind: str, where: str, errors: list[str]
) -> None:
    file_path = anchor.get("file")
    start = anchor.get("start")
    end = anchor.get("end")
    if kind == "diff":
        if file_path is not None:
            errors.append(f"{where}.anchor.file: must be null for 'diff' anchor")
    elif not is_safe_repo_path(file_path):
        errors.append(f"{where}.anchor.file: must be a safe repo-relative path")

    if kind in ("file", "diff"):
        if start is not None or end is not None:
            errors.append(f"{where}.anchor: start and end must be null for '{kind}' anchor")
        return

    if not is_positive_int(start) or not is_positive_int(end):
        errors.append(f"{where}.anchor: start and end must be positive integers for '{kind}'")
        return
    if kind == "line" and end != start:
        errors.append(f"{where}.anchor.end: must equal start ({start}) for 'line' anchor")
    if kind == "range" and start >= end:
        errors.append(f"{where}.anchor.start: must be strictly less than end for 'range' anchor")


def _validate_message(
    message: Any, where: str, seen_message_ids: set[str], errors: list[str]
) -> None:
    if not isinstance(message, dict):
        errors.append(f"{where}: must be an object")
        return
    _check_allowed_keys(
        message,
        frozenset({"id", "author", "authorRole", "body", "createdAt", "updatedAt"}),
        where,
        errors,
    )
    message_id = message.get("id")
    if not is_nonempty_str(message_id):
        errors.append(f"{where}.id: must be a non-empty string")
    elif message_id in seen_message_ids:
        errors.append(f"{where}.id: duplicate message id '{message_id}'")
    else:
        seen_message_ids.add(message_id)
    if not is_nonempty_str(message.get("author")):
        errors.append(f"{where}.author: must be a non-empty string")
    if message.get("authorRole") not in ALLOWED_ROLES:
        errors.append(f"{where}.authorRole: must be 'human' or 'agent'")
    if not is_nonempty_str(message.get("body")):
        errors.append(f"{where}.body: must be a non-empty string")
    for field_name in ("createdAt", "updatedAt"):
        if not is_iso8601_with_tz(message.get(field_name)):
            errors.append(f"{where}.{field_name}: must be a valid ISO-8601 timestamp with timezone")


def _validate_thread(
    thread: Any,
    where: str,
    seen_thread_ids: set[str],
    seen_message_ids: set[str],
    errors: list[str],
) -> None:
    if not isinstance(thread, dict):
        errors.append(f"{where}: must be an object")
        return
    _check_allowed_keys(
        thread,
        frozenset({"id", "anchor", "state", "outdated", "category", "severity", "messages"}),
        where,
        errors,
    )
    thread_id = thread.get("id")
    if not is_nonempty_str(thread_id):
        errors.append(f"{where}.id: must be a non-empty string")
    elif thread_id in seen_thread_ids:
        errors.append(f"{where}.id: duplicate thread id '{thread_id}'")
    else:
        seen_thread_ids.add(thread_id)
    _validate_anchor(thread.get("anchor"), where, errors)
    if thread.get("state") not in ALLOWED_THREAD_STATES:
        errors.append(f"{where}.state: must be 'open' or 'resolved'")
    if not isinstance(thread.get("outdated"), bool):
        errors.append(f"{where}.outdated: must be a boolean")
    if thread.get("category") not in ALLOWED_CATEGORIES:
        errors.append(f"{where}.category: must be one of {sorted(ALLOWED_CATEGORIES)}")
    severity = thread.get("severity")
    if severity is not None and severity not in ALLOWED_SEVERITIES:
        errors.append(f"{where}.severity: must be null or one of {sorted(ALLOWED_SEVERITIES)}")
    messages = thread.get("messages")
    if not isinstance(messages, list) or not messages:
        errors.append(f"{where}.messages: must be a non-empty array")
        return
    for message_index, message in enumerate(messages):
        _validate_message(message, f"{where}.messages[{message_index}]", seen_message_ids, errors)


def validate_threads_document(data: Any) -> list[str]:
    """Validate a decoded threads.json object against all v1 rules."""
    try:
        errors = check_envelope_version(data)
    except UnsupportedVersionError as exc:
        return [str(exc)]
    if errors:
        return errors
    _check_allowed_keys(data, frozenset({"version", "threads"}), "root", errors)
    threads = data.get("threads")
    if not isinstance(threads, list):
        errors.append("root.threads: must be an array")
        return errors
    seen_thread_ids: set[str] = set()
    seen_message_ids: set[str] = set()
    for thread_index, thread in enumerate(threads):
        _validate_thread(
            thread, f"threads[{thread_index}]", seen_thread_ids, seen_message_ids, errors
        )
    return errors


def _is_valid_content_hash(value: Any) -> bool:
    if value is None or value == "deleted":
        return True
    return isinstance(value, str) and bool(_SHA256_HASH_RE.match(value))


def validate_viewed_document(data: Any) -> list[str]:
    """Validate a decoded viewed.json object against all v1 rules."""
    try:
        errors = check_envelope_version(data)
    except UnsupportedVersionError as exc:
        return [str(exc)]
    if errors:
        return errors
    _check_allowed_keys(data, frozenset({"version", "files"}), "root", errors)
    files = data.get("files")
    if not isinstance(files, dict):
        errors.append("root.files: must be an object")
        return errors
    for path_key, entry in files.items():
        where = f"files[{path_key!r}]"
        if not is_safe_repo_path(path_key):
            errors.append(f"{where}: key must be a safe repo-relative path")
        if not isinstance(entry, dict):
            errors.append(f"{where}: must be an object")
            continue
        _check_allowed_keys(
            entry, frozenset({"state", "contentHash", "updatedAt", "source"}), where, errors
        )
        if entry.get("state") not in ALLOWED_VIEWED_STATES:
            errors.append(f"{where}.state: must be one of {sorted(ALLOWED_VIEWED_STATES)}")
        if "contentHash" not in entry or not _is_valid_content_hash(entry.get("contentHash")):
            errors.append(f"{where}.contentHash: must be null, 'deleted', or 'sha256:<64-hex>'")
        if not is_iso8601_with_tz(entry.get("updatedAt")):
            errors.append(f"{where}.updatedAt: must be a valid ISO-8601 timestamp with timezone")
        if entry.get("source") not in ALLOWED_VIEWED_SOURCES:
            errors.append(f"{where}.source: must be 'local' or 'github'")
    return errors


def _validate_guide_file(
    entry: Any, file_location: str, seen_file_paths: set[str], errors: list[str]
) -> None:
    if not isinstance(entry, dict):
        errors.append(f"{file_location}: must be an object")
        return
    _check_allowed_keys(entry, frozenset({"path", "tag"}), file_location, errors)
    file_path = entry.get("path")
    if not is_safe_repo_path(file_path):
        errors.append(f"{file_location}.path: must be a safe repo-relative path")
    elif file_path in seen_file_paths:
        errors.append(f"{file_location}.path: duplicate file path '{file_path}'")
    else:
        seen_file_paths.add(file_path)
    if not isinstance(entry.get("tag"), str):
        errors.append(f"{file_location}.tag: must be a string")


def _validate_guide_group(
    group: Any,
    where: str,
    seen_group_numbers: set[int],
    seen_file_paths: set[str],
    errors: list[str],
) -> None:
    if not isinstance(group, dict):
        errors.append(f"{where}: must be an object")
        return
    _check_allowed_keys(
        group, frozenset({"n", "kind", "ticket", "name", "orient", "files"}), where, errors
    )
    group_number = group.get("n")
    if not is_positive_int(group_number):
        errors.append(f"{where}.n: must be a positive integer")
    elif group_number in seen_group_numbers:
        errors.append(f"{where}.n: duplicate group number {group_number}")
    else:
        seen_group_numbers.add(group_number)
    if not is_nonempty_str(group.get("kind")):
        errors.append(f"{where}.kind: must be a non-empty string")
    ticket = group.get("ticket")
    if ticket is not None and not is_nonempty_str(ticket):
        errors.append(f"{where}.ticket: must be null or a non-empty string")
    if not is_nonempty_str(group.get("name")):
        errors.append(f"{where}.name: must be a non-empty string")
    if not isinstance(group.get("orient"), str):
        errors.append(f"{where}.orient: must be a string")
    files = group.get("files")
    if not isinstance(files, list):
        errors.append(f"{where}.files: must be an array")
        return
    for file_index, entry in enumerate(files):
        _validate_guide_file(entry, f"{where}.files[{file_index}]", seen_file_paths, errors)


def validate_guide_document(data: Any) -> list[str]:
    """Validate a decoded guide.json object against all v1 rules."""
    try:
        errors = check_envelope_version(data)
    except UnsupportedVersionError as exc:
        return [str(exc)]
    if errors:
        return errors
    _check_allowed_keys(
        data, frozenset({"version", "comparison", "generatedAt", "groups"}), "root", errors
    )
    if not is_nonempty_str(data.get("comparison")):
        errors.append("root.comparison: must be a non-empty string")
    if not is_iso8601_with_tz(data.get("generatedAt")):
        errors.append("root.generatedAt: must be a valid ISO-8601 timestamp with timezone")
    groups = data.get("groups")
    if not isinstance(groups, list):
        errors.append("root.groups: must be an array")
        return errors
    seen_group_numbers: set[int] = set()
    seen_file_paths: set[str] = set()
    for group_index, group in enumerate(groups):
        _validate_guide_group(
            group, f"groups[{group_index}]", seen_group_numbers, seen_file_paths, errors
        )
    return errors


def validate_document(kind: str, data: Any) -> list[str]:
    """Dispatch validation by schema kind ('threads', 'viewed', or 'guide')."""
    if kind == "threads":
        return validate_threads_document(data)
    if kind == "viewed":
        return validate_viewed_document(data)
    if kind == "guide":
        return validate_guide_document(data)
    raise ValueError(f"Unknown schema kind: {kind!r}")


def validate_file(kind: str, path: Path) -> list[str]:
    """Read path as UTF-8 JSON and validate it against kind."""
    try:
        raw_text = path.read_text(encoding="utf-8")
    except OSError as exc:
        return [f"could not read {path}: {exc}"]
    try:
        data = json.loads(raw_text)
    except json.JSONDecodeError as exc:
        return [f"invalid JSON at line {exc.lineno} col {exc.colno}: {exc.msg}"]
    return validate_document(kind, data)
