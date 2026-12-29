"""Conformance tests validating all fixtures against schema_validation and schemas."""

from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parents[1]
PROTOCOL_DIR = Path(__file__).resolve().parents[2]
FIXTURES_DIR = PROTOCOL_DIR / "fixtures"
SCHEMAS_DIR = PROTOCOL_DIR / "schemas"
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from review_store_lib import schema_validation  # noqa: E402


class TestSchemaValidationFixtures(unittest.TestCase):
    """Run every valid and invalid conformance fixture for threads, viewed, guide."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.expectations = json.loads(
            (FIXTURES_DIR / "invalid_expectations.json").read_text(encoding="utf-8")
        )

    def test_all_valid_fixtures_pass(self) -> None:
        for kind in ("threads", "viewed", "guide"):
            for path in sorted((FIXTURES_DIR / kind / "valid").glob("*.json")):
                with self.subTest(kind=kind, fixture=path.name):
                    errors = schema_validation.validate_file(kind, path)
                    self.assertEqual(errors, [], f"unexpected errors: {errors}")

    def test_all_invalid_fixtures_fail_with_expected_diagnostic(self) -> None:
        for kind, expected_map in self.expectations.items():
            for filename, expected_substring in expected_map.items():
                path = FIXTURES_DIR / kind / "invalid" / filename
                with self.subTest(kind=kind, fixture=filename):
                    errors = schema_validation.validate_file(kind, path)
                    self.assertTrue(errors, f"expected errors for {path}")
                    joined = "\n".join(errors).lower()
                    self.assertIn(expected_substring.lower(), joined)

    def test_future_version_raises_version_error_on_check_envelope(self) -> None:
        with self.assertRaises(schema_validation.UnsupportedVersionError) as error_context:
            schema_validation.check_envelope_version({"version": 2})
        self.assertIn("version 2", str(error_context.exception))

    def test_schema_files_have_draft_2020_12_and_closed_objects(self) -> None:
        for kind in ("threads", "viewed", "guide"):
            schema = json.loads((SCHEMAS_DIR / f"{kind}.schema.json").read_text(encoding="utf-8"))
            self.assertEqual(schema["$schema"], "https://json-schema.org/draft/2020-12/schema")
            self.assertEqual(schema["properties"]["version"]["const"], 1)
            self.assertIs(schema["additionalProperties"], False)


if __name__ == "__main__":
    unittest.main()
