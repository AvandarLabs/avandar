import { beforeAll, expect, it } from "vitest";
import {
  buildInlineObjectTypeReport,
  INLINE_OBJECT_TYPE_FIXTURES,
} from "./nameLargeInlineObjectType.fixtures";
import { lintFixturesWithRule } from "./OxlintRuleTestHelpers";
import type { RuleLintResult } from "./OxlintRuleTestHelpers";

const RULE_NAME = "name-large-inline-object-type";

let beforeFix: RuleLintResult;
let afterFix: RuleLintResult;
beforeAll(async () => {
  beforeFix = await lintFixturesWithRule({
    ruleName: RULE_NAME,
    fixtures: INLINE_OBJECT_TYPE_FIXTURES,
    fixArgs: [],
  });
  afterFix = await lintFixturesWithRule({
    ruleName: RULE_NAME,
    fixtures: INLINE_OBJECT_TYPE_FIXTURES,
    fixArgs: ["--fix"],
  });
});

it.each(INLINE_OBJECT_TYPE_FIXTURES)(
  "applies only the expected edit to $path",
  (fixture) => {
    expect(afterFix.sourcesAfterFix.get(fixture.path)).toBe(
      fixture.fixedSource ?? fixture.source,
    );
  },
);

it.each(INLINE_OBJECT_TYPE_FIXTURES)(
  "reports the expected violations in $path without --fix",
  (fixture) => {
    expect(beforeFix.reportsByPath.get(fixture.path) ?? []).toEqual(
      fixture.reports,
    );
  },
);

it.each(INLINE_OBJECT_TYPE_FIXTURES)(
  "keeps the expected guidance in $path",
  (fixture) => {
    expect(afterFix.reportsByPath.get(fixture.path) ?? []).toEqual(
      fixture.remainingReports ?? fixture.reports,
    );
  },
);

it("is idempotent across another run on mixed input", async () => {
  const path = "src/mixed.ts";
  const source = afterFix.sourcesAfterFix.get(path) ?? "";
  const rerun = await lintFixturesWithRule({
    ruleName: RULE_NAME,
    fixtures: [{ path, source, reports: [] }],
    fixArgs: ["--fix"],
  });
  expect(rerun.sourcesAfterFix.get(path)).toBe(source);
  expect(rerun.reportsByPath.get(path)).toEqual([
    buildInlineObjectTypeReport({ line: 12, propertyCount: 5 }),
  ]);
});
