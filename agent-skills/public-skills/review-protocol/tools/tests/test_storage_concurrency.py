"""Tests for advisory lockfiles, stale eviction, atomic writes, and version gating."""

from __future__ import annotations

import json
import multiprocessing
import os
import stat
import sys
import tempfile
import time
import unittest
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parents[1]
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from review_store_lib import schema_validation, storage  # noqa: E402


def _append_worker(target_str: str, worker_id: int, num_threads: int) -> None:
    target = Path(target_str)
    for item_index in range(num_threads):
        def mutate(doc: dict) -> tuple[dict, None]:
            doc["threads"].append(
                {
                    "id": f"thr-{worker_id}-{item_index}",
                    "anchor": {"kind": "diff", "file": None, "side": "RIGHT", "start": None, "end": None},
                    "state": "open",
                    "outdated": False,
                    "category": "comment",
                    "messages": [
                        {
                            "id": f"msg-{worker_id}-{item_index}",
                            "author": f"w{worker_id}",
                            "authorRole": "agent",
                            "body": "hello",
                            "createdAt": "2026-12-06T12:00:00Z",
                            "updatedAt": "2026-12-06T12:00:00Z",
                        }
                    ],
                }
            )
            return doc, None

        storage.mutate_json_locked(
            target,
            kind="threads",
            default_factory=lambda: {"version": 1, "threads": []},
            mutator=mutate,
        )


class TestStorageConcurrency(unittest.TestCase):
    """Verify lock exclusivity, stale eviction, atomic replacement, and permissions."""

    def test_multiprocess_concurrent_writes_lose_no_records(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            target = Path(temp_dir) / "review" / "threads.json"
            spawn_context = multiprocessing.get_context("spawn")
            workers = [
                spawn_context.Process(target=_append_worker, args=(str(target), idx, 8))
                for idx in range(4)
            ]
            for worker in workers:
                worker.start()
            for worker in workers:
                worker.join(timeout=20)
                self.assertEqual(worker.exitcode, 0)

            payload = json.loads(target.read_text(encoding="utf-8"))
            self.assertEqual(len(payload["threads"]), 32)
            self.assertEqual(
                stat.S_IMODE(target.stat().st_mode), 0o600
            )
            self.assertEqual(
                stat.S_IMODE(target.parent.stat().st_mode), 0o700
            )
            leftovers = [
                entry for entry in target.parent.iterdir()
                if entry.name.endswith(".tmp") or entry.name.endswith(".lock")
            ]
            self.assertEqual(leftovers, [])

    def test_live_lock_times_out_with_holder_pid(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            target = Path(temp_dir) / "threads.json"
            lock_path = storage.build_lock_path(target)
            lock_path.write_text(json.dumps({"pid": 99999, "createdAt": "2026-12-06T12:00:00Z"}), encoding="utf-8")

            with self.assertRaises(storage.LockTimeoutError) as error_context:
                with storage.acquire_file_lock(lock_path, timeout_seconds=0.15, stale_seconds=30.0):
                    pass
            self.assertIn("99999", str(error_context.exception))

    def test_stale_lock_older_than_threshold_is_evicted(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            target = Path(temp_dir) / "threads.json"
            lock_path = storage.build_lock_path(target)
            lock_path.write_text(json.dumps({"pid": 12345, "createdAt": "2026-01-01T00:00:00Z"}), encoding="utf-8")
            old_time = time.time() - 60.0
            os.utime(lock_path, (old_time, old_time))

            with storage.acquire_file_lock(lock_path, timeout_seconds=1.0, stale_seconds=30.0):
                self.assertTrue(lock_path.exists())
            self.assertFalse(lock_path.exists())

    def test_future_version_file_is_refused_without_overwriting(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            target = Path(temp_dir) / "threads.json"
            original = '{"version": 2, "threads": [], "futureField": "keep"}\n'
            target.write_text(original, encoding="utf-8")

            with self.assertRaises(schema_validation.UnsupportedVersionError):
                storage.mutate_json_locked(
                    target,
                    kind="threads",
                    default_factory=lambda: {"version": 1, "threads": []},
                    mutator=lambda doc: (doc, None),
                )
            self.assertEqual(target.read_text(encoding="utf-8"), original)


if __name__ == "__main__":
    unittest.main()
