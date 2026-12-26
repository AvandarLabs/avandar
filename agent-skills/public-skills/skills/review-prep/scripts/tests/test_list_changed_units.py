#!/usr/bin/env python3
"""Tests for list-changed-units.py. Run from scripts/: python3 -m unittest tests.test_list_changed_units"""
import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT_PATH = Path(__file__).resolve().parents[1] / "list-changed-units.py"
GIT_IDENTITY = ("-c", "user.name=Review Prep Test", "-c", "user.email=review-prep-test@example.com")
CLEAN_ENV = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}

_spec = importlib.util.spec_from_file_location("list_changed_units", SCRIPT_PATH)
units_module = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(units_module)

NEW_FILE = """\
diff --git a/src/merge.ts b/src/merge.ts
new file mode 100644
--- /dev/null
+++ b/src/merge.ts
@@ -0,0 +1,9 @@
+import { a } from "./a";
+
+export function mergeEdit(edit) {
+  return a(edit);
+}
+
+export const DEFAULT_EDIT = {
+  kind: "none",
+};
"""

CHANGED_FILE = """\
diff --git a/src/run.ts b/src/run.ts
--- a/src/run.ts
+++ b/src/run.ts
@@ -10 +10,2 @@ export function runQuery(query) {
-  const name = query.name;
+  const id = query.id;
+  const name = query.name;
@@ -40 +41,0 @@ export function cancelQuery(handle) {
-  handle.abort();
"""

DELETED_FILE = """\
diff --git a/src/old.ts b/src/old.ts
deleted file mode 100644
--- a/src/old.ts
+++ /dev/null
@@ -1,3 +0,0 @@
-export function oldThing() {
-  return 1;
-}
"""

IMPORTS_ONLY = """\
diff --git a/src/view.tsx b/src/view.tsx
--- a/src/view.tsx
+++ b/src/view.tsx
@@ -1,0 +2 @@
+import { useThing } from "./useThing";
"""

MULTILINE_IMPORT = """\
diff --git a/src/view.tsx b/src/view.tsx
--- a/src/view.tsx
+++ b/src/view.tsx
@@ -1,0 +2,5 @@
+import {
+  useThing,
+  type Thing,
+} from "./useThing";
+export { other } from "./other";
"""

DOCSTRING_FIRST = """\
diff --git a/src/sql.ts b/src/sql.ts
new file mode 100644
--- /dev/null
+++ b/src/sql.ts
@@ -0,0 +1,7 @@
+import { knex } from "knex";
+
+/**
+ * Converts a query to SQL.
+ */
+export function toSql(query) {
+}
"""

SQL_COMMENT_REMOVED = """\
diff --git a/supabase/schemas/a.sql b/supabase/schemas/a.sql
--- a/supabase/schemas/a.sql
+++ b/supabase/schemas/a.sql
@@ -3,2 +3 @@ create function public.thing()
--- the old note
-select 1;
+select 2;
"""


def names(units):
    return [(unit.path, unit.name) for unit in units]


class ParseDiff(unittest.TestCase):
    def test_splits_a_new_file_at_each_top_level_declaration(self):
        units = units_module.parse_diff(NEW_FILE)
        self.assertEqual(
            names(units),
            [
                ("src/merge.ts", "export function mergeEdit(edit) {"),
                ("src/merge.ts", "export const DEFAULT_EDIT = {"),
            ],
        )
        merge, default = units
        self.assertEqual((merge.new_start, merge.new_end), (3, 6))
        self.assertEqual((default.new_start, default.new_end), (7, 9))

    def test_names_a_changed_hunk_by_its_enclosing_declaration(self):
        run, cancel = units_module.parse_diff(CHANGED_FILE)
        self.assertEqual(run.name, "export function runQuery(query) {")
        self.assertEqual((run.new_start, run.new_end), (10, 11))
        self.assertEqual((run.added, run.removed), (2, 1))
        self.assertEqual(cancel.name, "export function cancelQuery(handle) {")
        self.assertEqual((cancel.added, cancel.removed), (0, 1))
        self.assertIsNone(cancel.new_start)
        self.assertEqual((cancel.old_start, cancel.old_end), (40, 40))

    def test_a_deleted_file_is_keyed_by_its_old_path(self):
        (unit,) = units_module.parse_diff(DELETED_FILE)
        self.assertEqual(unit.path, "src/old.ts")
        self.assertEqual(unit.name, "export function oldThing() {")
        self.assertEqual((unit.old_start, unit.old_end), (1, 3))

    def test_drops_a_unit_that_only_changes_imports(self):
        self.assertEqual(units_module.parse_diff(IMPORTS_ONLY), [])

    def test_a_docstring_joins_the_declaration_under_it(self):
        (unit,) = units_module.parse_diff(DOCSTRING_FIRST)
        self.assertEqual(unit.name, "export function toSql(query) {")
        self.assertEqual((unit.new_start, unit.new_end), (3, 7))

    def test_a_removed_line_that_starts_with_two_dashes_stays_in_its_hunk(self):
        (unit,) = units_module.parse_diff(SQL_COMMENT_REMOVED)
        self.assertEqual(unit.path, "supabase/schemas/a.sql")
        self.assertEqual((unit.added, unit.removed), (1, 2))

    def test_drops_a_unit_whose_imports_span_several_lines(self):
        self.assertEqual(units_module.parse_diff(MULTILINE_IMPORT), [])


class Summary(unittest.TestCase):
    def test_counts_units_files_and_changed_lines(self):
        units = units_module.parse_diff(NEW_FILE + CHANGED_FILE)
        self.assertEqual(
            units_module.summary_line(units, "develop"),
            "4 units in 2 files, +9 -2 lines (comparison: develop).",
        )


class Exclusions(unittest.TestCase):
    def test_names_the_category_of_an_excluded_path(self):
        cases = {
            "src/a/merge.test.ts": "tests",
            "src/__tests__/run.tsx": "tests",
            "tests/integration/run.ts": "tests",
            "scripts/test_thing.py": "tests",
            "src/routeTree.gen.ts": "generated",
            "pnpm-lock.yaml": "lockfiles",
            "src/i18n/locales/en/messages.po": "generated",
        }
        for path, category in cases.items():
            self.assertEqual(units_module.excluded_category(path), category, path)

    def test_keeps_source_files(self):
        self.assertIsNone(units_module.excluded_category("src/views/merge.ts"))
        self.assertIsNone(units_module.excluded_category("src/testing-utils/x.ts"))


def explainer(path, side, start, end=None, category="explainer"):
    end = start if end is None else end
    kind = "line" if start == end else "range"
    return {"category": category, "anchor": {"kind": kind, "file": path, "side": side, "start": start, "end": end}}


class Uncovered(unittest.TestCase):
    def test_a_right_line_anchor_inside_a_units_new_range_covers_it(self):
        merge, default = units_module.parse_diff(NEW_FILE)
        threads = [explainer("src/merge.ts", "RIGHT", 4)]
        self.assertEqual(units_module.uncovered([merge, default], threads), [default])

    def test_a_right_range_anchor_overlapping_the_unit_covers_it(self):
        merge, _ = units_module.parse_diff(NEW_FILE)
        self.assertEqual(units_module.uncovered([merge], [explainer("src/merge.ts", "RIGHT", 1, 3)]), [])

    def test_a_left_line_anchor_covers_a_deletion_on_the_old_side(self):
        run, cancel = units_module.parse_diff(CHANGED_FILE)
        threads = [explainer("src/run.ts", "LEFT", 40)]
        self.assertEqual(units_module.uncovered([run, cancel], threads), [run])

    def test_a_left_range_anchor_covers_a_deleted_file(self):
        (unit,) = units_module.parse_diff(DELETED_FILE)
        self.assertEqual(units_module.uncovered([unit], [explainer("src/old.ts", "LEFT", 1, 2)]), [])

    def test_a_right_anchor_never_covers_old_lines(self):
        (unit,) = units_module.parse_diff(DELETED_FILE)
        self.assertEqual(units_module.uncovered([unit], [explainer("src/old.ts", "RIGHT", 2)]), [unit])

    def test_file_and_diff_anchors_cover_nothing(self):
        merge, default = units_module.parse_diff(NEW_FILE)
        threads = [
            {"category": "explainer", "anchor": {"kind": "file", "file": "src/merge.ts", "side": "RIGHT", "start": None, "end": None}},
            {"category": "explainer", "anchor": {"kind": "diff", "file": None, "side": "RIGHT", "start": None, "end": None}},
        ]
        self.assertEqual(units_module.uncovered([merge, default], threads), [merge, default])

    def test_finding_and_comment_threads_cover_nothing(self):
        merge, default = units_module.parse_diff(NEW_FILE)
        threads = [
            explainer("src/merge.ts", "RIGHT", 4, category="finding"),
            explainer("src/merge.ts", "RIGHT", 8, category="comment"),
        ]
        self.assertEqual(units_module.uncovered([merge, default], threads), [merge, default])


def git(repo, *args):
    subprocess.run(["git", *GIT_IDENTITY, *args], cwd=repo, env=CLEAN_ENV, check=True, capture_output=True)


def make_repo(root, branch):
    repo = Path(root) / "repo"
    repo.mkdir()
    git(repo, "init", "-b", branch)
    (repo / "base.txt").write_text("base\n", encoding="utf-8")
    git(repo, "add", ".")
    git(repo, "commit", "-m", "base")
    return repo


class DefaultBase(unittest.TestCase):
    def default_for(self, branch, refs=()):
        with tempfile.TemporaryDirectory() as root:
            repo = make_repo(root, branch)
            for ref in refs:
                git(repo, "update-ref", ref, "HEAD")
            return units_module._default_base(cwd=repo)

    def test_prefers_local_develop(self):
        self.assertEqual(self.default_for("develop", ["refs/remotes/origin/develop", "refs/heads/main"]), "develop")

    def test_then_origin_develop(self):
        self.assertEqual(self.default_for("feature", ["refs/remotes/origin/develop", "refs/heads/main"]), "origin/develop")

    def test_then_local_main(self):
        self.assertEqual(self.default_for("main", ["refs/remotes/origin/main"]), "main")

    def test_then_origin_main(self):
        self.assertEqual(self.default_for("feature", ["refs/remotes/origin/main"]), "origin/main")

    def test_else_the_literal_main(self):
        self.assertEqual(self.default_for("feature"), "main")


class ThreadsOption(unittest.TestCase):
    def setUp(self):
        self._temp_dir = tempfile.TemporaryDirectory()
        self.root = Path(self._temp_dir.name)
        self.repo = make_repo(self.root, "develop")
        git(self.repo, "checkout", "-b", "feat/merge")
        (self.repo / "src").mkdir()
        (self.repo / "src" / "merge.ts").write_text(
            'import { a } from "./a";\n\nexport function mergeEdit(edit) {\n  return a(edit);\n}\n\n'
            'export const DEFAULT_EDIT = {\n  kind: "none",\n};\n',
            encoding="utf-8",
        )
        git(self.repo, "add", ".")
        git(self.repo, "commit", "-m", "merge")

    def tearDown(self):
        self._temp_dir.cleanup()

    def run_script(self, *args):
        env = {**CLEAN_ENV, "PYTHONDONTWRITEBYTECODE": "1"}
        return subprocess.run([sys.executable, str(SCRIPT_PATH), *args], cwd=self.repo, env=env, capture_output=True, text=True, check=False)

    def test_a_missing_threads_file_means_no_threads(self):
        completed = self.run_script("develop", "--threads", str(self.root / "missing" / "threads.json"))
        self.assertEqual(completed.returncode, 0, completed.stderr)
        self.assertEqual(completed.stdout.splitlines()[0], "2 of 2 units have no explainer thread (comparison: develop).")

    def test_an_explainer_in_the_threads_file_covers_its_unit(self):
        threads_path = self.root / "threads.json"
        threads_path.write_text(json.dumps({"version": 1, "threads": [explainer("src/merge.ts", "RIGHT", 4)]}), encoding="utf-8")
        completed = self.run_script("develop", "--threads", str(threads_path))
        self.assertEqual(completed.returncode, 0, completed.stderr)
        self.assertEqual(completed.stdout.splitlines()[0], "1 of 2 units have no explainer thread (comparison: develop).")
        self.assertIn("DEFAULT_EDIT", completed.stdout)
        self.assertNotIn("mergeEdit", completed.stdout)

    def test_pending_explainers_count_for_acceptance_without_changing_live_coverage(self):
        live = self.root / "threads.json"
        original = json.dumps({"version": 1, "threads": [explainer("src/merge.ts", "RIGHT", 4)]})
        live.write_text(original, encoding="utf-8")
        batch = self.root / "pending.json"
        item = dict(explainer("src/merge.ts", "RIGHT", 7), author="codex", authorRole="agent", body="A default.")
        batch.write_text(json.dumps([item]), encoding="utf-8")
        preview = self.run_script("develop", "--threads", str(live), "--pending-threads", str(batch))
        self.assertEqual(preview.returncode, 0, preview.stderr)
        self.assertIn("0 of 2 units", preview.stdout)
        self.assertEqual(live.read_text(encoding="utf-8"), original)
        self.assertIn("DEFAULT_EDIT", self.run_script("develop", "--threads", str(live)).stdout)

    def test_invalid_or_missing_pending_batches_cannot_pass_coverage(self):
        batch = self.root / "pending.json"
        for payload in (None, {}, [explainer("src/merge.ts", "RIGHT", 4)]):
            with self.subTest(payload=payload):
                if payload is not None:
                    batch.write_text(json.dumps(payload), encoding="utf-8")
                result = self.run_script("develop", "--threads", str(self.root / "missing.json"), "--pending-threads", str(batch))
                self.assertEqual(result.returncode, 2)
                self.assertIn("cannot read threads", result.stderr)

    def test_an_invalid_threads_document_exits_2_on_stderr(self):
        threads_path = self.root / "threads.json"
        for payload in ([], {"threads": None}, {"threads": [None]}):
            with self.subTest(payload=payload):
                threads_path.write_text(json.dumps(payload), encoding="utf-8")
                completed = self.run_script("develop", "--threads", str(threads_path))
                self.assertEqual(completed.returncode, 2)
                self.assertIn("cannot read threads", completed.stderr)

    def test_trailing_unknown_options_exit_2(self):
        completed = self.run_script("develop", "--unknown")
        self.assertEqual(completed.returncode, 2)
        self.assertEqual(completed.stdout, "")

    def test_paths_with_spaces_and_unicode_match_explainer_anchors(self):
        path = "src/two café.ts"
        (self.repo / path).write_text("export const value = 1;\n", encoding="utf-8")
        untracked = self.run_script("working")
        self.assertEqual(untracked.returncode, 0, untracked.stderr)
        self.assertIn(path, untracked.stdout.splitlines())
        git(self.repo, "add", "--", path)
        threads_path = self.root / "threads.json"
        threads_path.write_text(json.dumps({"threads": [explainer(path, "RIGHT", 1)]}), encoding="utf-8")
        staged = self.run_script("staged", "--threads", str(threads_path))
        self.assertEqual(staged.returncode, 0, staged.stderr)
        self.assertIn("0 of 1 units", staged.stdout)

    def test_cli_without_an_argument_uses_the_default_base(self):
        completed = self.run_script()
        self.assertEqual(completed.returncode, 0, completed.stderr)
        self.assertIn("comparison: develop", completed.stdout)

    def test_help_prints_to_stdout_and_exits_zero(self):
        completed = self.run_script("--help")
        self.assertEqual(completed.returncode, 0)
        self.assertIn("--threads", completed.stdout)
        self.assertNotIn("--transcript", completed.stdout)


if __name__ == "__main__":
    unittest.main()
