"""Integration tests for threads, viewed, guide coverage, and cleanup operations."""

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parents[1]
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from review_store_lib import addressing, operations  # noqa: E402


def _init_git_repo(repo_dir: Path) -> None:
    repo_dir.mkdir(parents=True, exist_ok=True)
    subprocess.run(["git", "init", "-b", "develop"], cwd=repo_dir, check=True, capture_output=True)
    subprocess.run(["git", "config", "user.email", "t@example.com"], cwd=repo_dir, check=True)
    subprocess.run(["git", "config", "user.name", "Test"], cwd=repo_dir, check=True)
    (repo_dir / "a.txt").write_text("base\n", encoding="utf-8")
    subprocess.run(["git", "add", "a.txt"], cwd=repo_dir, check=True)
    subprocess.run(["git", "commit", "-m", "base"], cwd=repo_dir, check=True, capture_output=True)


class TestThreadOperations(unittest.TestCase):
    """Test threads create, list, reply, set-state, normalization, and duplicate rejection."""

    def test_thread_create_reply_and_resolve_update_open_human_filter(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            review_dir = Path(temp_dir) / "review"
            created = operations.create_threads(
                review_dir,
                [
                    {
                        "anchor": {"kind": "range", "file": "src/a.ts", "side": "RIGHT", "start": 5, "end": 5},
                        "category": "comment",
                        "author": "jpsyx",
                        "authorRole": "human",
                        "body": "Why is this nullable?",
                    },
                    {
                        "anchor": {"kind": "file", "file": "src/b.ts"},
                        "category": "finding",
                        "severity": "medium",
                        "author": "claude",
                        "authorRole": "agent",
                        "body": "Missing guard.",
                    },
                ],
            )
            self.assertEqual(len(created), 2)
            self.assertEqual(created[0]["anchor"]["kind"], "line")
            self.assertEqual(created[1]["anchor"]["side"], "RIGHT")

            open_human = operations.list_threads(review_dir, open_human_only=True)
            self.assertEqual([thread["id"] for thread in open_human["threads"]], [created[0]["id"]])

            replied = operations.reply_to_thread(
                review_dir,
                created[0]["id"],
                author="claude",
                author_role="agent",
                body="Optional when draft is unsaved.",
            )
            self.assertEqual(len(replied["messages"]), 2)
            self.assertEqual(operations.list_threads(review_dir, open_human_only=True)["threads"], [])

            resolved = operations.set_thread_state(review_dir, created[0]["id"], "resolved")
            self.assertEqual(resolved["state"], "resolved")

    def test_duplicate_thread_or_message_id_is_rejected(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            review_dir = Path(temp_dir) / "review"
            operations.create_threads(
                review_dir,
                {
                    "id": "thr-fixed",
                    "anchor": {"kind": "diff"},
                    "category": "comment",
                    "author": "jpsyx",
                    "authorRole": "human",
                    "body": "first",
                    "messageId": "msg-fixed",
                },
            )
            with self.assertRaises(ValueError):
                operations.create_threads(
                    review_dir,
                    {
                        "id": "thr-fixed",
                        "anchor": {"kind": "diff"},
                        "category": "comment",
                        "author": "jpsyx",
                        "authorRole": "human",
                        "body": "dup",
                    },
                )
            with self.assertRaises(ValueError):
                operations.reply_to_thread(
                    review_dir,
                    "thr-fixed",
                    author="claude",
                    author_role="agent",
                    body="dup msg",
                    message_id="msg-fixed",
                )


class TestViewedGuideAndCleanup(unittest.TestCase):
    """Test viewed set/refresh, guide coverage, and stale-branch cleanup."""

    def test_viewed_refresh_demotes_modified_viewed_files_to_dismissed(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            repo_dir = Path(temp_dir) / "repo"
            review_dir = Path(temp_dir) / "review"
            repo_dir.mkdir()
            (repo_dir / "a.txt").write_text("v1\n", encoding="utf-8")
            (repo_dir / "b.txt").write_text("keep\n", encoding="utf-8")

            entry_a = operations.set_viewed(review_dir, repo_dir, "a.txt", "VIEWED", source="local")
            self.assertTrue(entry_a["contentHash"].startswith("sha256:"))
            entry_b = operations.set_viewed(review_dir, repo_dir, "b.txt", "UNVIEWED", source="local")
            self.assertIsNone(entry_b["contentHash"])
            self.assertEqual(entry_b["state"], "UNVIEWED")

            (repo_dir / "a.txt").write_text("v2\n", encoding="utf-8")
            refreshed = operations.refresh_viewed(review_dir, repo_dir)
            self.assertEqual(refreshed["dismissed"], ["a.txt"])
            state = operations.list_viewed(review_dir)
            self.assertEqual(state["files"]["a.txt"]["state"], "DISMISSED")
            self.assertEqual(state["files"]["b.txt"]["state"], "UNVIEWED")

    def test_guide_check_coverage_detects_exact_missing_and_extra(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            repo_dir = Path(temp_dir) / "repo"
            _init_git_repo(repo_dir)
            subprocess.run(["git", "checkout", "-b", "feat/x"], cwd=repo_dir, check=True, capture_output=True)
            (repo_dir / "a.txt").write_text("changed\n", encoding="utf-8")
            (repo_dir / "new.txt").write_text("added\n", encoding="utf-8")
            subprocess.run(["git", "add", "a.txt", "new.txt"], cwd=repo_dir, check=True)
            subprocess.run(["git", "commit", "-m", "feat"], cwd=repo_dir, check=True, capture_output=True)

            guide_path = Path(temp_dir) / "guide.json"
            guide_path.write_text(
                json.dumps(
                    {
                        "version": 1,
                        "comparison": "develop",
                        "generatedAt": "2026-12-06T12:00:00Z",
                        "groups": [
                            {
                                "n": 1,
                                "kind": "feature",
                                "name": "core",
                                "orient": "",
                                "files": [
                                    {"path": "a.txt", "tag": "edited"},
                                    {"path": "new.txt", "tag": "added"},
                                ],
                            }
                        ],
                    }
                ),
                encoding="utf-8",
            )
            ok_report = operations.check_guide_coverage(repo_dir, guide_path, "develop")
            self.assertTrue(ok_report["ok"])

            bad_guide = json.loads(guide_path.read_text(encoding="utf-8"))
            bad_guide["groups"][0]["files"] = [{"path": "a.txt", "tag": "edited"}, {"path": "ghost.txt", "tag": "extra"}]
            guide_path.write_text(json.dumps(bad_guide), encoding="utf-8")
            bad_report = operations.check_guide_coverage(repo_dir, guide_path, "develop")
            self.assertFalse(bad_report["ok"])
            self.assertEqual(bad_report["missing"], ["new.txt"])
            self.assertEqual(bad_report["extra"], ["ghost.txt"])

    def test_cleanup_preserves_live_dot_and_detached_dirs_by_default(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            repo_dir = Path(temp_dir) / "repo"
            state_home = Path(temp_dir) / "state"
            _init_git_repo(repo_dir)
            env = {"XDG_STATE_HOME": str(state_home), "HOME": str(Path(temp_dir) / "home")}
            paths = addressing.resolve_review_paths_from_git(repo_dir, "develop", env)
            repo_bucket = paths.xdg_state_root / paths.repo_key

            live_dir = repo_bucket / paths.branch_key / paths.scope_key
            stale_dir = repo_bucket / "feat-gone-12345678" / "dot"
            detached_dir = repo_bucket / "detached-abcdef123456-11223344" / "dot"
            private_dir = repo_bucket / ".viewer-private"
            for folder in (live_dir, stale_dir, detached_dir, private_dir):
                folder.mkdir(parents=True, exist_ok=True)

            dry = operations.cleanup_stale_branches(repo_dir, env=env, apply=False)
            self.assertEqual(dry["stale"], [str(stale_dir.parent)])
            self.assertTrue(stale_dir.exists())

            applied = operations.cleanup_stale_branches(repo_dir, env=env, apply=True)
            self.assertEqual(applied["removed"], [str(stale_dir.parent)])
            self.assertFalse(stale_dir.parent.exists())
            self.assertTrue(live_dir.exists())
            self.assertTrue(detached_dir.exists())
            self.assertTrue(private_dir.exists())

            with_detached = operations.cleanup_stale_branches(
                repo_dir, env=env, apply=True, include_detached=True
            )
            self.assertEqual(with_detached["removed"], [str(detached_dir.parent)])
            self.assertFalse(detached_dir.parent.exists())


if __name__ == "__main__":
    unittest.main()
