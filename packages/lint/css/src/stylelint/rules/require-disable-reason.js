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

/** Reports Stylelint disables of `avandar/*` rules without a reason. */
function rule(primary) {
  return (root, result) => {
    if (
      !stylelint.utils.validateOptions(result, ruleName, {
        actual: primary,
        possible: [true],
      })
    ) {
      return;
    }
    root.walkComments((comment) => {
      const ruleNames = getAvandarRulesMissingDisableReasonFromComment({
        comment: comment.text,
        engine: "css",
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
 * disable. Use it, for example, with `avandar/require-disable-reason: true`.
 */
export const requireDisableReason = stylelint.createPlugin(ruleName, rule);
