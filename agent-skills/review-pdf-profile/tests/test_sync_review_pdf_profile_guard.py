"""Push-guard, target-isolation, and command-environment tests for sync_review_pdf_profile.py."""

from __future__ import annotations

import json
import os
import shutil
import stat
import subprocess
import unittest
from pathlib import Path
from unittest import mock

import sync_review_pdf_profile as sync
from tests.test_sync_review_pdf_profile import SyncTestCase


PROFILE_PATHS = [".ava-review/assets/header.png", ".ava-review/pdf-profile.json"]
# A required clean filter that always fails, as in a Git LFS repository on a
# machine without git-lfs, makes git add exit non-zero for a matching file.
FAILING_FILTER_CONFIG = {
    "GIT_CONFIG_COUNT": "2",
    "GIT_CONFIG_KEY_0": "filter.fail.clean",
    "GIT_CONFIG_VALUE_0": "false",
    "GIT_CONFIG_KEY_1": "filter.fail.required",
    "GIT_CONFIG_VALUE_1": "true",
}


class SourceGuardTests(SyncTestCase):
    def assert_refused_before_listing(self, code: int, stdout: str, stderr: str, message: str) -> None:
        self.assertEqual((code, stdout), (1, ""))
        self.assertIn(message, stderr)
        self.assertNotIn("Listing the", stderr)
        self.assertEqual((self.commit_count(self.public_remote), self.commit_count(self.private_remote)), (1, 1))

    def test_push_refuses_a_modified_source_profile(self) -> None:
        self.commit_source()
        (self.source / "pdf-profile.json").write_text(json.dumps({"version": 1}) + "\n", encoding="utf-8")
        self.assert_refused_before_listing(*self.run_sync("--push"), "uncommitted or untracked changes")
        self.assertIn("  ⚠️ Run git status --untracked-files=all --ignored -- .ava-review", self.run_sync("--push")[2])
        self.assertEqual(self.run_sync()[0], 0)

    def test_push_refuses_an_untracked_file_in_the_source_profile(self) -> None:
        self.commit_source()
        (self.source / "assets" / "extra.png").write_bytes(b"extra")
        self.assert_refused_before_listing(*self.run_sync("--push"), "uncommitted or untracked changes")

    def test_push_from_a_committed_source_profile_succeeds(self) -> None:
        checkout = self.commit_source()
        (checkout / "notes.txt").write_text("outside the profile directory\n", encoding="utf-8")
        code, stdout, _ = self.run_sync("--push")
        self.assertEqual((code, stdout), (0, "private-repo\tpushed\npublic-repo\tpushed\n"))

    def test_push_stops_before_listing_when_git_cannot_run(self) -> None:
        code, stdout, stderr = self.run_sync("--push", env=self.env_without_git())
        self.assert_refused_before_listing(code, stdout, stderr, "Could not run git")

    def assert_refused_as_unreadable_checkout(self, env: dict[str, str] | None = None) -> None:
        code, stdout, stderr = self.run_sync("--push", env=env)
        self.assert_refused_before_listing(code, stdout, stderr, "Could not tell whether")
        self.assertIn("  ⚠️ Run git rev-parse --is-inside-work-tree", stderr)

    def test_push_refuses_a_source_checkout_with_an_unreadable_git_config(self) -> None:
        checkout = self.commit_source()
        (checkout / ".git" / "config").write_text("[core\n", encoding="utf-8")
        self.assert_refused_as_unreadable_checkout()

    def test_push_refuses_a_source_checkout_whose_git_file_points_nowhere(self) -> None:
        (self.source.parent / ".git").write_text(f"gitdir: {self.root / 'missing'}\n", encoding="utf-8")
        self.assert_refused_as_unreadable_checkout()

    def test_push_refuses_when_git_dir_points_nowhere(self) -> None:
        self.assert_refused_as_unreadable_checkout({**self.env, "GIT_DIR": str(self.root / "missing")})

    def test_push_refuses_when_git_finds_no_work_tree(self) -> None:
        self.assert_refused_as_unreadable_checkout({**self.env, "GIT_DIR": str(self.public_remote)})

    def test_push_refuses_an_untracked_file_that_status_config_hides(self) -> None:
        checkout = self.commit_source()
        self.git("config", "status.showUntrackedFiles", "no", cwd=checkout)
        (self.source / "assets" / "extra.png").write_bytes(b"extra")
        self.assert_refused_before_listing(*self.run_sync("--push"), "uncommitted or untracked changes")

    def test_push_refuses_an_ignored_file_in_the_source_profile(self) -> None:
        checkout = self.commit_source()
        (checkout / ".git" / "info" / "exclude").write_text("*.secret\n", encoding="utf-8")
        (self.source / "assets" / "key.secret").write_bytes(b"secret")
        code, stdout, stderr = self.run_sync("--push")
        self.assert_refused_before_listing(code, stdout, stderr, "uncommitted or untracked changes")
        self.assertIn("!! .ava-review/assets/key.secret", stderr)

    def test_push_allows_an_ignored_ds_store_that_the_sync_skips(self) -> None:
        checkout = self.commit_source()
        (checkout / ".git" / "info" / "exclude").write_text(".DS_Store\n", encoding="utf-8")
        (self.source / ".DS_Store").write_bytes(b"finder")
        (self.source / "assets" / ".DS_Store").write_bytes(b"finder")
        code, stdout, _ = self.run_sync("--push")
        self.assertEqual((code, stdout), (0, "private-repo\tpushed\npublic-repo\tpushed\n"))
        self.assertEqual(self.remote_profile_paths(self.public_remote), PROFILE_PATHS)

    def test_an_invalid_source_profile_exits_1_before_listing(self) -> None:
        contents = {
            "not JSON": "{not json",
            "not an object": "[1]",
            "no version": "{}",
            "wrong version": '{"version": 2}',
            "boolean version": '{"version": true}',
        }
        for label, content in contents.items():
            with self.subTest(label):
                (self.source / "pdf-profile.json").write_text(content, encoding="utf-8")
                self.assert_refused_before_listing(*self.run_sync("--push"), "Invalid source profile")


class TargetIsolationTests(SyncTestCase):
    def test_a_target_gitignore_never_leaves_the_profile_incomplete(self) -> None:
        self.add_remote_files(self.public_remote, {".gitignore": "*.png\n"})
        self.add_remote_files(self.private_remote, {".gitignore": ".ava-review\n"})
        code, stdout, _ = self.run_sync("--push")
        self.assertEqual((code, stdout), (0, "private-repo\tpushed\npublic-repo\tpushed\n"))
        self.assertEqual(self.remote_profile_paths(self.public_remote), PROFILE_PATHS)
        self.assertEqual(self.remote_profile_paths(self.private_remote), PROFILE_PATHS)
        self.assertEqual(self.run_sync("--check")[:2], (0, "private-repo\tin sync\npublic-repo\tin sync\n"))

    def test_a_failing_git_add_fails_that_repository_and_continues(self) -> None:
        self.add_remote_files(self.public_remote, {".gitattributes": "*.png filter=fail\n"})
        code, stdout, _ = self.run_sync("--push", env={**self.env, **FAILING_FILTER_CONFIG})
        self.assertEqual(code, 1)
        lines = dict(line.split("\t", 1) for line in stdout.splitlines())
        self.assertTrue(lines["public-repo"].startswith("failed: add: "), lines["public-repo"])
        self.assertIn("clean filter", lines["public-repo"])
        self.assertEqual(lines["private-repo"], "pushed")
        self.assertEqual(self.commit_count(self.public_remote), 2)

    def test_a_profile_path_that_is_a_file_in_a_target_fails_only_that_repository(self) -> None:
        self.add_remote_files(self.public_remote, {".ava-review": "not a directory\n"})
        code, stdout, _ = self.run_sync("--push")
        self.assertEqual(code, 1)
        lines = dict(line.split("\t", 1) for line in stdout.splitlines())
        self.assertTrue(lines["public-repo"].startswith("failed: write: Not a directory: "), lines["public-repo"])
        self.assertNotIn("PosixPath(", lines["public-repo"])
        self.assertEqual(lines["private-repo"], "pushed")
        self.assertEqual(self.commit_count(self.public_remote), 2)

    def test_an_unexpected_diff_exit_code_fails_that_repository(self) -> None:
        real_run_command = sync.run_command

        def failing_diff(args, env, cwd=None):  # type: ignore[no-untyped-def]
            if list(args[:3]) == ["git", "diff", "--cached"] and cwd is not None and cwd.name == "public-repo":
                return subprocess.CompletedProcess(list(args), 128, "", "fatal: index file corrupt\n")
            return real_run_command(args, env, cwd)

        with mock.patch.object(sync, "run_command", side_effect=failing_diff):
            code, stdout, _ = self.run_sync("--push")
        self.assertEqual(code, 1)
        lines = dict(line.split("\t", 1) for line in stdout.splitlines())
        self.assertEqual(lines["public-repo"], "failed: diff: fatal: index file corrupt")
        self.assertEqual(lines["private-repo"], "pushed")
        self.assertEqual(self.commit_count(self.public_remote), 1)

    def test_missing_git_fails_each_repository_without_stopping_the_run(self) -> None:
        code, stdout, stderr = self.run_sync(env=self.env_without_git())
        self.assertEqual(code, 1)
        self.assertEqual([line.split("\t", 1)[0] for line in stdout.splitlines()], ["private-repo", "public-repo"])
        self.assertTrue(all(line.split("\t", 1)[1].startswith("failed: clone: ") for line in stdout.splitlines()), stdout)
        self.assertNotIn("Traceback", stderr)

    def test_unreadable_gh_output_exits_1_with_a_clean_error(self) -> None:
        outputs = {"not JSON": "not json", "an object": '{"name": "x"}', "a list of strings": '["x"]'}
        for label, output in outputs.items():
            with self.subTest(label):
                self.write_fake_gh_output(output)
                code, stdout, stderr = self.run_sync()
                self.assertEqual((code, stdout), (1, ""))
                self.assertIn("❌ sync_review_pdf_profile.py: gh repo list returned", stderr)
                self.assertIn("  ⚠️ ", stderr)

    def test_a_push_changes_only_the_profile_directory(self) -> None:
        for remote in (self.public_remote, self.private_remote):
            self.add_remote_files(remote, {"README.md": "keep me\n"})
        self.assertEqual(self.run_sync("--push")[0], 0)
        for remote in (self.public_remote, self.private_remote):
            with self.subTest(remote.name):
                self.assertEqual(self.remote_file(remote, "README.md"), "keep me\n")
                changed = self.git("show", "--name-only", "--format=", "main", cwd=remote).split()
                self.assertEqual(changed, PROFILE_PATHS)


class CommandEnvironmentTests(SyncTestCase):
    def install_recording_git(self) -> Path:
        """Put a git on PATH that logs GIT_TERMINAL_PROMPT for each call, then runs the real git."""
        real_git = shutil.which("git", path=os.environ["PATH"]) or "git"
        log = self.root / "git-prompt.log"
        fake = self.bin_dir / "git"
        fake.write_text(f'#!/bin/sh\nprintf "%s\\n" "${{GIT_TERMINAL_PROMPT-unset}}" >> "{log}"\nexec "{real_git}" "$@"\n', encoding="utf-8")
        fake.chmod(fake.stat().st_mode | stat.S_IXUSR)
        return log

    def test_every_git_command_runs_with_terminal_prompts_disabled(self) -> None:
        self.commit_source()
        log = self.install_recording_git()
        env = {**self.env, "GIT_TERMINAL_PROMPT": "1"}
        code, stdout, _ = self.run_sync("--push", env=env)
        self.assertEqual((code, stdout), (0, "private-repo\tpushed\npublic-repo\tpushed\n"))
        prompts = log.read_text(encoding="utf-8").splitlines()
        # At least the source guard's two calls plus clone, add, diff, commit, and push per target.
        self.assertGreaterEqual(len(prompts), 12)
        self.assertEqual(set(prompts), {"0"})
        self.assertEqual(env["GIT_TERMINAL_PROMPT"], "1")


if __name__ == "__main__":
    unittest.main()
