"""Every finished walkthrough carries its Open questions section, one file
defines it, and no other file gives a writer a reason to invent a question.
"""

from __future__ import annotations

import importlib.util
import re
import sys
import unittest
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parents[1]
SKILL_DIR = SCRIPTS_DIR.parent
STRUCTURE = SKILL_DIR / "walkthrough" / "structure.md"
MENTION_RE = re.compile(r"open questions?\b|questions for the reviewer", re.IGNORECASE)
FENCE_RE = re.compile(r"^ *```markdown\n(.*?)^ *```$", re.MULTILINE | re.DOTALL)
OTHER_WRITERS = ("roles/author.md", "roles/reviser.md", "roles/thread-writer.md")
NEVER_RE = re.compile(r"\bnever\b[^.]*\bopen question", re.IGNORECASE)

sys.path.insert(0, str(SCRIPTS_DIR))
_spec = importlib.util.spec_from_file_location("save_artifact_contract", SCRIPTS_DIR / "save-artifact.py")
save_artifact = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(save_artifact)


def read(relative_path: str) -> str:
    return (SKILL_DIR / relative_path).read_text(encoding="utf-8")


def one_line(text: str) -> str:
    return " ".join(text.split())


def definition() -> str:
    """Return the body of structure.md's Open questions section. The numbered
    heading inside its example does not end it.
    """
    match = re.search(r"^## Open questions\n(.*?)(?=^## (?!\d))", STRUCTURE.read_text(encoding="utf-8"), re.MULTILINE | re.DOTALL)
    if match is None:
        raise AssertionError("structure.md has no '## Open questions' section")
    return match.group(1)


NO_QUESTIONS_STATEMENT = "There are no open questions for the reviewer."


class DefinitionTests(unittest.TestCase):
    def test_the_section_is_always_present_in_a_finished_walkthrough(self) -> None:
        text = one_line(definition())
        self.assertIn("always present in a finished walkthrough", text)
        self.assertIn(NO_QUESTIONS_STATEMENT, text)
        self.assertNotIn("leave out the heading", text)
        self.assertNotIn("A walkthrough without it is complete", text)

    def test_open_questions_are_never_omitted_and_never_conditional(self) -> None:
        text = one_line(read("walkthrough/structure.md"))
        self.assertIn("Purpose, Background technical context, Open questions, and both appendices are never omitted", text)
        self.assertNotIn("only when there is a genuine one", text)
        self.assertNotIn("only for a question that passes its test", text)

    def test_the_statement_is_the_one_the_publisher_accepts(self) -> None:
        self.assertEqual(save_artifact.NO_OPEN_QUESTIONS_STATEMENT, NO_QUESTIONS_STATEMENT)
        self.assertIn(NO_QUESTIONS_STATEMENT, one_line(read("roles/open-questions.md")))

    def test_every_example_passes_the_check_a_published_walkthrough_must_pass(self) -> None:
        examples = FENCE_RE.findall(definition())
        self.assertTrue(examples)
        for example in examples:
            with self.subTest(example=example):
                self.assertRegex(example, MENTION_RE)
                save_artifact.check_open_questions(example.splitlines())

    def test_the_contract_names_every_label_the_check_accepts(self) -> None:
        for label in save_artifact.ACTION_LABELS:
            with self.subTest(label=label):
                self.assertIn(f"`**{label}**`", definition())


class OneWriterTests(unittest.TestCase):
    def test_the_definition_names_the_only_writer(self) -> None:
        self.assertIn("Only the [`open-questions` role](../roles/open-questions.md) writes", one_line(definition()))

    def test_every_other_writing_role_is_told_never_to_write_one(self) -> None:
        for name in OTHER_WRITERS:
            with self.subTest(name=name):
                self.assertRegex(one_line(read(name)), NEVER_RE)

    def test_the_controller_never_writes_one(self) -> None:
        contract = one_line(read("contracts/orchestration.md"))
        self.assertIn("Never write an open question, a recommendation, or an alternative yourself", contract)

    def test_no_question_is_a_complete_result_for_the_writer(self) -> None:
        self.assertIn("a round that ends with no question is complete", one_line(read("roles/open-questions.md")))

    def test_only_the_definition_and_the_writer_quote_the_statement(self) -> None:
        for name in (
            "roles/author.md",
            "roles/reviser.md",
            "roles/thread-writer.md",
            "contracts/orchestration.md",
            "modes/walkthrough.md",
            "modes/prepare.md",
            "walkthrough/pass-content-review.md",
            "walkthrough/pass-style-check.md",
        ):
            with self.subTest(name=name):
                self.assertNotIn(NO_QUESTIONS_STATEMENT, read(name))

    def test_the_style_check_reports_a_missing_section_instead_of_writing_it(self) -> None:
        text = one_line(read("walkthrough/pass-style-check.md"))
        self.assertIn("Report a missing Open questions section", text)
        self.assertNotIn("Never report that a walkthrough has no open questions", text)

    def test_a_round_without_the_phase_publishes_no_walkthrough(self) -> None:
        text = one_line(read("contracts/orchestration.md"))
        self.assertIn("cannot publish a walkthrough", text)
        self.assertNotIn("asks the reviewer nothing", text)


class NoBiasTests(unittest.TestCase):
    def test_every_file_that_mentions_open_questions_links_to_the_definition(self) -> None:
        for path in sorted(SKILL_DIR.rglob("*.md")):
            text = path.read_text(encoding="utf-8")
            if path == STRUCTURE or not MENTION_RE.search(text):
                continue
            with self.subTest(path=str(path.relative_to(SKILL_DIR))):
                self.assertIn("structure.md#open-questions", text)

    def test_the_plan_never_feeds_an_answer_into_open_questions(self) -> None:
        rows = [line for line in read("walkthrough/planning.md").splitlines() if line.startswith("|")]
        self.assertTrue(rows)
        for row in rows:
            with self.subTest(row=row[:60]):
                self.assertNotRegex(row, MENTION_RE)

    def test_the_example_decision_file_adds_no_open_question(self) -> None:
        rows = re.findall(r"^\| Q\d+ \|.*$", read("contracts/orchestration.md"), re.MULTILINE)
        self.assertTrue(rows)
        for row in rows:
            with self.subTest(row=row):
                self.assertNotRegex(row, MENTION_RE)

    def test_the_appendices_do_not_assume_the_section_exists(self) -> None:
        for name in ("walkthrough/structure.md", "walkthrough/pass-style-check.md"):
            with self.subTest(name=name):
                self.assertNotIn("after Open questions when nothing is cited", one_line(read(name)))


if __name__ == "__main__":
    unittest.main()
