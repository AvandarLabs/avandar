"""Domain operations for threads, viewed state, guide coverage, and cleanup."""

from __future__ import annotations

import hashlib
import shutil
import uuid
from collections.abc import Mapping
from pathlib import Path
from typing import Any

from review_store_lib import addressing, schema_validation, storage


def _empty_threads() -> dict[str, Any]:
    return {"version": 1, "threads": []}


def _empty_viewed() -> dict[str, Any]:
    return {"version": 1, "files": {}}


def _new_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:12]}"


def _normalize_anchor(raw_anchor: Any) -> dict[str, Any]:
    if not isinstance(raw_anchor, dict):
        raise ValueError("thread anchor must be a JSON object")
    anchor = dict(raw_anchor)
    kind = anchor.get("kind")
    if kind in ("file", "diff"):
        anchor.setdefault("side", "RIGHT")
        anchor.setdefault("start", None)
        anchor.setdefault("end", None)
    if kind == "diff":
        anchor.setdefault("file", None)
    if kind == "range" and anchor.get("start") is not None and anchor.get("start") == anchor.get("end"):
        anchor["kind"] = "line"
    return anchor


def _normalize_message_input(raw_message: dict[str, Any], now_iso: str) -> dict[str, Any]:
    created_at = raw_message.get("createdAt") or now_iso
    updated_at = raw_message.get("updatedAt") or created_at
    return {
        "id": raw_message.get("id") or _new_id("msg"),
        "author": raw_message.get("author"),
        "authorRole": raw_message.get("authorRole"),
        "body": raw_message.get("body"),
        "createdAt": created_at,
        "updatedAt": updated_at,
    }


def _normalize_thread_input(raw_item: Any, now_iso: str) -> dict[str, Any]:
    if not isinstance(raw_item, dict):
        raise ValueError("each thread input must be a JSON object")
    raw_messages = raw_item.get("messages")
    if raw_messages is None:
        messages = [
            _normalize_message_input(
                {
                    "id": raw_item.get("messageId"),
                    "author": raw_item.get("author"),
                    "authorRole": raw_item.get("authorRole"),
                    "body": raw_item.get("body"),
                    "createdAt": raw_item.get("createdAt"),
                    "updatedAt": raw_item.get("updatedAt"),
                },
                now_iso,
            )
        ]
    elif isinstance(raw_messages, list) and raw_messages:
        messages = [_normalize_message_input(item, now_iso) for item in raw_messages]
    else:
        raise ValueError("messages must be a non-empty array when provided")
    thread: dict[str, Any] = {
        "id": raw_item.get("id") or _new_id("thr"),
        "anchor": _normalize_anchor(raw_item.get("anchor")),
        "state": raw_item.get("state", "open"),
        "outdated": raw_item.get("outdated", False),
        "category": raw_item.get("category"),
        "messages": messages,
    }
    if "severity" in raw_item:
        thread["severity"] = raw_item["severity"]
    return thread


def _collect_existing_ids(doc: dict[str, Any]) -> tuple[set[str], set[str]]:
    thread_ids: set[str] = set()
    message_ids: set[str] = set()
    for thread in doc["threads"]:
        thread_ids.add(thread["id"])
        for message in thread["messages"]:
            message_ids.add(message["id"])
    return thread_ids, message_ids


def list_threads(
    review_dir: Path,
    *,
    open_human_only: bool = False,
    file_path: str | None = None,
    category: str | None = None,
) -> dict[str, Any]:
    """Read threads.json and return filtered threads."""
    doc = storage.read_validated_json(
        review_dir / "threads.json", kind="threads", default_factory=_empty_threads
    )
    filtered = doc["threads"]
    if open_human_only:
        filtered = [
            thread
            for thread in filtered
            if thread["state"] == "open" and thread["messages"][-1]["authorRole"] == "human"
        ]
    if file_path is not None:
        filtered = [thread for thread in filtered if thread["anchor"].get("file") == file_path]
    if category is not None:
        filtered = [thread for thread in filtered if thread["category"] == category]
    return {"version": 1, "threads": filtered}


def create_threads(review_dir: Path, payload: Any) -> list[dict[str, Any]]:
    """Normalize, validate, and append one or more threads under threads.lock."""
    items = payload if isinstance(payload, list) else [payload]
    now_iso = storage.utc_now_iso8601()
    normalized = [_normalize_thread_input(item, now_iso) for item in items]

    def mutate(doc: dict[str, Any]) -> tuple[dict[str, Any], list[dict[str, Any]]]:
        existing_threads, existing_messages = _collect_existing_ids(doc)
        for thread in normalized:
            if thread["id"] in existing_threads:
                raise ValueError(f"duplicate thread id '{thread['id']}'")
            existing_threads.add(thread["id"])
            for message in thread["messages"]:
                if message["id"] in existing_messages:
                    raise ValueError(f"duplicate message id '{message['id']}'")
                existing_messages.add(message["id"])
        doc["threads"].extend(normalized)
        return doc, normalized

    return storage.mutate_json_locked(
        review_dir / "threads.json",
        kind="threads",
        default_factory=_empty_threads,
        mutator=mutate,
    )


def reply_to_thread(
    review_dir: Path,
    thread_id: str,
    *,
    author: str,
    author_role: str,
    body: str,
    message_id: str | None = None,
) -> dict[str, Any]:
    """Append a validated reply to thread_id under threads.lock."""
    now_iso = storage.utc_now_iso8601()
    new_message = {
        "id": message_id or _new_id("msg"),
        "author": author,
        "authorRole": author_role,
        "body": body,
        "createdAt": now_iso,
        "updatedAt": now_iso,
    }

    def mutate(doc: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
        _, existing_messages = _collect_existing_ids(doc)
        if new_message["id"] in existing_messages:
            raise ValueError(f"duplicate message id '{new_message['id']}'")
        for thread in doc["threads"]:
            if thread["id"] == thread_id:
                thread["messages"].append(new_message)
                return doc, thread
        raise KeyError(f"unknown thread id '{thread_id}'")

    return storage.mutate_json_locked(
        review_dir / "threads.json",
        kind="threads",
        default_factory=_empty_threads,
        mutator=mutate,
    )


def set_thread_state(review_dir: Path, thread_id: str, state: str) -> dict[str, Any]:
    """Update thread.state ('open' or 'resolved') under threads.lock."""
    if state not in schema_validation.ALLOWED_THREAD_STATES:
        raise ValueError(f"state must be 'open' or 'resolved' (got {state!r})")

    def mutate(doc: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
        for thread in doc["threads"]:
            if thread["id"] == thread_id:
                thread["state"] = state
                return doc, thread
        raise KeyError(f"unknown thread id '{thread_id}'")

    return storage.mutate_json_locked(
        review_dir / "threads.json",
        kind="threads",
        default_factory=_empty_threads,
        mutator=mutate,
    )


def compute_disk_content_hash(repo_root: Path, rel_path: str) -> str:
    """Compute 'sha256:<hex>' of repo_root/rel_path, or 'deleted' when absent."""
    if not addressing.is_safe_repo_path(rel_path):
        raise ValueError(f"path must be a safe repo-relative path (got {rel_path!r})")
    full_path = repo_root / rel_path
    if not full_path.exists():
        return "deleted"
    if full_path.is_symlink():
        digest = hashlib.sha256(str(full_path.readlink()).encode("utf-8")).hexdigest()
        return f"sha256:{digest}"
    digest = hashlib.sha256(full_path.read_bytes()).hexdigest()
    return f"sha256:{digest}"


def list_viewed(review_dir: Path) -> dict[str, Any]:
    """Read viewed.json, returning an empty v1 envelope when absent."""
    return storage.read_validated_json(
        review_dir / "viewed.json", kind="viewed", default_factory=_empty_viewed
    )


def _resolve_viewed_content_hash(
    state: str,
    prior: dict[str, Any] | None,
    repo_root: Path | None,
    rel_path: str,
    explicit_hash: str | None,
) -> str | None:
    if state == "VIEWED":
        if explicit_hash is not None:
            return explicit_hash
        return compute_disk_content_hash(repo_root, rel_path) if repo_root is not None else None
    if state == "UNVIEWED":
        return None
    if explicit_hash is not None:
        return explicit_hash
    return prior.get("contentHash") if prior else None


def set_viewed(
    review_dir: Path,
    repo_root: Path | None,
    rel_path: str,
    state: str,
    *,
    source: str = "local",
    content_hash: str | None = None,
) -> dict[str, Any]:
    """Update a single file's viewed entry under viewed.lock."""
    if not addressing.is_safe_repo_path(rel_path):
        raise ValueError(f"path must be a safe repo-relative path (got {rel_path!r})")
    if state not in schema_validation.ALLOWED_VIEWED_STATES:
        raise ValueError(f"state must be one of {sorted(schema_validation.ALLOWED_VIEWED_STATES)}")
    if source not in schema_validation.ALLOWED_VIEWED_SOURCES:
        raise ValueError(f"source must be 'local' or 'github' (got {source!r})")
    now_iso = storage.utc_now_iso8601()

    def mutate(doc: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
        resolved_hash = _resolve_viewed_content_hash(
            state, doc["files"].get(rel_path), repo_root, rel_path, content_hash
        )
        entry = {
            "state": state,
            "contentHash": resolved_hash,
            "updatedAt": now_iso,
            "source": source,
        }
        doc["files"][rel_path] = entry
        return doc, entry

    return storage.mutate_json_locked(
        review_dir / "viewed.json",
        kind="viewed",
        default_factory=_empty_viewed,
        mutator=mutate,
    )


def refresh_viewed(review_dir: Path, repo_root: Path) -> dict[str, list[str]]:
    """Demote VIEWED entries whose disk contentHash changed to DISMISSED."""
    now_iso = storage.utc_now_iso8601()

    def mutate(doc: dict[str, Any]) -> tuple[dict[str, Any], list[str]]:
        dismissed: list[str] = []
        for rel_path, entry in doc["files"].items():
            if entry["state"] != "VIEWED" or entry["contentHash"] is None:
                continue
            current_hash = compute_disk_content_hash(repo_root, rel_path)
            if current_hash != entry["contentHash"]:
                entry["state"] = "DISMISSED"
                entry["updatedAt"] = now_iso
                entry["source"] = "local"
                dismissed.append(rel_path)
        dismissed.sort()
        return doc, dismissed

    dismissed_paths = storage.mutate_json_locked(
        review_dir / "viewed.json",
        kind="viewed",
        default_factory=_empty_viewed,
        mutator=mutate,
    )
    return {"dismissed": dismissed_paths}


def _diff_files_for_comparison(repo_root: Path, comparison: str) -> set[str]:
    if comparison == "staged":
        lines = addressing.run_git(repo_root, ["diff", "--name-only", "--staged"]).stdout.splitlines()
        return {line for line in lines if line}
    if comparison in (".", "working"):
        args = ["diff", "--name-only", "HEAD"] if comparison == "." else ["diff", "--name-only"]
        tracked = addressing.run_git(repo_root, args).stdout.splitlines()
        untracked = addressing.run_git(
            repo_root, ["ls-files", "--others", "--exclude-standard"]
        ).stdout.splitlines()
        return {line for line in [*tracked, *untracked] if line}
    lines = addressing.run_git(repo_root, ["diff", "--name-only", f"{comparison}...HEAD"]).stdout.splitlines()
    return {line for line in lines if line}


def check_guide_coverage(
    repo_root: Path, guide_path: Path, comparison: str | None
) -> dict[str, Any]:
    """Validate guide.json schema and verify exact file coverage against git diff."""
    errors = schema_validation.validate_file("guide", guide_path)
    if errors:
        return {"ok": False, "validationErrors": errors, "missing": [], "extra": []}
    guide_doc = storage.read_validated_json(
        guide_path, kind="guide", default_factory=lambda: {}
    )
    active_comparison = comparison or guide_doc["comparison"]
    guide_paths = {
        file_entry["path"]
        for group in guide_doc["groups"]
        for file_entry in group["files"]
    }
    diff_paths = _diff_files_for_comparison(repo_root, active_comparison)
    missing = sorted(diff_paths - guide_paths)
    extra = sorted(guide_paths - diff_paths)
    return {
        "ok": not missing and not extra,
        "comparison": active_comparison,
        "guideCount": len(guide_paths),
        "diffCount": len(diff_paths),
        "missing": missing,
        "extra": extra,
    }


def cleanup_stale_branches(
    start_dir: Path,
    *,
    env: Mapping[str, str] | None = None,
    apply: bool = False,
    include_detached: bool = False,
) -> dict[str, Any]:
    """Find (and with apply=True, delete) branch directories absent from refs/heads."""
    repo_root = addressing.resolve_repo_root(start_dir)
    paths = addressing.resolve_review_paths_from_git(repo_root, None, env)
    repo_bucket = paths.xdg_state_root / paths.repo_key
    live_branch_keys = addressing.list_local_branch_keys(repo_root)
    stale_dirs: list[Path] = []
    if repo_bucket.is_dir():
        for child in sorted(repo_bucket.iterdir()):
            if child.is_symlink() or not child.is_dir() or child.name.startswith("."):
                continue
            if child.name.startswith("detached-") and not include_detached:
                continue
            if child.name not in live_branch_keys:
                stale_dirs.append(child)
    removed: list[str] = []
    if apply:
        for stale in stale_dirs:
            shutil.rmtree(stale)
            removed.append(str(stale))
    return {
        "repoBucket": str(repo_bucket),
        "apply": apply,
        "stale": [str(path) for path in stale_dirs],
        "removed": removed,
    }
