import { makeSourceFromLines } from "./OxlintRuleTestHelpers";
import type { RuleFixture } from "./OxlintRuleTestHelpers";

/** One callback the rule should report, by line and the call it should name. */
export type ExpectedReport = {
  line: number;
  method: string;
  helperCall: string;
};

/** A rule fixture with its source after `--fix` and the reports left then. */
export type PropertyHelperFixture = RuleFixture & {
  fixedSource: string;
  reportsAfterFix: string[];
};

/**
 * Builds the report text for a callback the rule should name a helper for.
 * Use it to state a fixture's expected reports.
 */
export function makeCallbackReportFromExpected({
  line,
  method,
  helperCall,
}: Readonly<ExpectedReport>): string {
  return `${line}: ${[
    "avlint-ts-012: Use a named helper for a callback that only reads or",
    `compares a value. This callback does the same as \`${helperCall}\`.`,
    `Write \`.${method}(${helperCall})\` with the helper from`,
    "`@avandar/utils`.",
    "See packages/lint/docs/rules/property-helper-callbacks.md.",
  ].join(" ")}`;
}

/** Inputs for building a property-helper rule fixture. */
export type PropertyHelperFixtureInput = {
  path: string;
  lines: string[];
  reports?: ExpectedReport[];
  fixedLines?: string[];
  reportsAfterFix?: ExpectedReport[];
};

/**
 * Creates a fixture from source lines. Without `fixedLines` the source must
 * stay as it is under `--fix`, and every report must remain.
 */
export function makePropertyHelperFixtureFromInput({
  path,
  lines,
  reports = [],
  fixedLines,
  reportsAfterFix = [],
}: Readonly<PropertyHelperFixtureInput>): PropertyHelperFixture {
  const messages = reports.map(makeCallbackReportFromExpected);
  return {
    path,
    source: makeSourceFromLines(lines),
    reports: messages,
    fixedSource: makeSourceFromLines(fixedLines ?? lines),
    reportsAfterFix: fixedLines
      ? reportsAfterFix.map(makeCallbackReportFromExpected)
      : messages,
  };
}
