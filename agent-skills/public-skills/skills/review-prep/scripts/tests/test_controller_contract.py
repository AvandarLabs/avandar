"""The controller contract's prose agrees with dispatch-record.py and keeps its boundaries."""

from __future__ import annotations

import importlib.util
import re
import sys
import unittest
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parents[1]
SKILL_DIR = SCRIPTS_DIR.parent
CONTRACT = SKILL_DIR / "contracts" / "orchestration.md"
INDEPENDENT_READERS = ("background", "clarity", "content-review", "style")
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
    spec = importlib.util.spec_from_file_location(module_name, SCRIPTS_DIR / file_name)
    module = importlib.util.module_from_spec(spec)
    sys.modules[module_name] = module
    spec.loader.exec_module(module)
    return module


dispatch_record = _load("dispatch_record_contract", "dispatch-record.py")


def section(text: str, heading: str) -> str:
    """Return the body under a `##` or `###` heading, up to the next heading of that level or higher."""
    match = re.search(rf"^(#{{2,3}}) {re.escape(heading)}\s*$", text, re.MULTILINE)
    if not match:
        raise AssertionError(f"missing heading {heading!r}")
    level = len(match.group(1))
    rest = text[match.end():]
    end = re.search(rf"^#{{1,{level}}} ", rest, re.MULTILINE)
    return rest[: end.start()] if end else rest


def table_rows(text: str) -> list[list[str]]:
    """Return the cells of the body rows of the first markdown table in the text."""
    rows: list[list[str]] = []
    for line in text.splitlines():
        if not line.startswith("|"):
            if rows:
                break
            continue
        if not re.match(r"^\|\s*-", line):
            rows.append([cell.strip() for cell in line.strip().strip("|").split("|")])
    return rows[1:]


def skill_text_files() -> list[Path]:
    return [
        path
        for path in sorted(SKILL_DIR.rglob("*"))
        if path.suffix in (".md", ".py") and path.is_file() and "__pycache__" not in path.parts and path != Path(__file__).resolve()
    ]


class RoleTableTests(unittest.TestCase):
    def setUp(self) -> None:
        self.contract = CONTRACT.read_text(encoding="utf-8")

    def test_the_roles_table_matches_the_record_script(self) -> None:
        rows = table_rows(section(self.contract, "Roles"))
        found = {row[0].strip("`"): (row[1], row[2].strip("`")) for row in rows}
        self.assertEqual(found, dispatch_record.ROLES)

    def test_every_role_brief_exists(self) -> None:
        for role, (_, brief) in dispatch_record.ROLES.items():
            with self.subTest(role=role):
                self.assertTrue((SKILL_DIR / brief).is_file(), brief)

    def test_every_role_has_an_acceptance_check(self) -> None:
        rows = table_rows(section(self.contract, "Acceptance checks"))
        self.assertEqual({row[0].strip("`") for row in rows}, set(dispatch_record.ROLES))

    def test_independent_readers_never_receive_the_intent_brief(self) -> None:
        rows = table_rows(section(self.contract, "What each role is told"))
        never = {role: row[-1] for row in rows for role in re.findall(r"`([a-z-]+)`", row[0])}
        for role in INDEPENDENT_READERS:
            with self.subTest(role=role):
                self.assertIn("intent brief", never.get(role, ""))
        for name in PASS_IDS:
            with self.subTest(pass_file=name):
                self.assertNotIn("intent brief", (SKILL_DIR / "walkthrough" / name).read_text(encoding="utf-8"))

    def test_the_contract_states_the_record_limits(self) -> None:
        self.assertIn(f"at most {dispatch_record.MAX_ATTEMPTS} attempts", self.contract)
        self.assertIn(f"at most {dispatch_record.MAX_DISPATCHES} dispatches", self.contract)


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
                for authoring in ("contracts/guide.md", "contracts/explainers.md", "contracts/prose.md"):
                    self.assertNotIn(authoring, row[1])

    def test_no_file_addresses_a_parent(self) -> None:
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
    def test_no_skill_file_names_a_model(self) -> None:
        for path in skill_text_files():
            with self.subTest(path=str(path.relative_to(SKILL_DIR))):
                self.assertEqual(MODEL_NAME_RE.findall(path.read_text(encoding="utf-8")), [])

    def test_the_pattern_catches_model_names_but_not_product_names(self) -> None:
        self.assertTrue(MODEL_NAME_RE.search("launch it on Sonnet at high"))
        self.assertTrue(MODEL_NAME_RE.search("--model gpt-6.2"))
        self.assertIsNone(MODEL_NAME_RE.search("`claude`, `codex`, `gemini`, `cursor`"))


if __name__ == "__main__":
    unittest.main()
