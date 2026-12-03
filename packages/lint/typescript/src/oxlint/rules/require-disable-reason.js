import {
  buildMissingDisableReasonMessageFromRuleNames,
  getAvandarRulesMissingDisableReasonFromComment,
  REQUIRE_DISABLE_REASON_DOCUMENTATION_URL,
} from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";

/**
 * Reports `eslint-disable` and `oxlint-disable` directives that turn off an
 * `avandar/*` rule without a meaningful ` -- reason`.
 */
export const requireDisableReason = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: "avlint-common-025",
      documentationPath: REQUIRE_DISABLE_REASON_DOCUMENTATION_URL,
    }),
    type: "problem",
    schema: [],
  },
  createOnce: (context) => {
    const checkComment = (comment) => {
      const ruleNames = getAvandarRulesMissingDisableReasonFromComment({
        comment: comment.value,
        engine: "native",
      });
      if (ruleNames.length > 0) {
        context.report({
          loc: comment.loc,
          message: buildMissingDisableReasonMessageFromRuleNames(ruleNames),
        });
      }
    };
    return {
      Program: () => {
        context.sourceCode.getAllComments().forEach(checkComment);
      },
    };
  },
};
