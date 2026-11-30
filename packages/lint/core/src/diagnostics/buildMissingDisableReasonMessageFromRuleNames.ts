/* oxlint-disable import/extensions -- Node needs source extensions. */
import { buildDiagnosticMessage } from "./buildDiagnosticMessage/buildDiagnosticMessage.ts";

/** Rule page anchor shared by both engines' `require-disable-reason` rules. */
export const REQUIRE_DISABLE_REASON_DOCUMENTATION_URL: string =
  "https://github.com/AvandarLabs/avandar/blob/develop/packages/lint/docs/rules/README.md#require-disable-reason";

/**
 * Builds the avlint-common-025 diagnostic for the disabled rule names.
 * Use it, for example, with the names from
 * `getAvandarRulesMissingDisableReasonFromComment` in either engine's rule.
 */
export function buildMissingDisableReasonMessageFromRuleNames(
  ruleNames: readonly string[],
): string {
  const ruleList = ruleNames
    .map((ruleName) => {
      return `\`${ruleName}\``;
    })
    .join(", ");
  return buildDiagnosticMessage({
    ruleId: "avlint-common-025",
    requirement: "Avandar rule disables need a reason",
    fact: `This disable of ${ruleList} gives none`,
    objective: "Add ` -- <why this exception is valid>` after the rule names",
  });
}
