"""Tests for render-guide.py."""

from __future__ import annotations

import copy
import importlib.util
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parents[1]


def _load(module_name: str, file_name: str):
    spec = importlib.util.spec_from_file_location(module_name, SCRIPTS_DIR / file_name)
    module = importlib.util.module_from_spec(spec)
    sys.modules[module_name] = module
    spec.loader.exec_module(module)
    return module


render_guide = _load("render_guide", "render-guide.py")

GUIDE = {
    "version": 1,
    "comparison": "develop",
    "generatedAt": "2026-12-06T12:00:00Z",
    "groups": [
        {
            "n": 2,
            "kind": "feature",
            "ticket": "AVA-412",
            "name": "review store core",
            "orient": "Adds the canonical schemas.",
            "files": [
                {"path": "src/a.ts", "tag": "schema validator"},
                {"path": "src/b.ts", "tag": "path helpers"},
            ],
        },
        {
            "n": 1,
            "kind": "generated",
            "ticket": None,
            "name": "Generated: review not required",
            "orient": "",
            "files": [{"path": "pnpm-lock.yaml", "tag": "lockfile"}],
        },
    ],
}

EXPECTED = """\
# Diff guide: feat/share vs develop

_3 files · 2 groups · generated 2026-12-06T12:00:00Z_

## Group 2. review store core

_feature_ · AVA-412

Adds the canonical schemas.

| File | Note |
| --- | --- |
| `src/a.ts` | schema validator |
| `src/b.ts` | path helpers |

## Group 1. Generated: review not required

_generated_

| File | Note |
| --- | --- |
| `pnpm-lock.yaml` | lockfile |
"""


class RenderGuideMarkdownTests(unittest.TestCase):
    """render_guide_markdown is a pure, deterministic function of guide.json and the branch."""

    def test_golden_output_for_a_multi_group_guide(self) -> None:
        self.assertEqual(render_guide.render_guide_markdown(GUIDE, "feat/share"), EXPECTED)

    def test_group_order_follows_the_array_not_n(self) -> None:
        output = render_guide.render_guide_markdown(GUIDE, "feat/share")
        self.assertLess(output.index("## Group 2."), output.index("## Group 1."))

    def test_a_ticket_follows_the_kind_and_a_null_ticket_is_omitted(self) -> None:
        output = render_guide.render_guide_markdown(GUIDE, "feat/share")
        self.assertIn("\n_feature_ · AVA-412\n", output)
        self.assertIn("\n_generated_\n", output)
        self.assertNotIn("_generated_ ·", output)

    def test_an_empty_orient_omits_the_paragraph(self) -> None:
        output = render_guide.render_guide_markdown(GUIDE, "feat/share")
        self.assertIn("_generated_\n\n| File | Note |", output)

    def test_pipes_are_escaped_in_file_names_and_tags(self) -> None:
        guide = copy.deepcopy(GUIDE)
        guide["groups"][0]["files"] = [{"path": "src/a|b.ts", "tag": "reads | writes"}]
        output = render_guide.render_guide_markdown(guide, "feat/share")
        self.assertIn("| `src/a\\|b.ts` | reads \\| writes |", output)

    def test_output_ends_with_exactly_one_newline(self) -> None:
        empty = {**GUIDE, "groups": []}
        for guide in (GUIDE, empty):
            output = render_guide.render_guide_markdown(guide, "main")
            self.assertTrue(output.endswith("\n"))
            self.assertFalse(output.endswith("\n\n"))


class RenderGuideCliTests(unittest.TestCase):
    """The CLI prints the markdown, help, and usage errors on the right streams."""

    def _main(self, *args: str) -> tuple[int, str, str]:
        stdout, stderr = io.StringIO(), io.StringIO()
        code = render_guide.main(["render-guide.py", *args], stdout=stdout, stderr=stderr)
        return code, stdout.getvalue(), stderr.getvalue()

    def test_prints_the_rendered_guide(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            guide_path = Path(temp_dir) / "guide.json"
            guide_path.write_text(json.dumps(GUIDE), encoding="utf-8")
            self.assertEqual(self._main(str(guide_path), "--branch", "feat/share"), (0, EXPECTED, ""))

    def test_help_prints_to_stdout_and_exits_zero(self) -> None:
        code, stdout, stderr = self._main("--help")
        self.assertEqual(code, 0)
        self.assertIn("usage:", stdout.lower())
        self.assertIn("--branch", stdout)
        self.assertEqual(stderr, "")

    def test_a_missing_branch_is_a_usage_error(self) -> None:
        code, stdout, stderr = self._main("guide.json")
        self.assertEqual((code, stdout), (2, ""))
        self.assertIn("❌ render-guide.py:", stderr)
        self.assertIn("⚠️", stderr)

    def test_an_unreadable_guide_is_a_runtime_error(self) -> None:
        code, _, stderr = self._main("/nonexistent/guide.json", "--branch", "main")
        self.assertEqual(code, 1)
        self.assertIn("❌ render-guide.py:", stderr)


if __name__ == "__main__":
    unittest.main()
