"""Advisory exclusive lockfiles (O_CREAT|O_EXCL) and atomic 0600 JSON storage."""

from __future__ import annotations

import errno
import json
import os
import secrets
import time
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, TypeVar

from review_store_lib import schema_validation

LOCK_TIMEOUT_SECONDS = 5.0
LOCK_STALE_SECONDS = 30.0
LOCK_RETRY_MIN_SECONDS = 0.025
LOCK_RETRY_MAX_SECONDS = 0.050

ResultT = TypeVar("ResultT")


class StorageError(RuntimeError):
    """Base error for review store persistence failures."""


class LockTimeoutError(StorageError):
    """Raised when an advisory lock cannot be acquired within timeout."""


class CorruptStateError(StorageError):
    """Raised when an existing state file fails JSON or schema validation."""


def utc_now_iso8601() -> str:
    """Return current UTC time formatted as RFC 3339 with trailing Z."""
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def build_lock_path(target_path: Path) -> Path:
    """Return sibling <stem>.lock path for target_path."""
    return target_path.with_suffix(".lock")


def ensure_secure_dir(directory: Path) -> None:
    """Create directory tree and set final directory permissions to 0700."""
    directory.mkdir(parents=True, exist_ok=True)
    os.chmod(directory, 0o700)


def _write_all(file_descriptor: int, payload: bytes) -> None:
    view = memoryview(payload)
    while view:
        written = os.write(file_descriptor, view)
        view = view[written:]


def _try_create_lock(lock_path: Path) -> bool:
    ensure_secure_dir(lock_path.parent)
    flags = os.O_CREAT | os.O_EXCL | os.O_WRONLY
    try:
        file_descriptor = os.open(lock_path, flags, 0o600)
    except OSError as exc:
        if exc.errno == errno.EEXIST:
            return False
        raise StorageError(f"could not create lock {lock_path}: {exc}") from exc
    payload = (json.dumps({"pid": os.getpid(), "createdAt": utc_now_iso8601()}) + "\n").encode("utf-8")
    try:
        _write_all(file_descriptor, payload)
        os.fsync(file_descriptor)
    finally:
        os.close(file_descriptor)
    return True


def _evict_if_stale(lock_path: Path, stale_seconds: float) -> bool:
    try:
        stat_result = lock_path.stat()
    except FileNotFoundError:
        return True
    if (time.time() - stat_result.st_mtime) <= stale_seconds:
        return False
    try:
        lock_path.unlink()
        return True
    except FileNotFoundError:
        return True
    except OSError:
        return False


def _read_lock_holder(lock_path: Path) -> str:
    try:
        data = json.loads(lock_path.read_text(encoding="utf-8"))
        pid = data.get("pid")
        created_at = data.get("createdAt")
        return f"pid={pid}, createdAt={created_at}"
    except (OSError, json.JSONDecodeError, AttributeError):
        return "unknown holder"


@contextmanager
def acquire_file_lock(
    lock_path: Path,
    *,
    timeout_seconds: float = LOCK_TIMEOUT_SECONDS,
    stale_seconds: float = LOCK_STALE_SECONDS,
) -> Iterator[None]:
    """Acquire exclusive advisory lockfile with stale eviction and bounded wait."""
    deadline = time.monotonic() + timeout_seconds
    retry_delay = LOCK_RETRY_MIN_SECONDS
    evicted_once = False
    while True:
        if _try_create_lock(lock_path):
            break
        if not evicted_once and _evict_if_stale(lock_path, stale_seconds):
            evicted_once = True
            continue
        if time.monotonic() >= deadline:
            holder = _read_lock_holder(lock_path)
            raise LockTimeoutError(
                f"timed out after {timeout_seconds:.1f}s waiting for {lock_path} ({holder})"
            )
        time.sleep(retry_delay)
        retry_delay = min(retry_delay * 1.25, LOCK_RETRY_MAX_SECONDS)
    try:
        yield
    finally:
        try:
            lock_path.unlink()
        except FileNotFoundError:
            pass


def _fsync_parent_dir(directory: Path) -> None:
    try:
        dir_fd = os.open(directory, os.O_RDONLY)
    except OSError:
        return
    try:
        os.fsync(dir_fd)
    except OSError:
        pass
    finally:
        os.close(dir_fd)


def atomic_write_json(target_path: Path, data: dict[str, Any]) -> None:
    """Atomically write pretty UTF-8 JSON with trailing newline and mode 0600."""
    ensure_secure_dir(target_path.parent)
    encoded = (json.dumps(data, indent=2) + "\n").encode("utf-8")
    nonce = secrets.token_hex(6)
    tmp_path = target_path.with_name(f".{target_path.name}.{os.getpid()}.{nonce}.tmp")
    file_descriptor = os.open(tmp_path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    try:
        _write_all(file_descriptor, encoded)
        os.fsync(file_descriptor)
    except Exception:
        os.close(file_descriptor)
        tmp_path.unlink(missing_ok=True)
        raise
    os.close(file_descriptor)
    os.replace(tmp_path, target_path)
    _fsync_parent_dir(target_path.parent)


def read_validated_json(
    target_path: Path,
    *,
    kind: str,
    default_factory: Callable[[], dict[str, Any]],
) -> dict[str, Any]:
    """Read target_path, enforcing version <= 1 and schema validity."""
    if not target_path.exists():
        return default_factory()
    try:
        raw_text = target_path.read_text(encoding="utf-8")
    except OSError as exc:
        raise CorruptStateError(f"could not read {target_path}: {exc}") from exc
    try:
        data = json.loads(raw_text)
    except json.JSONDecodeError as exc:
        raise CorruptStateError(
            f"invalid JSON in {target_path} at line {exc.lineno} col {exc.colno}: {exc.msg}"
        ) from exc
    schema_validation.check_envelope_version(data)
    errors = schema_validation.validate_document(kind, data)
    if errors:
        raise CorruptStateError(f"invalid {kind} file {target_path}: {'; '.join(errors)}")
    return data


def mutate_json_locked(
    target_path: Path,
    *,
    kind: str,
    default_factory: Callable[[], dict[str, Any]],
    mutator: Callable[[dict[str, Any]], tuple[dict[str, Any], ResultT]],
) -> ResultT:
    """Read, mutate, validate, and atomically write target_path under its lock."""
    lock_path = build_lock_path(target_path)
    with acquire_file_lock(lock_path):
        current = read_validated_json(target_path, kind=kind, default_factory=default_factory)
        updated, result = mutator(current)
        errors = schema_validation.validate_document(kind, updated)
        if errors:
            raise ValueError(f"mutation produced invalid {kind} document: {'; '.join(errors)}")
        atomic_write_json(target_path, updated)
        return result
