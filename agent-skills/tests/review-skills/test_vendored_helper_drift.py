"""Each review skill's vendored review store helper matches the canonical one."""

from __future__ import annotations

import io
import os
import shutil
import tempfile
import unittest
from pathlib import Path

import sync_review_skills

CANONICAL = sync_review_skills.CANONICAL_TOOLS_DIR


def _copy_helper(destination: Path) -> None:
    """Copy the canonical helper, without its tests or caches, to destination."""
    shutil.copytree(
        CANONICAL,
        destination,
        ignore=shutil.ignore_patterns("tests", "__pycache__"),
    )


class VendoredHelperDriftTests(unittest.TestCase):
    """The real skill folders carry byte-identical helper copies."""

    def test_every_skill_carries_a_byte_identical_helper(self) -> None:
        for name in sync_review_skills.SKILL_NAMES:
            with self.subTest(skill=name):
                vendored = sync_review_skills.SKILLS_DIR / name / "scripts"
                problems = sync_review_skills.compare_helper_trees(CANONICAL, vendored)
                self.assertEqual(
                    problems,
                    [],
                    f"Vendored helper drifted. Run: {sync_review_skills.SYNC_COMMAND}",
                )

    def test_the_vendored_set_excludes_tests_and_caches(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            source = Path(temp_dir) / "tools"
            _copy_helper(source)
            for path in ("tests/test_fixture.py", "review_store_lib/__pycache__/fixture.py"):
                candidate = source / path
                candidate.parent.mkdir()
                candidate.write_text("pass\n", encoding="utf-8")
            files = sync_review_skills.list_helper_files(source)
        self.assertIn(Path("review_store.py"), files)
        self.assertIn(Path("review_store_lib") / "__init__.py", files)
        self.assertFalse(any(path.parts[0] == "tests" for path in files))
        self.assertFalse(any("__pycache__" in path.parts for path in files))


class DriftDetectionSelfTests(unittest.TestCase):
    """The comparison reports every kind of drift, so it cannot pass by matching nothing."""

    def setUp(self) -> None:
        self._temp_dir = tempfile.TemporaryDirectory()
        self.vendored = Path(self._temp_dir.name) / "scripts"
        _copy_helper(self.vendored)

    def tearDown(self) -> None:
        self._temp_dir.cleanup()

    def _problems(self) -> list[str]:
        return sync_review_skills.compare_helper_trees(CANONICAL, self.vendored)

    def test_a_clean_copy_reports_nothing(self) -> None:
        self.assertEqual(self._problems(), [])

    def test_a_one_byte_change_is_reported(self) -> None:
        target = self.vendored / "review_store_lib" / "storage.py"
        data = bytearray(target.read_bytes())
        data[0] ^= 0x01
        target.write_bytes(bytes(data))
        self.assertTrue(any(p.startswith("changed ") and p.endswith("storage.py") for p in self._problems()))

    def test_an_extra_file_is_reported(self) -> None:
        (self.vendored / "review_store_lib" / "extra.py").write_text("VALUE = 1\n", encoding="utf-8")
        self.assertTrue(any(p.startswith("extra ") and p.endswith("extra.py") for p in self._problems()))

    def test_a_missing_file_is_reported(self) -> None:
        (self.vendored / "review_store_lib" / "operations.py").unlink()
        self.assertTrue(any(p.startswith("missing ") and p.endswith("operations.py") for p in self._problems()))

    def test_a_lost_executable_bit_is_reported(self) -> None:
        os.chmod(self.vendored / "review_store.py", 0o644)
        self.assertTrue(any(p.startswith("mode ") for p in self._problems()))


class SyncCommandTests(unittest.TestCase):
    """--check fails with the sync command, and a sync run repairs the drift."""

    def test_check_names_the_sync_command_and_sync_repairs_drift(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            skills_dir = Path(temp_dir) / "skills"
            for name in sync_review_skills.SKILL_NAMES:
                _copy_helper(skills_dir / name / "scripts")
            (skills_dir / "review-critique" / "scripts" / "review_store.py").write_text("broken\n", encoding="utf-8")
            stderr = io.StringIO()
            code = sync_review_skills.main(
                ["sync_review_skills.py", "--check"],
                stdout=io.StringIO(),
                stderr=stderr,
                canonical_dir=CANONICAL,
                skills_dir=skills_dir,
            )
            self.assertEqual(code, 1)
            self.assertIn(f"⚠️ Run {sync_review_skills.SYNC_COMMAND} to resync the copies.", stderr.getvalue())
            sync_code = sync_review_skills.main(
                ["sync_review_skills.py"],
                stdout=io.StringIO(),
                stderr=io.StringIO(),
                canonical_dir=CANONICAL,
                skills_dir=skills_dir,
            )
            self.assertEqual(sync_code, 0)
            recheck = sync_review_skills.main(
                ["sync_review_skills.py", "--check"],
                stdout=io.StringIO(),
                stderr=io.StringIO(),
                canonical_dir=CANONICAL,
                skills_dir=skills_dir,
            )
            self.assertEqual(recheck, 0)

    def test_symlinked_destinations_are_rejected_without_modifying_targets(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            skills = root / "skills"
            for name in sync_review_skills.SKILL_NAMES:
                _copy_helper(skills / name / "scripts")
            outside = root / "outside.py"
            outside.write_text("protected", encoding="utf-8")
            target = skills / "review-prep" / "scripts" / "review_store.py"
            target.unlink()
            target.symlink_to(outside)
            for args in (["sync_review_skills.py", "--check"], ["sync_review_skills.py"]):
                self.assertEqual(sync_review_skills.main(args, stdout=io.StringIO(), stderr=io.StringIO(), canonical_dir=CANONICAL, skills_dir=skills), 1)
            self.assertEqual(outside.read_text(encoding="utf-8"), "protected")

    def test_missing_canonical_library_preserves_vendored_files(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            canonical = root / "canonical"
            canonical.mkdir()
            shutil.copy2(CANONICAL / "review_store.py", canonical)
            skills = root / "skills"
            _copy_helper(skills / "review-prep" / "scripts")
            target = skills / "review-prep" / "scripts" / "review_store_lib" / "storage.py"
            self.assertEqual(sync_review_skills.main(["sync_review_skills.py"], stdout=io.StringIO(), stderr=io.StringIO(), canonical_dir=canonical, skills_dir=skills), 1)
            self.assertTrue(target.is_file())

    def test_missing_prose_source_is_drift_when_a_copy_exists(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            skills = Path(temp_dir)
            self.assertEqual(sync_review_skills.compare_prose_copies(skills), [])
            copy = skills / "review-respond" / "contracts" / "prose.md"
            copy.parent.mkdir(parents=True)
            copy.write_text("stale", encoding="utf-8")
            self.assertTrue(sync_review_skills.compare_prose_copies(skills))

    def test_drift_uses_program_error_prefix(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            stderr = io.StringIO()
            code = sync_review_skills.main(["sync_review_skills.py", "--check"], stdout=io.StringIO(), stderr=stderr, canonical_dir=CANONICAL, skills_dir=Path(temp_dir))
            self.assertEqual(code, 1)
            self.assertIn("❌ sync_review_skills.py:", stderr.getvalue())

    def test_help_prints_usage_and_exits_zero(self) -> None:
        stdout = io.StringIO()
        code = sync_review_skills.main(["sync_review_skills.py", "--help"], stdout=stdout, stderr=io.StringIO())
        self.assertEqual(code, 0)
        self.assertIn("Usage:", stdout.getvalue())

    def test_an_unknown_argument_is_a_usage_error(self) -> None:
        code = sync_review_skills.main(["sync_review_skills.py", "--force"], stdout=io.StringIO(), stderr=io.StringIO())
        self.assertEqual(code, 2)


if __name__ == "__main__":
    unittest.main()
