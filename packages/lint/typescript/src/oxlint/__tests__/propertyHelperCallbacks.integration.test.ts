import { beforeAll, expect, it } from "vitest";
import {
  lintFixturesWithRule,
  makeSourceFromLines,
} from "./OxlintRuleTestHelpers";
import { PROPERTY_HELPER_DIRECTIVE_FIXTURES } from "./propertyHelperCallbacks.directives.fixtures";
import { PROPERTY_HELPER_FIXED_FIXTURES } from "./propertyHelperCallbacks.fixed.fixtures";
import { PROPERTY_HELPER_IMPORT_FIXTURES } from "./propertyHelperCallbacks.imports.fixtures";
import { PROPERTY_HELPER_UNREPORTED_FIXTURES } from "./propertyHelperCallbacks.unreported.fixtures";
import type { RuleLintResult } from "./OxlintRuleTestHelpers";
import type { PropertyHelperFixture } from "./propertyHelperCallbacks.fixtures";

const RULE_NAME = "property-helper-callbacks";
const RULE_OPTIONS = { canImportUtils: true };
const FIXTURES: readonly PropertyHelperFixture[] = [
  ...PROPERTY_HELPER_DIRECTIVE_FIXTURES,
  ...PROPERTY_HELPER_FIXED_FIXTURES,
  ...PROPERTY_HELPER_IMPORT_FIXTURES,
  ...PROPERTY_HELPER_UNREPORTED_FIXTURES,
];

let beforeFix: RuleLintResult;
let afterFix: RuleLintResult;
let afterSecondFix: RuleLintResult;
beforeAll(async () => {
  beforeFix = await lintFixturesWithRule({
    ruleName: RULE_NAME,
    fixtures: FIXTURES,
    fixArgs: [],
    ruleOptions: RULE_OPTIONS,
  });
  afterFix = await lintFixturesWithRule({
    ruleName: RULE_NAME,
    fixtures: FIXTURES,
    fixArgs: ["--fix"],
    ruleOptions: RULE_OPTIONS,
  });
  afterSecondFix = await lintFixturesWithRule({
    ruleName: RULE_NAME,
    fixtures: FIXTURES.map((fixture) => {
      return {
        ...fixture,
        source: afterFix.sourcesAfterFix.get(fixture.path) ?? "",
      };
    }),
    fixArgs: ["--fix"],
    ruleOptions: RULE_OPTIONS,
  });
});

it.each(FIXTURES)("reports the expected callbacks in $path", (fixture) => {
  expect(beforeFix.reportsByPath.get(fixture.path) ?? []).toEqual(
    fixture.reports,
  );
});

it.each(FIXTURES)("applies only the expected edit to $path", (fixture) => {
  expect(afterFix.sourcesAfterFix.get(fixture.path)).toBe(fixture.fixedSource);
  expect(afterFix.reportsByPath.get(fixture.path) ?? []).toEqual(
    fixture.reportsAfterFix,
  );
});

it.each(FIXTURES)("leaves $path alone on a second --fix", (fixture) => {
  expect(afterSecondFix.sourcesAfterFix.get(fixture.path)).toBe(
    fixture.fixedSource,
  );
});

it("keeps to literal rows in files that may not load the utils package", async () => {
  const path = "src/rows.ts";
  const source = makeSourceFromLines([
    'import { prop } from "@avandar/utils";',
    "export const ids = rows.map((row) => row.id);",
    "export const one = [{ id: 1 }].map(function (row) { return row.id; });",
  ]);
  const { sourcesAfterFix } = await lintFixturesWithRule({
    ruleName: RULE_NAME,
    fixtures: [{ path, source, reports: [] }],
    fixArgs: ["--fix"],
  });

  const fixed = sourcesAfterFix.get(path);
  expect(fixed).toContain("rows.map((row) => row.id)");
  expect(fixed).toContain('[{ id: 1 }].map(prop("id"))');
});
