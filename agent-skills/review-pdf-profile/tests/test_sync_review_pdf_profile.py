"""Tests for sync_review_pdf_profile.py against local bare repositories and a fake gh."""

from __future__ import annotations

import io
import json
import os
import stat
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import sync_review_pdf_profile as sync

CLEAN_ENV = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}
IDENTITY = {
    "GIT_AUTHOR_NAME": "Sync Test",
    "GIT_AUTHOR_EMAIL": "sync-test@example.com",
    "GIT_COMMITTER_NAME": "Sync Test",
    "GIT_COMMITTER_EMAIL": "sync-test@example.com",
}
PROFILE = {"version": 1, "header": {"image": "assets/header.png"}, "callout": "Notice ${year}"}


class SyncTestCase(unittest.TestCase):
    def setUp(self) -> None:
        self._temp_dir = tempfile.TemporaryDirectory()
        self.root = Path(self._temp_dir.name).resolve()
        self.source = self.root / "source" / ".ava-review"
        (self.source / "assets").mkdir(parents=True)
        (self.source / "assets" / "header.png").write_bytes(b"image-bytes")
        (self.source / "pdf-profile.json").write_text(json.dumps(PROFILE, indent=2) + "\n", encoding="utf-8")
        self.bin_dir = self.root / "bin"
        self.bin_dir.mkdir()
        self.env = {
            **CLEAN_ENV,
            **IDENTITY,
            "HOME": str(self.root / "home"),
            "GIT_CONFIG_NOSYSTEM": "1",
            "GIT_CONFIG_GLOBAL": os.devnull,
            "PATH": f"{self.bin_dir}:{os.environ['PATH']}",
        }
        self.public_remote = self.create_remote("public-repo")
        self.private_remote = self.create_remote("private-repo")
        self.write_fake_gh(
            [
                self.repository("avandar", self.public_remote, "PUBLIC"),
                self.repository("homebrew-tap", self.public_remote, "PUBLIC"),
                self.repository("old-repo", self.public_remote, "PUBLIC", is_archived=True),
                self.repository("public-repo", self.public_remote, "PUBLIC"),
                self.repository("private-repo", self.private_remote, "PRIVATE"),
            ]
        )

    def tearDown(self) -> None:
        self._temp_dir.cleanup()

    def git(self, *args: str, cwd: Path) -> str:
        completed = subprocess.run(["git", *args], cwd=cwd, env=self.env, capture_output=True, text=True, check=True)
        return completed.stdout

    def create_remote(self, name: str) -> Path:
        """Create a bare repository with one commit on main and return its path."""
        remote = self.root / "remotes" / f"{name}.git"
        remote.mkdir(parents=True)
        self.git("init", "-q", "--bare", "-b", "main", cwd=remote)
        seed = self.root / "seeds" / name
        seed.mkdir(parents=True)
        self.git("init", "-q", "-b", "main", cwd=seed)
        self.git("commit", "-q", "--allow-empty", "-m", "base", cwd=seed)
        self.git("push", "-q", str(remote), "main", cwd=seed)
        return remote

    @staticmethod
    def repository(name: str, remote: Path, visibility: str, is_archived: bool = False) -> dict[str, object]:
        return {"name": name, "url": str(remote), "visibility": visibility, "isArchived": is_archived, "defaultBranchRef": {"name": "main"}}

    def write_fake_gh(self, repositories: list[dict[str, object]]) -> None:
        listing = self.root / "repositories.json"
        listing.write_text(json.dumps(repositories), encoding="utf-8")
        fake = self.bin_dir / "gh"
        fake.write_text(f'#!/bin/sh\ncat "{listing}"\n', encoding="utf-8")
        fake.chmod(fake.stat().st_mode | stat.S_IXUSR)

    def run_sync(self, *args: str) -> tuple[int, str, str]:
        stdout, stderr = io.StringIO(), io.StringIO()
        code = sync.main(["sync_review_pdf_profile.py", *args], stdout=stdout, stderr=stderr, env=self.env, source_dir=self.source)
        return code, stdout.getvalue(), stderr.getvalue()

    def remote_file(self, remote: Path, path: str) -> str:
        return self.git("show", f"main:{path}", cwd=remote)

    def commit_count(self, remote: Path) -> int:
        return int(self.git("rev-list", "--count", "main", cwd=remote).strip())


class SelectTargetsTests(unittest.TestCase):
    def test_it_skips_the_source_the_exclusions_archived_and_empty_repositories(self) -> None:
        repositories = [
            {"name": "avandar", "url": "u", "visibility": "PUBLIC", "isArchived": False, "defaultBranchRef": {"name": "develop"}},
            {"name": "homebrew-tap", "url": "u", "visibility": "PUBLIC", "isArchived": False, "defaultBranchRef": {"name": "main"}},
            {"name": "homebrew-diff-duet", "url": "u", "visibility": "PUBLIC", "isArchived": False, "defaultBranchRef": {"name": "main"}},
            {"name": "archived", "url": "u", "visibility": "PUBLIC", "isArchived": True, "defaultBranchRef": {"name": "main"}},
            {"name": "empty", "url": "u", "visibility": "PRIVATE", "isArchived": False, "defaultBranchRef": None},
            {"name": "zeta", "url": "z", "visibility": "INTERNAL", "isArchived": False, "defaultBranchRef": {"name": "trunk"}},
            {"name": "alpha", "url": "a", "visibility": "PUBLIC", "isArchived": False, "defaultBranchRef": {"name": "main"}},
        ]
        self.assertEqual(
            sync.select_targets(repositories),
            [sync.Target("alpha", "a", "main", True), sync.Target("zeta", "z", "trunk", False)],
        )


class SyncModesTests(SyncTestCase):
    def test_the_default_reports_differences_and_writes_nothing(self) -> None:
        code, stdout, stderr = self.run_sync()
        self.assertEqual(code, 0)
        self.assertEqual(stdout, "private-repo\tdiffers\npublic-repo\tdiffers\n")
        self.assertIn("Nothing was written", stderr)
        self.assertEqual(self.commit_count(self.public_remote), 1)

    def test_check_exits_1_on_a_difference(self) -> None:
        code, stdout, _ = self.run_sync("--check")
        self.assertEqual(code, 1)
        self.assertIn("public-repo\tdiffers", stdout)
        self.assertEqual(self.commit_count(self.public_remote), 1)

    def test_push_writes_the_public_and_private_variants(self) -> None:
        code, stdout, _ = self.run_sync("--push")
        self.assertEqual((code, stdout), (0, "private-repo\tpushed\npublic-repo\tpushed\n"))
        public_profile = json.loads(self.remote_file(self.public_remote, ".ava-review/pdf-profile.json"))
        private_profile = json.loads(self.remote_file(self.private_remote, ".ava-review/pdf-profile.json"))
        self.assertEqual(public_profile, PROFILE)
        self.assertEqual(private_profile, {key: value for key, value in PROFILE.items() if key != "callout"})
        self.assertEqual(self.remote_file(self.private_remote, ".ava-review/assets/header.png"), "image-bytes")
        subject = self.git("log", "-1", "--format=%s", "main", cwd=self.public_remote).strip()
        self.assertEqual(subject, "chore: sync the walkthrough PDF profile [skip ci]")

    def test_a_second_push_reports_in_sync_and_adds_no_commit(self) -> None:
        self.run_sync("--push")
        code, stdout, _ = self.run_sync("--push")
        self.assertEqual((code, stdout), (0, "private-repo\tin sync\npublic-repo\tin sync\n"))
        self.assertEqual(self.commit_count(self.public_remote), 2)
        self.assertEqual(self.run_sync("--check")[0], 0)

    def test_a_stale_file_in_a_target_is_removed(self) -> None:
        self.run_sync("--push")
        (self.source / "assets" / "header.png").unlink()
        (self.source / "pdf-profile.json").write_text(json.dumps({"version": 1}) + "\n", encoding="utf-8")
        self.assertEqual(self.run_sync("--push")[0], 0)
        listing = self.git("ls-tree", "-r", "--name-only", "main", cwd=self.public_remote).split()
        self.assertEqual(listing, [".ava-review/pdf-profile.json"])

    def test_a_rejected_push_fails_that_repository_and_continues(self) -> None:
        hook = self.private_remote / "hooks" / "pre-receive"
        hook.write_text("#!/bin/sh\necho protected branch >&2\nexit 1\n", encoding="utf-8")
        hook.chmod(hook.stat().st_mode | stat.S_IXUSR)
        code, stdout, _ = self.run_sync("--push")
        self.assertEqual(code, 1)
        self.assertIn("public-repo\tpushed", stdout)
        self.assertIn("private-repo\tfailed: push", stdout)
        self.assertEqual(self.commit_count(self.private_remote), 1)

    def test_help_prints_usage_and_exits_0(self) -> None:
        code, stdout, _ = self.run_sync("--help")
        self.assertEqual(code, 0)
        self.assertIn("Usage:", stdout)

    def test_unsupported_arguments_exit_2(self) -> None:
        for args in (("--force",), ("--check", "--push")):
            with self.subTest(args=args):
                self.assertEqual(self.run_sync(*args)[0], 2)

    def test_a_missing_source_profile_exits_1(self) -> None:
        (self.source / "pdf-profile.json").unlink()
        code, _, stderr = self.run_sync()
        self.assertEqual(code, 1)
        self.assertIn("No profile", stderr)

    def test_an_unsupported_argument_prints_the_full_usage_to_stderr(self) -> None:
        code, stdout, stderr = self.run_sync("--force")
        self.assertEqual((code, stdout), (2, ""))
        self.assertIn("Usage:", stderr)
        self.assertIn("❌ sync_review_pdf_profile.py: Unsupported arguments: --force", stderr)
        self.assertEqual(stderr.splitlines()[-1], "  ⚠️ Pass --check, --push, or no option.")

    def test_a_run_announces_the_listing_and_ends_with_a_summary(self) -> None:
        code, _, stderr = self.run_sync("--push")
        self.assertEqual(code, 0)
        self.assertIn("Listing the AvandarLabs repositories", stderr)
        self.assertEqual(stderr.splitlines()[-1], "✅ 2 repositories: 2 pushed, 0 in sync, 0 differing.")

    def test_an_interrupt_exits_130_with_a_recovery_hint(self) -> None:
        with mock.patch.object(sync, "sync_all", side_effect=KeyboardInterrupt):
            code, stdout, stderr = self.run_sync("--push")
        self.assertEqual((code, stdout), (130, ""))
        self.assertIn("Interrupted before every repository was reported.", stderr)
        self.assertIn("Run pnpm review-profile:sync --check", stderr)


if __name__ == "__main__":
    unittest.main()
