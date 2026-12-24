"""The controller contract's prose agrees with dispatch-record.py and keeps
its boundaries, and no skill file names a model.
"""

from __future__ import annotations

import importlib.util
import io
import json
import re
import sys
import tempfile
import unittest
from itertools import dropwhile, takewhile
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parents[1]
SKILL_DIR = SCRIPTS_DIR.parent
DISPATCH_RECORD_DIR = SCRIPTS_DIR / "dispatch-record"
CONTRACT = SKILL_DIR / "contracts" / "orchestration.md"
INDEPENDENT_READERS = ("background", "clarity", "content-review", "style")
# The order one round can start every role in, each after its predecessor.
ROUND_ORDER = ("author", "background", "clarity", "reviser", "content-review", "open-questions", "style", "thread-writer")
PASS_IDS = {
    "pass-background.md": ("B1",),
    "pass-clarity.md": ("P1", "H1", "Q1", "U1"),
    "pass-content-review.md": ("R1",),
    "pass-style-check.md": ("S1",),
}
# Model names and model ids. Product names such as an agent's own lowercase
# name in a thread's author field are allowed.
MODEL_NAME_RE = re.compile(
    r"\b(opus|sonnet|haiku|fable|grok|gpt-\d|gemini-\d|claude-(?:opus|sonnet|haiku|fable)|muse wonder)\b",
    re.IGNORECASE,
)
PARENT_RE = re.compile(r"\bparent\b", re.IGNORECASE)


def _load(module_name: str, file_name: str):
    spec = importlib.util.spec_from_file_location(module_name, DISPATCH_RECORD_DIR / file_name)
    module = importlib.util.module_from_spec(spec)
    sys.modules[module_name] = module
    spec.loader.exec_module(module)
    return module


# The script imports these two siblings by name, so they load first.
dispatch_rules = _load("dispatch_rules", "dispatch_rules.py")
_load("draft_sections", "draft_sections.py")
dispatch_record = _load("dispatch_record_contract", "dispatch-record.py")


def section(text: str, heading: str) -> str:
    """Return the body under a `##` or `###` heading, up to the next heading
    of that level or higher.
    """
    match = re.search(rf"^(#{{2,3}}) {re.escape(heading)}\s*$", text, re.MULTILINE)
    if not match:
        raise AssertionError(f"missing heading {heading!r}")
    level = len(match.group(1))
    rest = text[match.end():]
    next_heading_match = re.search(rf"^#{{1,{level}}} ", rest, re.MULTILINE)
    return rest[: next_heading_match.start()] if next_heading_match else rest


def table_rows(text: str) -> list[list[str]]:
    """Return the cells of each body row in the text's first markdown table."""
    lines = text.splitlines()
    table_lines = takewhile(lambda line: line.startswith("|"), dropwhile(lambda line: not line.startswith("|"), lines))
    rows = [[cell.strip() for cell in line.strip().strip("|").split("|")] for line in table_lines if not re.match(r"^\|\s*-", line)]
    return rows[1:]


def skill_text_files() -> list[Path]:
    return [
        path
        for path in sorted(SKILL_DIR.rglob("*"))
        if path.suffix in (".md", ".py") and path.is_file() and "__pycache__" not in path.parts and path != Path(__file__).resolve()
    ]


def run_cli(*args: str) -> str:
    """Run the record script's command line and return what it printed,
    failing the test on a nonzero exit.
    """
    stdout, stderr = io.StringIO(), io.StringIO()
    code = dispatch_record.main(["dispatch-record.py", *args], stdout=stdout, stderr=stderr)
    if code != 0:
        raise AssertionError(stderr.getvalue())
    return stdout.getvalue()


def start_and_finish(record_path: Path, role: str) -> dict:
    """Start a dispatch of the role, finish it done, and return what `start`
    printed.
    """
    started = json.loads(run_cli("start", "--record", str(record_path), "--role", role))
    if role == "thread-writer":
        Path(started["pendingThreads"]).write_text("[]", encoding="utf-8")
    run_cli("finish", "--record", str(record_path), "--id", started["id"], "--outcome", "done", "--agent-id", started["id"])
    return started


def start_every_role() -> dict[str, dict]:
    """Run one round through every role and return what `start` printed for
    each role.
    """
    with tempfile.TemporaryDirectory() as scratch_dir:
        record_path = Path(scratch_dir) / "dispatch-record.json"
        draft_path = Path(scratch_dir) / "walkthrough.md"
        draft_path.write_text("# Title\n", encoding="utf-8")
        run_cli("begin", "--record", str(record_path), "--mode", "prepare", "--pass-tier", "full", "--draft", str(draft_path))
        return {role: start_and_finish(record_path, role) for role in ROUND_ORDER}


class RoleTableTests(unittest.TestCase):
    def setUp(self) -> None:
        self.contract = CONTRACT.read_text(encoding="utf-8")

    def test_the_roles_table_matches_the_record_script(self) -> None:
        rows = table_rows(section(self.contract, "Roles"))
        contract_roles = {row[0].strip("`"): (row[1], row[2].strip("`")) for row in rows}
        printed_roles = {
            role: (started["tier"], Path(started["brief"]).relative_to(SKILL_DIR).as_posix())
            for role, started in start_every_role().items()
        }
        self.assertEqual(set(ROUND_ORDER), set(dispatch_rules.ROLES))
        self.assertEqual(contract_roles, printed_roles)

    def test_every_role_brief_exists(self) -> None:
        for role, started in start_every_role().items():
            with self.subTest(role=role):
                self.assertTrue(Path(started["brief"]).is_file(), started["brief"])

    def test_every_role_has_an_acceptance_check(self) -> None:
        rows = table_rows(section(self.contract, "Acceptance checks"))
        self.assertEqual({row[0].strip("`") for row in rows}, set(dispatch_rules.ROLES))
        for row in rows:
            with self.subTest(role=row[0]):
                self.assertTrue(row[1], row)

    def test_independent_readers_never_receive_the_intent_brief(self) -> None:
        rows = table_rows(section(self.contract, "What each role is told"))
        withheld_by_role = {role: row[-1] for row in rows for role in re.findall(r"`([a-z-]+)`", row[0])}
        started_by_role = start_every_role()
        for role in INDEPENDENT_READERS:
            with self.subTest(role=role):
                self.assertIn("intent brief", withheld_by_role.get(role, ""))
                brief_text = Path(started_by_role[role]["brief"]).read_text(encoding="utf-8")
                self.assertNotIn("intent brief", " ".join(brief_text.lower().split()))

    def test_the_open_questions_role_is_told_what_was_decided(self) -> None:
        rows = table_rows(section(self.contract, "What each role is told"))
        received_by_role = {row[0].strip("`"): row[1] for row in rows}
        self.assertIn("intent brief", received_by_role.get("open-questions", ""))

    def test_the_contract_states_the_record_limits(self) -> None:
        self.assertIn(f"at most {dispatch_rules.MAX_ATTEMPTS} attempts", self.contract)
        self.assertIn(f"at most {dispatch_rules.MAX_DISPATCHES} dispatches", self.contract)


class BoundaryTests(unittest.TestCase):
    def test_walkthrough_rounds_point_at_the_contract_and_inline_modes_do_not(self) -> None:
        for name in ("prepare.md", "walkthrough.md"):
            with self.subTest(mode=name):
                self.assertIn("contracts/orchestration.md", (SKILL_DIR / "modes" / name).read_text(encoding="utf-8"))
        for name in ("guide.md", "summary.md", "cleanup.md"):
            with self.subTest(mode=name):
                self.assertNotIn("orchestration.md", (SKILL_DIR / "modes" / name).read_text(encoding="utf-8"))

    def test_the_controller_reads_the_contract_not_the_authoring_contracts(self) -> None:
        rows = table_rows(section((SKILL_DIR / "SKILL.md").read_text(encoding="utf-8"), "Read the files for the mode"))
        controller_rows = [row for row in rows if row[0] in ("Walkthrough", "Prepare, no walkthrough yet")]
        self.assertEqual(len(controller_rows), 2, rows)
        for row in controller_rows:
            with self.subTest(mode=row[0]):
                self.assertIn("contracts/orchestration.md", row[1])
                for authoring_contract in ("contracts/guide.md", "contracts/explainers.md", "contracts/prose.md"):
                    self.assertNotIn(authoring_contract, row[1])

    def test_no_skill_markdown_file_uses_the_word_parent(self) -> None:
        for path in skill_text_files():
            if path.suffix != ".md":
                continue
            with self.subTest(path=str(path.relative_to(SKILL_DIR))):
                self.assertIsNone(PARENT_RE.search(path.read_text(encoding="utf-8")))

    def test_every_pass_gives_its_items_ids(self) -> None:
        for name, ids in PASS_IDS.items():
            text = (SKILL_DIR / "walkthrough" / name).read_text(encoding="utf-8")
            for item_id in ids:
                with self.subTest(pass_file=name, item_id=item_id):
                    self.assertIn(f"`{item_id}`", text)


class ModelNameTests(unittest.TestCase):
    def test_only_the_routing_defaults_name_a_model(self) -> None:
        for path in skill_text_files():
            text = path.read_text(encoding="utf-8")
            if path == CONTRACT:
                text = text.replace(section(text, "Subagent model and effort"), "")
            with self.subTest(path=str(path.relative_to(SKILL_DIR))):
                self.assertEqual(MODEL_NAME_RE.findall(text), [])

    def test_the_routing_defaults_name_the_cost_tuned_models(self) -> None:
        routing = section(CONTRACT.read_text(encoding="utf-8"), "Subagent model and effort")
        self.assertIn('`model="sonnet"`, `effort="medium"`', routing)
        self.assertIn('`model="opus"`, `effort="high"`', routing)
        self.assertIn("Never use max effort", routing)

    def test_a_lower_controller_effort_never_lowers_a_subagent(self) -> None:
        routing = " ".join(section(CONTRACT.read_text(encoding="utf-8"), "Subagent model and effort").split())
        self.assertIn("never lowers a role's effort to match the session's", routing)
        self.assertNotIn("use the session's", routing)

    def test_open_questions_run_two_effort_steps_above_the_controller(self) -> None:
        routing = " ".join(section(CONTRACT.read_text(encoding="utf-8"), "Subagent model and effort").split())
        self.assertIn("two effort steps above the controller's effort", routing)
        self.assertIn("capped one level below max", routing)
        self.assertIn("On Muse Code the cap is max", routing)

    def test_the_pattern_catches_model_names_but_not_product_names(self) -> None:
        self.assertTrue(MODEL_NAME_RE.search("launch it on Sonnet at high"))
        self.assertTrue(MODEL_NAME_RE.search("--model gpt-6.2"))
        self.assertIsNone(MODEL_NAME_RE.search("`claude`, `codex`, `gemini`, `cursor`"))


if __name__ == "__main__":
    unittest.main()
