"""Tests for review-summary.py, run in temporary Git repositories and XDG state."""

from __future__ import annotations

import importlib.util
import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parents[1]
GIT_IDENTITY = ("-c", "user.name=Review Prep Test", "-c", "user.email=review-prep-test@example.com")
CLEAN_ENV = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}


def _load(module_name: str, file_name: str):
    spec = importlib.util.spec_from_file_location(module_name, SCRIPTS_DIR / file_name)
    module = importlib.util.module_from_spec(spec)
    sys.modules[module_name] = module
    spec.loader.exec_module(module)
    return module


review_summary = _load("review_summary", "review-summary.py")


def git(repo: Path, *args: str) -> None:
    subprocess.run(["git", *GIT_IDENTITY, *args], cwd=repo, env=CLEAN_ENV, check=True, capture_output=True, text=True)


def line_thread(path: str, line: int, role: str = "agent", category: str = "explainer", state: str = "open") -> dict:
    return {
        "anchor": {"kind": "line", "file": path, "side": "RIGHT", "start": line, "end": line},
        "category": category,
        "state": state,
        "author": "claude" if role == "agent" else "jpsyx",
        "authorRole": role,
        "body": "Body.",
    }


class ReviewSummaryTests(unittest.TestCase):
    def setUp(self) -> None:
        self._temp_dir = tempfile.TemporaryDirectory()
        self.root = Path(self._temp_dir.name)
        self.repo = self.root / "repo"
        self.repo.mkdir()
        git(self.repo, "init", "-b", "develop")
        (self.repo / "base.txt").write_text("base\n", encoding="utf-8")
        git(self.repo, "add", ".")
        git(self.repo, "commit", "-m", "base")
        git(self.repo, "checkout", "-b", "feat/share")
        (self.repo / "src").mkdir()
        for name in ("a", "b", "c"):
            (self.repo / "src" / f"{name}.ts").write_text(f"export const {name} = 1;\n", encoding="utf-8")
        (self.repo / "pnpm-lock.yaml").write_text("lockfileVersion: 9\n", encoding="utf-8")
        git(self.repo, "add", ".")
        git(self.repo, "commit", "-m", "change")
        self.env = {**CLEAN_ENV, "XDG_STATE_HOME": str(self.root / "state"), "PYTHONDONTWRITEBYTECODE": "1"}
        self.review_dir = Path(self.helper("resolve-dir", "--raw").strip())

    def tearDown(self) -> None:
        self._temp_dir.cleanup()

    def helper(self, *args: str) -> str:
        completed = subprocess.run(
            [sys.executable, str(SCRIPTS_DIR / "review_store.py"), "--repo", str(self.repo), "--comparison", "develop", *args],
            env=self.env,
            capture_output=True,
            text=True,
            check=True,
        )
        return completed.stdout

    def write_guide(self, groups: list[dict]) -> None:
        self.review_dir.mkdir(parents=True, exist_ok=True)
        guide = {"version": 1, "comparison": "develop", "generatedAt": "2026-12-06T12:00:00Z", "groups": groups}
        (self.review_dir / "guide.json").write_text(json.dumps(guide, indent=2) + "\n", encoding="utf-8")

    def standard_guide(self) -> None:
        self.write_guide(
            [
                {"n": 1, "kind": "feature", "ticket": None, "name": "core", "orient": "Start here.", "files": [
                    {"path": "src/a.ts", "tag": "adds a"},
                    {"path": "src/b.ts", "tag": "adds b"},
                    {"path": "src/c.ts", "tag": "adds c"},
                ]},
                {"n": 2, "kind": "generated", "ticket": None, "name": "Generated: review not required", "orient": "", "files": [
                    {"path": "pnpm-lock.yaml", "tag": "lockfile"},
                ]},
            ]
        )

    def create_threads(self, threads: list[dict]) -> None:
        input_path = self.root / "threads-input.json"
        input_path.write_text(json.dumps(threads), encoding="utf-8")
        self.helper("threads", "create", "--input", str(input_path))

    def run_summary(self) -> tuple[int, str, str]:
        stdout, stderr = io.StringIO(), io.StringIO()
        code = review_summary.main(
            ["review-summary.py", "--repo", str(self.repo), "--comparison", "develop"],
            stdout=stdout,
            stderr=stderr,
            env=self.env,
        )
        return code, stdout.getvalue(), stderr.getvalue()

    def state_snapshot(self) -> dict[str, tuple[int, int, int, bytes | None]]:
        state = self.root / "state"
        if not state.exists():
            return {}
        entries = {}
        for path in state.rglob("*"):
            metadata = path.stat()
            entries[str(path)] = (
                metadata.st_mode, metadata.st_ino, metadata.st_mtime_ns,
                path.read_bytes() if path.is_file() else None,
            )
        return entries

    def test_no_guide_exits_3_with_one_line(self) -> None:
        code, stdout, _ = self.run_summary()
        self.assertEqual(code, 3)
        self.assertEqual(len(stdout.strip().splitlines()), 1)
        self.assertIn("No review is prepared", stdout)
        self.assertEqual(self.state_snapshot(), {})

    def test_counts_threads_by_state_and_awaiting_agent(self) -> None:
        self.standard_guide()
        self.create_threads(
            [
                line_thread("src/a.ts", 1),
                line_thread("src/a.ts", 1, role="human", category="comment"),
                {**line_thread("src/b.ts", 1, category="finding", state="resolved"), "severity": "low", "anchor": {"kind": "file", "file": "src/b.ts", "side": "RIGHT"}},
                {**line_thread("src/a.ts", 1), "anchor": {"kind": "diff", "side": "RIGHT"}},
            ]
        )
        code, stdout, _ = self.run_summary()
        self.assertEqual(code, 0)
        self.assertIn("4 threads (3 open, 1 awaiting agent) · 4 files", stdout)
        self.assertIn("`src/a.ts`  [2 threads] · adds a", stdout)
        self.assertIn("`src/b.ts`  [1 thread] · adds b", stdout)
        self.assertIn("`src/c.ts`  [0 threads] · adds c", stdout)

    def test_viewed_marks_use_in_memory_hashes_and_write_nothing(self) -> None:
        self.standard_guide()
        self.helper("viewed", "set", "src/a.ts", "VIEWED")
        self.helper("viewed", "set", "src/b.ts", "VIEWED")
        self.helper("viewed", "set", "src/c.ts", "DISMISSED")
        (self.repo / "src" / "b.ts").write_text("export const b = 2;\n", encoding="utf-8")
        before = self.state_snapshot()
        code, stdout, _ = self.run_summary()
        self.assertEqual(code, 0)
        self.assertIn("`src/a.ts`  [0 threads] · adds a ✅", stdout)
        self.assertIn("`src/b.ts`  [0 threads] · adds b ⚠️", stdout)
        self.assertIn("`src/c.ts`  [0 threads] · adds c ⚠️", stdout)
        self.assertIn("1/3 reviewable files viewed", stdout)
        self.assertEqual(self.state_snapshot(), before)

    def test_the_generated_group_is_one_line(self) -> None:
        self.standard_guide()
        _, stdout, _ = self.run_summary()
        self.assertIn("**GENERATED:** 1 file, review not required", stdout)
        self.assertNotIn("pnpm-lock.yaml", stdout)
        self.assertIn("**GROUP 1: core**  *(Start here.)*", stdout)

    def test_a_roster_over_30_lines_collapses_to_one_line_per_group(self) -> None:
        files = [{"path": f"src/f{index:02d}.ts", "tag": "fixture"} for index in range(30)]
        self.write_guide([
            {"n": 1, "kind": "feature", "ticket": None, "name": "core", "orient": "", "files": files[:15]},
            {"n": 2, "kind": "test", "ticket": None, "name": "tests", "orient": "", "files": files[15:]},
        ])
        _, stdout, _ = self.run_summary()
        roster = [line for line in stdout.splitlines() if line.startswith("**GROUP") or "`src/" in line]
        self.assertEqual(roster, [
            "**GROUP 1: core** · 15 files · 0 threads · 0/15 viewed",
            "**GROUP 2: tests** · 15 files · 0 threads · 0/15 viewed",
        ])

    def test_a_roster_of_exactly_30_lines_is_listed_per_file(self) -> None:
        files = [{"path": f"src/f{index:02d}.ts", "tag": "fixture"} for index in range(29)]
        self.write_guide([{"n": 1, "kind": "feature", "ticket": None, "name": "core", "orient": "", "files": files}])
        _, stdout, _ = self.run_summary()
        self.assertIn("├─ `src/f00.ts`", stdout)
        self.assertIn("└─ `src/f28.ts`", stdout)

    def test_the_last_line_names_the_review_directory(self) -> None:
        self.standard_guide()
        _, stdout, _ = self.run_summary()
        self.assertEqual(stdout.rstrip("\n").splitlines()[-1], f"→ Review files: {self.review_dir}")
        self.assertTrue(stdout.startswith("┌─ REVIEW · feat/share vs develop "))

    def test_help_exits_zero(self) -> None:
        stdout = io.StringIO()
        self.assertEqual(review_summary.main(["review-summary.py", "--help"], stdout=stdout, stderr=io.StringIO(), env=self.env), 0)
        self.assertIn("usage:", stdout.getvalue().lower())


if __name__ == "__main__":
    unittest.main()
