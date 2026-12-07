"""Tests for sync_review_pdf_profile.py against local bare repositories and a fake gh."""

from __future__ import annotations

import io
import json
import os
import shutil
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
            # Keeps Git from finding a repository above the temporary directory,
            # so the source is inside a work tree only when a test makes it one.
            "GIT_CEILING_DIRECTORIES": str(self.root),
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
        self.write_fake_gh_output(json.dumps(repositories))

    def write_fake_gh_output(self, output: str) -> None:
        """Make the fake gh print this text for any command."""
        listing = self.root / "repositories.json"
        listing.write_text(output, encoding="utf-8")
        fake = self.bin_dir / "gh"
        fake.write_text(f'#!/bin/sh\ncat "{listing}"\n', encoding="utf-8")
        fake.chmod(fake.stat().st_mode | stat.S_IXUSR)

    def env_without_git(self) -> dict[str, str]:
        """Return the environment with a PATH holding only the fake gh and cat, so git cannot start."""
        (self.bin_dir / "cat").symlink_to(shutil.which("cat") or "/bin/cat")
        return {**self.env, "PATH": str(self.bin_dir)}

    def run_sync(self, *args: str, env: dict[str, str] | None = None) -> tuple[int, str, str]:
        stdout, stderr = io.StringIO(), io.StringIO()
        run_env = self.env if env is None else env
        code = sync.main(["sync_review_pdf_profile.py", *args], stdout=stdout, stderr=stderr, env=run_env, source_dir=self.source)
        return code, stdout.getvalue(), stderr.getvalue()

    def remote_file(self, remote: Path, path: str) -> str:
        return self.git("show", f"main:{path}", cwd=remote)

    def commit_count(self, remote: Path) -> int:
        return int(self.git("rev-list", "--count", "main", cwd=remote).strip())

    def add_remote_files(self, remote: Path, files: dict[str, str]) -> None:
        """Commit these files to the remote's main branch through a throwaway clone."""
        clone = self.root / "seed-clones" / remote.name
        shutil.rmtree(clone, ignore_errors=True)
        self.git("clone", "-q", str(remote), str(clone), cwd=self.root)
        for relative, content in files.items():
            (clone / relative).write_text(content, encoding="utf-8")
        self.git("add", "--force", "--all", cwd=clone)
        self.git("commit", "-q", "-m", "seed", cwd=clone)
        self.git("push", "-q", "origin", "main", cwd=clone)

    def commit_source(self) -> Path:
        """Make the source checkout a Git repository with everything committed and return its root."""
        checkout = self.source.parent
        self.git("init", "-q", "-b", "main", cwd=checkout)
        self.git("add", "--all", cwd=checkout)
        self.git("commit", "-q", "-m", "source", cwd=checkout)
        return checkout

    def remote_profile_paths(self, remote: Path) -> list[str]:
        return self.git("ls-tree", "-r", "--name-only", "main", "--", ".ava-review", cwd=remote).split()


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

    def test_an_interrupt_still_prints_the_repositories_already_reported(self) -> None:
        with mock.patch.object(sync, "sync_target", side_effect=["differs", KeyboardInterrupt()]):
            code, stdout, stderr = self.run_sync()
        self.assertEqual((code, stdout), (130, "private-repo\tdiffers\n"))
        self.assertIn("Interrupted before every repository was reported.", stderr)

    def test_a_one_repository_summary_uses_the_singular(self) -> None:
        self.assertEqual(sync.build_summary_line({"alpha": "pushed"}), "1 repository: 1 pushed, 0 in sync, 0 differing.")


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
