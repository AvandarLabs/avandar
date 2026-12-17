import { beforeAll, expect, it } from "vitest";
import { INLINE_TYPE_FIXED_FIXTURES } from "./nameLargeInlineObjectType.fixed.fixtures";
import { FIVE_PROPERTY_TYPE } from "./nameLargeInlineObjectType.fixtures";
import { INLINE_TYPE_MANUAL_FIXTURES } from "./nameLargeInlineObjectType.manual.fixtures";
import { INLINE_TYPE_MEMBER_FIXTURES } from "./nameLargeInlineObjectType.members.fixtures";
import { INLINE_TYPE_PLACEMENT_FIXTURES } from "./nameLargeInlineObjectType.placement.fixtures";
import { INLINE_TYPE_SAFETY_FIXTURES } from "./nameLargeInlineObjectType.safety.fixtures";
import { INLINE_TYPE_SCOPE_FIXTURES } from "./nameLargeInlineObjectType.scope.fixtures";
import {
  lintFixturesWithRule,
  makeSourceFromLines,
} from "./OxlintRuleTestHelpers";
import type { InlineObjectFixture } from "./nameLargeInlineObjectType.fixtures";
import type { RuleLintResult } from "./OxlintRuleTestHelpers";

const RULE_NAME = "name-large-inline-object-type";
const FIXTURES: readonly InlineObjectFixture[] = [
  ...INLINE_TYPE_FIXED_FIXTURES,
  ...INLINE_TYPE_PLACEMENT_FIXTURES,
  ...INLINE_TYPE_SCOPE_FIXTURES,
  ...INLINE_TYPE_SAFETY_FIXTURES,
  ...INLINE_TYPE_MEMBER_FIXTURES,
  ...INLINE_TYPE_MANUAL_FIXTURES,
];

let beforeFix: RuleLintResult;
let afterFix: RuleLintResult;
let afterSecondFix: RuleLintResult;
beforeAll(async () => {
  beforeFix = await lintFixturesWithRule({
    ruleName: RULE_NAME,
    fixtures: FIXTURES,
    fixArgs: [],
  });
  afterFix = await lintFixturesWithRule({
    ruleName: RULE_NAME,
    fixtures: FIXTURES,
    fixArgs: ["--fix"],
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
  });
});

function _getFixedSource(fixture: InlineObjectFixture): string {
  return fixture.fixedSource ?? fixture.source;
}

function _getRemainingReports(fixture: InlineObjectFixture): readonly string[] {
  return fixture.remainingReports ?? fixture.reports;
}

it.each(FIXTURES)(
  "reports the expected violations in $path without --fix",
  (fixture) => {
    expect(beforeFix.reportsByPath.get(fixture.path) ?? []).toEqual(
      fixture.reports,
    );
  },
);

it.each(FIXTURES)("applies only the expected edit to $path", (fixture) => {
  expect(afterFix.sourcesAfterFix.get(fixture.path)).toBe(
    _getFixedSource(fixture),
  );
});

it.each(FIXTURES)("keeps the expected guidance in $path", (fixture) => {
  expect(afterFix.reportsByPath.get(fixture.path) ?? []).toEqual(
    _getRemainingReports(fixture),
  );
});

it.each(FIXTURES)("settles $path by a second --fix pass", (fixture) => {
  expect(afterSecondFix.sourcesAfterFix.get(fixture.path)).toBe(
    fixture.secondPassSource ?? _getFixedSource(fixture),
  );
  expect(afterSecondFix.reportsByPath.get(fixture.path) ?? []).toEqual(
    fixture.secondPassReports ?? _getRemainingReports(fixture),
  );
});

it("extracts a script's top-level literal when every file is a module", async () => {
  const path = "src/forcedModule.ts";
  const result = await lintFixturesWithRule({
    ruleName: RULE_NAME,
    fixtures: [
      {
        path,
        source: makeSourceFromLines([
          `function save(options: ${FIVE_PROPERTY_TYPE}): void {}`,
        ]),
        reports: [],
      },
    ],
    fixArgs: ["--fix"],
    ruleOptions: { moduleDetection: "force" },
  });
  expect(result.sourcesAfterFix.get(path)).toBe(
    makeSourceFromLines([
      `type SaveOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "function save(options: SaveOptions): void {}",
    ]),
  );
  expect(result.reportsByPath.get(path) ?? []).toEqual([]);
});
