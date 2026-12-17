import type { RuleFixture } from "./OxlintRuleTestHelpers";

/** Builds the expected diagnostic for an inline type at the given line. */
export function buildInlineObjectTypeReport(
  options: Readonly<{ line: number; propertyCount: number }>,
): string {
  return [
    `${options.line}: avlint-ts-029: Name object types that have five or more`,
    `properties. This inline object type has ${options.propertyCount} properties.`,
    "Extract it into a named type alias, such as `Props` for a component's",
    "props or `<Function>Options` for an options object.",
    "See packages/lint/docs/rules/name-large-inline-object-type.md.",
  ].join(" ");
}

/** Builds one five-property diagnostic for each listed line. */
export function buildFivePropertyReports(lines: readonly number[]): string[] {
  return lines.map((line) => {
    return buildInlineObjectTypeReport({ line, propertyCount: 5 });
  });
}

/** A one-line object type literal that is just large enough to report. */
export const FIVE_PROPERTY_TYPE: string =
  "{ id: string; name: string; age: number; tags: string[]; isAdmin: boolean }";

/**
 * A rule fixture with the source and reports expected after one `--fix`
 * pass, and after a second pass when one pass cannot apply every fix.
 * Omitted fields default to the previous stage. Oxlint prints the reports a
 * pass leaves unfixed at their lines from before that pass's edits.
 */
export type InlineObjectFixture = RuleFixture &
  Readonly<{
    fixedSource?: string;
    remainingReports?: readonly string[];
    secondPassSource?: string;
    secondPassReports?: readonly string[];
  }>;
