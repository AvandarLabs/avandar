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
DISPATCH_RECORD_DIR = SCRIPTS_DIR / "dispatch-record"


def _load(module_name: str, file_name: str):
    spec = importlib.util.spec_from_file_location(module_name, DISPATCH_RECORD_DIR / file_name)
    module = importlib.util.module_from_spec(spec)
    sys.modules[module_name] = module
    spec.loader.exec_module(module)
    return module


# The script imports these two siblings by name, so they load first.
dispatch_rules = _load("dispatch_rules", "dispatch_rules.py")
draft_sections = _load("draft_sections", "draft_sections.py")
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
        stdout, stderr = io.StringIO(), io.StringIO()
        code = dispatch_record.main(["dispatch-record.py", *args], stdout=stdout, stderr=stderr)
        return code, stdout.getvalue(), stderr.getvalue()

    def begin(self, mode: str = "prepare", pass_tier: str = "full") -> None:
        code, _, stderr = self.run_cli("begin", "--record", str(self.record), "--mode", mode, "--pass-tier", pass_tier, "--draft", str(self.draft))
        self.assertEqual(code, 0, stderr)

    def start(self, role: str, *extra_args: str) -> dict:
        code, stdout, stderr = self.run_cli("start", "--record", str(self.record), "--role", role, *extra_args)
        self.assertEqual(code, 0, stderr)
        return json.loads(stdout)

    def refuse_start(self, role: str, *extra_args: str) -> str:
        code, stdout, stderr = self.run_cli("start", "--record", str(self.record), "--role", role, *extra_args)
        self.assertEqual(code, 1, stdout + stderr)
        return stderr

    def finish(self, dispatch_id: str, outcome: str = "done", agent_id: str | None = None, *extra_args: str) -> tuple[int, dict, str]:
        agent_args = ["--agent-id", agent_id if agent_id is not None else f"agent-{dispatch_id}"]
        code, stdout, stderr = self.run_cli("finish", "--record", str(self.record), "--id", dispatch_id, "--outcome", outcome, *agent_args, *extra_args)
        return code, (json.loads(stdout) if stdout.strip() else {}), stderr

    def run_role(self, role: str, *, edit: str | None = None, outcome: str = "done") -> dict:
        started = self.start(role)
        if edit is not None:
            self.draft.write_text(edit, encoding="utf-8")
        code, _, stderr = self.finish(started["id"], outcome)
        self.assertEqual(code, 0, stderr)
        return started

    def summary(self) -> str:
        code, stdout, stderr = self.run_cli("summary", "--record", str(self.record))
        self.assertEqual(code, 0, stderr)
        return stdout

    def run_passes_to_style(self) -> None:
        """Begin the round and have the author write the draft, then run
        every pass up to and including the style check.
        """
        self.begin()
        self.run_role("author", edit=DRAFT)
        self.run_role("background", edit=DRAFT + "\n## 3. Background\n\nModules.\n")
        self.run_role("clarity")
        self.run_role("reviser", edit=self.draft.read_text(encoding="utf-8") + "\n## Appendix B. Glossary\n\n| Term | Meaning |\n")
        self.run_role("content-review")
        self.run_role("open-questions")
        self.run_role("style")


class BeginTests(RecordCase):
    def test_begin_writes_an_empty_record(self) -> None:
        self.begin("walkthrough")
        record = json.loads(self.record.read_text(encoding="utf-8"))
        self.assertEqual(record["mode"], "walkthrough")
        self.assertEqual(record["passTier"], "full")
        self.assertEqual(record["draft"], str(self.draft))
        self.assertEqual(record["dispatches"], [])

    def test_begin_needs_a_known_pass_tier(self) -> None:
        base_args = ("begin", "--record", str(self.record), "--mode", "prepare", "--draft", str(self.draft))
        self.assertEqual(self.run_cli(*base_args)[0], 2)
        self.assertEqual(self.run_cli(*base_args, "--pass-tier", "medium")[0], 2)
        self.assertFalse(self.record.exists())

    def test_a_second_begin_on_the_same_record_is_refused(self) -> None:
        self.begin()
        code, _, stderr = self.run_cli("begin", "--record", str(self.record), "--mode", "prepare", "--pass-tier", "full", "--draft", str(self.draft))
        self.assertEqual(code, 1)
        self.assertIn("already exists", stderr)

    def test_start_without_a_record_is_refused(self) -> None:
        self.assertIn("begin", self.refuse_start("author"))


class StartTests(RecordCase):
    def test_start_prints_the_route_tier_and_an_existing_brief(self) -> None:
        self.begin()
        started = self.start("author")
        self.assertEqual((started["id"], started["role"], started["tier"]), ("d1", "author", "author"))
        self.assertEqual((started["attempt"], started["route"]), (1, "tier"))
        self.assertTrue(Path(started["brief"]).is_absolute())
        self.assertEqual(Path(started["brief"]), SKILL_DIR / "roles" / "author.md")
        self.assertTrue(Path(started["brief"]).is_file())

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
        steps = (("background", "author"), ("clarity", "background"), ("content-review", "clarity"), ("content-review", "reviser"), ("open-questions", "content-review"), ("style", "open-questions"))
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


class SmallPassTierTests(RecordCase):
    def test_a_small_round_refuses_the_background_and_clarity_passes(self) -> None:
        self.begin(pass_tier="small")
        self.run_role("author", edit=DRAFT)
        for role in ("background", "clarity"):
            with self.subTest(role=role):
                self.assertIn("small pass tier", self.refuse_start(role))

    def test_a_small_round_runs_the_content_review_after_the_author(self) -> None:
        self.begin(pass_tier="small")
        self.assertIn("author", self.refuse_start("content-review"))
        self.run_role("author", edit=DRAFT)
        self.run_role("content-review")
        self.assertEqual(self.start("open-questions")["attempt"], 1)

    def test_the_summary_names_the_pass_tier(self) -> None:
        self.begin(pass_tier="small")
        self.assertIn("Pass tier: small.", self.summary())


class OpenQuestionsDispatchTests(RecordCase):
    def test_it_runs_between_the_content_review_and_the_style_check(self) -> None:
        self.begin(pass_tier="small")
        self.run_role("author", edit=DRAFT)
        self.assertIn("content-review", self.refuse_start("open-questions"))
        self.run_role("content-review")
        self.assertIn("open-questions", self.refuse_start("style"))
        self.run_role("open-questions")
        self.assertEqual(self.start("style")["attempt"], 1)

    def test_the_style_check_stays_blocked_once_every_attempt_has_failed(self) -> None:
        self.begin(pass_tier="small")
        self.run_role("author", edit=DRAFT)
        self.run_role("content-review")
        for _ in range(dispatch_rules.MAX_ATTEMPTS):
            self.assertIn("open-questions", self.refuse_start("style"))
            self.run_role("open-questions", outcome="failed")
        self.assertIn("open-questions", self.refuse_start("style"))
        self.assertIn("3 times", self.refuse_start("open-questions"))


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
        retry = self.run_role("reviser")
        self.assertEqual((retry["attempt"], retry["route"]), (2, "retry"))
        self.assertEqual(self.start("reviser")["attempt"], 1)

    def test_the_round_stops_at_its_dispatch_cap(self) -> None:
        self.begin()
        for _ in range(dispatch_rules.MAX_DISPATCHES):
            self.run_role("reviser")
        self.assertIn(str(dispatch_rules.MAX_DISPATCHES), self.refuse_start("reviser"))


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


class ThreadWriterTests(RecordCase):
    def test_retry_starts_without_failed_threads_or_their_correction(self) -> None:
        self.begin()
        self.draft.write_text(DRAFT, encoding="utf-8")
        corrected = DRAFT.replace("Why.", "Corrected.")
        for outcome in ("failed", "blocked"):
            started = self.start("thread-writer")
            pending = Path(started["pendingThreads"])
            self.assertFalse(pending.exists())
            pending.write_text('[{"body":"Partial"}]', encoding="utf-8")
            self.draft.write_text(corrected, encoding="utf-8")
            code, result, stderr = self.finish(started["id"], outcome)
            self.assertEqual(code, 0, stderr)
            self.assertNotIn("acceptedThreads", result)
            self.assertFalse(pending.exists())
            self.assertEqual(self.draft.read_text(encoding="utf-8"), DRAFT)

        retry = self.start("thread-writer")
        batch = Path(retry["pendingThreads"])
        self.assertNotEqual(batch, pending)
        batch.write_text('[{"body":"Corrected"}]', encoding="utf-8")
        self.draft.write_text(corrected, encoding="utf-8")
        code, result, stderr = self.finish(retry["id"])
        self.assertEqual(code, 0, stderr)
        self.assertEqual(Path(result["acceptedThreads"]).read_text(encoding="utf-8"), '[{"body":"Corrected"}]')
        self.assertEqual(self.draft.read_text(encoding="utf-8"), corrected)

    def test_reused_writer_cannot_publish_a_batch_even_when_it_reports_done(self) -> None:
        self.begin()
        self.run_role("author", edit=DRAFT)
        started = self.start("thread-writer")
        pending = Path(started["pendingThreads"])
        pending.write_text("[]", encoding="utf-8")
        code, result, _ = self.finish(started["id"], agent_id="agent-d1")
        self.assertEqual(code, 1)
        self.assertNotIn("acceptedThreads", result)
        self.assertFalse(pending.exists())

    def test_missing_batch_fails_and_restores_the_draft(self) -> None:
        self.begin()
        started = self.start("thread-writer")
        self.draft.write_text(DRAFT, encoding="utf-8")
        code, result, _ = self.finish(started["id"])
        self.assertEqual(code, 1)
        self.assertEqual(result["outcome"], "failed")
        self.assertFalse(self.draft.exists())


class AgentTests(RecordCase):
    def test_a_reused_agent_closes_the_dispatch_as_failed_so_a_retry_can_start(self) -> None:
        self.begin()
        self.draft.write_text(DRAFT, encoding="utf-8")
        first_dispatch = self.start("reviser")
        self.finish(first_dispatch["id"], agent_id="same")
        second_dispatch = self.start("reviser")
        self.draft.write_text("edited by a reused agent\n", encoding="utf-8")
        code, result, stderr = self.finish(second_dispatch["id"], agent_id="same")
        self.assertEqual(code, 1)
        self.assertEqual(result["outcome"], "failed")
        self.assertIn("reused", stderr)
        self.assertEqual(self.draft.read_text(encoding="utf-8"), DRAFT)
        self.assertEqual(self.start("reviser")["attempt"], 2)

    def test_the_dispatch_id_stands_in_for_a_launcher_without_ids(self) -> None:
        self.begin()
        for _ in range(2):
            started = self.start("reviser")
            code, _, stderr = self.finish(started["id"], agent_id=started["id"])
            self.assertEqual(code, 0, stderr)

    def test_a_subagent_dispatch_needs_an_agent_id(self) -> None:
        self.begin()
        started = self.start("reviser")
        code, _, stderr = self.run_cli("finish", "--record", str(self.record), "--id", started["id"], "--outcome", "done")
        self.assertEqual(code, 1)
        self.assertIn("--agent-id", stderr)
        self.assertIn("still open", self.refuse_start("reviser"))

    def test_finishing_a_dispatch_that_is_not_open_is_refused(self) -> None:
        self.begin()
        started = self.start("reviser")
        self.finish(started["id"])
        code, _, stderr = self.finish(started["id"], agent_id="other")
        self.assertEqual(code, 1)
        self.assertIn("not open", stderr)


class OrcaWorkerTests(RecordCase):
    WORKER_IDS = ("ctx_0a1b2c3d4e5f", "structworker_7f3a", "task_0a1b2c3d4e5f", "term_0a1b2c3d")

    def test_an_orca_worker_cannot_finish_a_role_without_the_native_tools_error(self) -> None:
        self.begin()
        started = self.start("author")
        for agent_id in self.WORKER_IDS:
            with self.subTest(agent_id=agent_id):
                code, _, stderr = self.finish(started["id"], "done", agent_id)
                self.assertEqual(code, 1)
                self.assertIn("native subagent", stderr)
                self.assertIn("--orca-reason", stderr)
        self.assertEqual(self.finish(started["id"], "failed", self.WORKER_IDS[0])[0], 0)

    def test_the_summary_shows_why_an_orca_worker_replaced_a_subagent(self) -> None:
        self.begin()
        started = self.start("author")
        code, _, stderr = self.finish(started["id"], "done", self.WORKER_IDS[0], "--orca-reason", "unknown model gpt-x")
        self.assertEqual(code, 0, stderr)
        self.assertIn("Orca worker instead of a native subagent (author): unknown model gpt-x", self.summary())

    def test_an_empty_reason_is_a_usage_error(self) -> None:
        self.begin()
        started = self.start("author")
        self.assertEqual(self.finish(started["id"], "done", self.WORKER_IDS[0], "--orca-reason", " ")[0], 2)

    def test_a_native_agent_id_needs_no_reason(self) -> None:
        self.begin()
        started = self.start("author")
        self.assertEqual(self.finish(started["id"], "done", "/root/author_ctx")[0], 0)


class ClarityGuardTests(RecordCase):
    def test_a_clarity_pass_that_edits_the_draft_fails_and_is_restored(self) -> None:
        self.begin()
        self.run_role("author", edit=DRAFT)
        self.run_role("background")
        started = self.start("clarity")
        self.draft.write_text("rewritten\n", encoding="utf-8")
        code, result, stderr = self.finish(started["id"])
        self.assertEqual(code, 1)
        self.assertEqual(result["outcome"], "failed")
        self.assertIn("clarity", stderr)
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
        first_confirmation = self.start("style")
        self.finish(first_confirmation["id"], "failed")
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
    def test_an_inline_dispatch_finishes_without_an_agent_id(self) -> None:
        self.begin()
        started = self.start("author", "--inline-authorization", "Write it yourself, no subagents.")
        self.assertTrue(started["inline"])
        code, stdout, stderr = self.run_cli("finish", "--record", str(self.record), "--id", started["id"], "--outcome", "done")
        self.assertEqual(code, 0, stdout + stderr)

    def test_the_summary_quotes_the_users_inline_authorization(self) -> None:
        self.begin()
        self.start("author", "--inline-authorization", "Write it yourself, no subagents.")
        self.assertIn('"Write it yourself, no subagents."', self.summary())

    def test_an_empty_or_blank_authorization_is_a_usage_error(self) -> None:
        self.begin()
        for words in ("", "  "):
            with self.subTest(words=words):
                code, _, _ = self.run_cli("start", "--record", str(self.record), "--role", "author", "--inline-authorization", words)
                self.assertEqual(code, 2)


class SummaryTests(RecordCase):
    def test_the_summary_tables_every_dispatch_with_its_outcome(self) -> None:
        self.begin()
        self.run_role("author", outcome="failed")
        self.run_role("author", outcome="blocked")
        self.run_role("author", edit=DRAFT)
        self.start("reviser")
        summary = self.summary()
        rows = [line.split("|") for line in summary.splitlines() if line.startswith("| d")]
        self.assertIn("| Dispatch | Role | Tier | Attempt | Launched with | Outcome | Note |", summary)
        self.assertEqual({cells[1].strip(): cells[6].strip() for cells in rows}, {"d1": "failed", "d2": "blocked", "d3": "done", "d4": "open"})
        self.assertIn("4 of 14 dispatches", summary)


class ChangedSectionsTests(unittest.TestCase):
    def test_repeated_subheadings_scope_edits_to_their_numbered_section(self) -> None:
        original = (
            "# Title\n## 4. Edits\n### 4.1 First edit\n#### The Problem\nFirst.\n#### The Solution\nKeep.\n"
            "## 5. Imports\n### 5.1 New import\n#### The Problem\nSecond.\n#### The Solution\nKeep.\n"
        )
        edited = original.replace("First.", "Second.")
        self.assertEqual(draft_sections.get_changed_sections_from_drafts(original, edited), ["4. Edits"])

    def test_headings_inside_fences_are_not_sections(self) -> None:
        old_draft = "# T\n\n## 1. A\n\nx\n\n```text\n## not a heading\n```\n\n## 2. B\n\ny\n"
        new_draft = old_draft.replace("```text\n## not a heading", "```text\n## not a heading, edited")
        self.assertEqual(draft_sections.get_changed_sections_from_drafts(old_draft, new_draft), ["1. A"])

    def test_a_new_or_renamed_heading_counts_as_changed(self) -> None:
        old_draft = "# T\n\n## 1. A\n\nx\n"
        new_draft = "# T\n\n## 1. A renamed\n\nx\n\n## 2. New\n\nz\n"
        self.assertEqual(draft_sections.get_changed_sections_from_drafts(old_draft, new_draft), ["1. A renamed", "2. New"])


class HelpTests(RecordCase):
    def test_help_exits_zero(self) -> None:
        code, stdout, _ = self.run_cli("--help")
        self.assertEqual(code, 0)
        self.assertIn("begin", stdout)


if __name__ == "__main__":
    unittest.main()
