"""Tests for dispatch-record.py, run against a scratch record and draft."""

from __future__ import annotations

import importlib.util
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parents[1]
SKILL_DIR = SCRIPTS_DIR.parent


def _load(module_name: str, file_name: str):
    spec = importlib.util.spec_from_file_location(module_name, SCRIPTS_DIR / file_name)
    module = importlib.util.module_from_spec(spec)
    sys.modules[module_name] = module
    spec.loader.exec_module(module)
    return module


dispatch_record = _load("dispatch_record", "dispatch-record.py")

DRAFT = "# Title\n\n## 1. Purpose\n\nWhy.\n\n## 2. Shape\n\nHow.\n"


class RecordCase(unittest.TestCase):
    """A scratch directory holding one round's record and draft."""

    def setUp(self) -> None:
        self._temp_dir = tempfile.TemporaryDirectory()
        self.scratch = Path(self._temp_dir.name)
        self.record = self.scratch / "dispatch-record.json"
        self.draft = self.scratch / "walkthrough.md"

    def tearDown(self) -> None:
        self._temp_dir.cleanup()

    def run_cli(self, *args: str) -> tuple[int, str, str]:
        out, err = io.StringIO(), io.StringIO()
        code = dispatch_record.main(["dispatch-record.py", *args], stdout=out, stderr=err)
        return code, out.getvalue(), err.getvalue()

    def begin(self, mode: str = "prepare") -> None:
        code, _, err = self.run_cli("begin", "--record", str(self.record), "--mode", mode, "--draft", str(self.draft))
        self.assertEqual(code, 0, err)

    def start(self, role: str, *extra: str) -> dict:
        code, out, err = self.run_cli("start", "--record", str(self.record), "--role", role, *extra)
        self.assertEqual(code, 0, err)
        return json.loads(out)

    def refuse_start(self, role: str, *extra: str) -> str:
        code, out, err = self.run_cli("start", "--record", str(self.record), "--role", role, *extra)
        self.assertEqual(code, 1, out + err)
        return err

    def finish(self, dispatch_id: str, outcome: str = "done", agent_id: str | None = None, *extra: str) -> tuple[int, dict, str]:
        agent = ["--agent-id", agent_id if agent_id is not None else f"agent-{dispatch_id}"]
        code, out, err = self.run_cli("finish", "--record", str(self.record), "--id", dispatch_id, "--outcome", outcome, *agent, *extra)
        return code, (json.loads(out) if out.strip() else {}), err

    def run_role(self, role: str, *, edit: str | None = None, outcome: str = "done") -> dict:
        started = self.start(role)
        if edit is not None:
            self.draft.write_text(edit, encoding="utf-8")
        code, _, err = self.finish(started["id"], outcome)
        self.assertEqual(code, 0, err)
        return started

    def summary(self) -> str:
        code, out, err = self.run_cli("summary", "--record", str(self.record))
        self.assertEqual(code, 0, err)
        return out

    def run_passes_to_style(self) -> None:
        """Author writes the draft, then every pass up to and including the style check."""
        self.begin()
        self.run_role("author", edit=DRAFT)
        self.run_role("background", edit=DRAFT + "\n## 3. Background\n\nModules.\n")
        self.run_role("clarity")
        self.run_role("reviser", edit=self.draft.read_text(encoding="utf-8") + "\n## Appendix B. Glossary\n\n| Term | Meaning |\n")
        self.run_role("content-review")
        self.run_role("style")


class BeginTests(RecordCase):
    def test_begin_writes_an_empty_record(self) -> None:
        self.begin("walkthrough")
        record = json.loads(self.record.read_text(encoding="utf-8"))
        self.assertEqual(record["mode"], "walkthrough")
        self.assertEqual(record["draft"], str(self.draft))
        self.assertEqual(record["dispatches"], [])

    def test_a_second_begin_on_the_same_record_is_refused(self) -> None:
        self.begin()
        code, _, err = self.run_cli("begin", "--record", str(self.record), "--mode", "prepare", "--draft", str(self.draft))
        self.assertEqual(code, 1)
        self.assertIn("already exists", err)

    def test_start_without_a_record_is_refused(self) -> None:
        self.assertIn("begin", self.refuse_start("author"))


class StartTests(RecordCase):
    def test_start_prints_the_route_tier_and_an_existing_brief(self) -> None:
        self.begin()
        for role, tier in dispatch_record.ROLES.items():
            with self.subTest(role=role):
                brief = SKILL_DIR / tier[1]
                self.assertTrue(brief.is_file(), brief)
        started = self.start("author")
        self.assertEqual((started["id"], started["role"], started["tier"]), ("d1", "author", "author"))
        self.assertEqual((started["attempt"], started["route"]), (1, "tier"))
        self.assertTrue(Path(started["brief"]).is_absolute())
        self.assertEqual(Path(started["brief"]), SKILL_DIR / "roles" / "author.md")

    def test_an_unknown_role_is_a_usage_error(self) -> None:
        self.begin()
        code, _, _ = self.run_cli("start", "--record", str(self.record), "--role", "pr-reviewer")
        self.assertEqual(code, 2)

    def test_a_dispatch_cannot_start_while_another_is_open(self) -> None:
        self.begin()
        self.start("author")
        self.assertIn("still open", self.refuse_start("reviser"))

    def test_each_pass_waits_for_its_predecessor(self) -> None:
        self.begin()
        steps = (("background", "author"), ("clarity", "background"), ("content-review", "clarity"), ("content-review", "reviser"), ("style", "content-review"))
        for role, predecessor in steps:
            with self.subTest(role=role, predecessor=predecessor):
                self.assertIn(predecessor, self.refuse_start(role))
            self.run_role(predecessor, edit=DRAFT if predecessor in ("author", "background") else None)

    def test_the_content_review_needs_a_reviser_after_the_clarity_pass(self) -> None:
        self.begin()
        self.run_role("reviser")
        self.run_role("author", edit=DRAFT)
        self.run_role("background")
        self.run_role("clarity")
        self.assertIn("reviser", self.refuse_start("content-review"))
        self.run_role("reviser")
        self.assertEqual(self.start("content-review")["attempt"], 1)

    def test_launch_settings_are_recorded_as_requested(self) -> None:
        self.begin()
        started = self.start("author", "--launch-model", "inherit", "--launch-effort", "high")
        self.finish(started["id"])
        summary = self.summary()
        self.assertIn("inherit, high", summary)
        self.assertIn("as requested", summary)


class RetryTests(RecordCase):
    def test_retry_then_escalation_then_stop(self) -> None:
        self.begin()
        routes = []
        for _ in range(3):
            started = self.start("author")
            routes.append((started["attempt"], started["route"]))
            self.finish(started["id"], "failed")
        self.assertEqual(routes, [(1, "tier"), (2, "retry"), (3, "escalation")])
        self.assertIn("3 times", self.refuse_start("author"))

    def test_a_success_resets_the_ladder(self) -> None:
        self.begin()
        self.run_role("reviser", outcome="blocked")
        self.run_role("reviser")
        self.assertEqual(self.start("reviser")["attempt"], 1)

    def test_the_round_stops_at_its_dispatch_cap(self) -> None:
        self.begin()
        for _ in range(dispatch_record.MAX_DISPATCHES):
            self.run_role("reviser")
        self.assertIn(str(dispatch_record.MAX_DISPATCHES), self.refuse_start("reviser"))


class SnapshotTests(RecordCase):
    def test_a_failed_dispatch_restores_the_draft(self) -> None:
        self.begin()
        self.draft.write_text(DRAFT, encoding="utf-8")
        started = self.start("reviser")
        self.assertTrue(Path(started["snapshot"]).is_file())
        self.draft.write_text("half applied\n", encoding="utf-8")
        code, result, _ = self.finish(started["id"], "failed")
        self.assertEqual(code, 0)
        self.assertTrue(result["restored"])
        self.assertEqual(self.draft.read_text(encoding="utf-8"), DRAFT)

    def test_a_failed_author_removes_the_draft_it_started_without(self) -> None:
        self.begin()
        started = self.start("author")
        self.assertIsNone(started["snapshot"])
        self.draft.write_text("partial\n", encoding="utf-8")
        self.finish(started["id"], "blocked")
        self.assertFalse(self.draft.exists())

    def test_a_done_dispatch_keeps_its_edit_and_reports_the_change(self) -> None:
        self.begin()
        self.draft.write_text(DRAFT, encoding="utf-8")
        started = self.start("reviser")
        self.draft.write_text(DRAFT + "More.\n", encoding="utf-8")
        _, result, _ = self.finish(started["id"])
        self.assertTrue(result["draftChanged"])
        self.assertFalse(result["restored"])
        self.assertTrue(self.draft.read_text(encoding="utf-8").endswith("More.\n"))


class AgentTests(RecordCase):
    def test_a_reused_agent_closes_the_dispatch_as_failed_so_a_retry_can_start(self) -> None:
        self.begin()
        self.draft.write_text(DRAFT, encoding="utf-8")
        first = self.start("reviser")
        self.finish(first["id"], agent_id="same")
        second = self.start("reviser")
        self.draft.write_text("edited by a reused agent\n", encoding="utf-8")
        code, _, err = self.finish(second["id"], agent_id="same")
        self.assertEqual(code, 1)
        self.assertIn("reused", err)
        self.assertEqual(self.draft.read_text(encoding="utf-8"), DRAFT)
        self.assertEqual(self.start("reviser")["attempt"], 2)

    def test_the_dispatch_id_stands_in_for_a_launcher_without_ids(self) -> None:
        self.begin()
        for _ in range(2):
            started = self.start("reviser")
            code, _, err = self.finish(started["id"], agent_id=started["id"])
            self.assertEqual(code, 0, err)

    def test_a_subagent_dispatch_needs_an_agent_id(self) -> None:
        self.begin()
        started = self.start("reviser")
        code, _, err = self.run_cli("finish", "--record", str(self.record), "--id", started["id"], "--outcome", "done")
        self.assertEqual(code, 1)
        self.assertIn("--agent-id", err)
        self.assertIn("still open", self.refuse_start("reviser"))

    def test_finishing_a_dispatch_that_is_not_open_is_refused(self) -> None:
        self.begin()
        started = self.start("reviser")
        self.finish(started["id"])
        code, _, err = self.finish(started["id"], agent_id="other")
        self.assertEqual(code, 1)
        self.assertIn("not open", err)


class ClarityGuardTests(RecordCase):
    def test_a_clarity_pass_that_edits_the_draft_fails_and_is_restored(self) -> None:
        self.begin()
        self.run_role("author", edit=DRAFT)
        self.run_role("background")
        started = self.start("clarity")
        self.draft.write_text("rewritten\n", encoding="utf-8")
        code, _, err = self.finish(started["id"])
        self.assertEqual(code, 1)
        self.assertIn("clarity", err)
        self.assertEqual(self.draft.read_text(encoding="utf-8"), DRAFT)
        self.assertEqual(self.start("clarity")["attempt"], 2)


class ConfirmationTests(RecordCase):
    def test_no_confirmation_when_the_draft_is_unchanged_since_the_style_check(self) -> None:
        self.run_passes_to_style()
        self.assertIn("not changed", self.refuse_start("style"))
        self.assertIn("Style confirmation: not needed", self.summary())

    def test_a_change_after_the_style_check_owes_one_scoped_confirmation(self) -> None:
        self.run_passes_to_style()
        text = self.draft.read_text(encoding="utf-8")
        self.run_role("reviser", edit=text.replace("How.", "How, with a capture."))
        self.assertIn("Style confirmation: owed", self.summary())
        confirmation = self.start("style")
        self.assertTrue(confirmation["confirmation"])
        self.assertEqual(confirmation["changedSections"], ["2. Shape"])
        self.finish(confirmation["id"])
        self.assertIn("Style confirmation: ran", self.summary())
        self.run_role("reviser", edit=self.draft.read_text(encoding="utf-8") + "\nLate edit.\n")
        self.assertIn("already ran", self.refuse_start("style"))

    def test_a_failed_confirmation_can_be_retried(self) -> None:
        self.run_passes_to_style()
        self.run_role("reviser", edit=self.draft.read_text(encoding="utf-8").replace("Why.", "Why, restated."))
        first = self.start("style")
        self.finish(first["id"], "failed")
        retry = self.start("style")
        self.assertTrue(retry["confirmation"])
        self.assertEqual(retry["attempt"], 2)

    def test_a_restored_failed_edit_owes_no_confirmation(self) -> None:
        self.run_passes_to_style()
        started = self.start("reviser")
        self.draft.write_text("broken\n", encoding="utf-8")
        self.finish(started["id"], "failed")
        self.assertIn("not changed", self.refuse_start("style"))


class InlineTests(RecordCase):
    def test_inline_work_needs_the_users_words_and_is_reported(self) -> None:
        self.begin()
        started = self.start("author", "--inline-authorization", "Write it yourself, no subagents.")
        self.assertTrue(started["inline"])
        code, out, err = self.run_cli("finish", "--record", str(self.record), "--id", started["id"], "--outcome", "done")
        self.assertEqual(code, 0, out + err)
        self.assertIn('"Write it yourself, no subagents."', self.summary())

    def test_an_empty_authorization_is_a_usage_error(self) -> None:
        self.begin()
        code, _, _ = self.run_cli("start", "--record", str(self.record), "--role", "author", "--inline-authorization", "  ")
        self.assertEqual(code, 2)


class SummaryTests(RecordCase):
    def test_the_summary_tables_every_dispatch_with_its_outcome(self) -> None:
        self.run_passes_to_style()
        self.run_role("thread-writer")
        summary = self.summary()
        self.assertIn("| Dispatch | Role | Tier | Attempt | Launched with | Outcome | Note |", summary)
        self.assertEqual(summary.count("| done |"), 7)
        self.assertIn("7 of 14 dispatches", summary)


class ChangedSectionsTests(unittest.TestCase):
    def test_headings_inside_fences_are_not_sections(self) -> None:
        before = "# T\n\n## 1. A\n\nx\n\n```text\n## not a heading\n```\n\n## 2. B\n\ny\n"
        after = before.replace("```text\n## not a heading", "```text\n## not a heading, edited")
        self.assertEqual(dispatch_record.changed_sections(before, after), ["1. A"])

    def test_a_new_or_renamed_heading_counts_as_changed(self) -> None:
        before = "# T\n\n## 1. A\n\nx\n"
        after = "# T\n\n## 1. A renamed\n\nx\n\n## 2. New\n\nz\n"
        self.assertEqual(dispatch_record.changed_sections(before, after), ["1. A renamed", "2. New"])


class HelpTests(RecordCase):
    def test_help_exits_zero(self) -> None:
        code, out, _ = self.run_cli("--help")
        self.assertEqual(code, 0)
        self.assertIn("begin", out)


if __name__ == "__main__":
    unittest.main()
