import {
  buildMissingDisableReasonMessageFromRuleNames,
  getAvandarRulesMissingDisableReasonFromComment,
  REQUIRE_DISABLE_REASON_DOCUMENTATION_URL,
} from "@avandar/lint/diagnostics";
import stylelint from "stylelint";

const ruleName = "avandar/require-disable-reason";
const messages = stylelint.utils.ruleMessages(ruleName, {
  missing: buildMissingDisableReasonMessageFromRuleNames,
});

/** Tells whether a `ruleNames` entry is a non-empty rule name. */
function _isRuleName(value) {
  return typeof value === "string" && value.length > 0;
}

/**
 * Reports Stylelint disables of `avandar/*` rules, and of the rules the
 * `ruleNames` secondary option lists, without a reason.
 */
function rule(primary, secondaryOptions) {
  return (root, result) => {
    if (
      !stylelint.utils.validateOptions(
        result,
        ruleName,
        { actual: primary, possible: [true] },
        {
          actual: secondaryOptions,
          possible: { ruleNames: [_isRuleName] },
          optional: true,
        },
      )
    ) {
      return;
    }
    root.walkComments((comment) => {
      const ruleNames = getAvandarRulesMissingDisableReasonFromComment({
        comment: comment.text,
        engine: "css",
        ruleNames: secondaryOptions?.ruleNames ?? [],
      });
      if (ruleNames.length > 0) {
        stylelint.utils.report({
          message: messages.missing(ruleNames),
          node: comment,
          result,
          ruleName,
        });
      }
    });
  };
}
rule.ruleName = ruleName;
rule.messages = messages;
rule.meta = { url: REQUIRE_DISABLE_REASON_DOCUMENTATION_URL };

/**
 * Provides a Stylelint rule that requires a reason on every `avandar/*`
 * disable. Use it, for example, with `avandar/require-disable-reason: true`,
 * or with `[true, { ruleNames: ["color-named"] }]` to require a reason on
 * disables of the listed rules too.
 */
export const requireDisableReason = stylelint.createPlugin(ruleName, rule);
