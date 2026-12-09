import {
  buildMissingDisableReasonMessageFromRuleNames,
  getRulesMissingDisableReasonFromComment,
  REQUIRE_DISABLE_REASON_DOCUMENTATION_URL,
} from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";

/**
 * Reports `eslint-disable` and `oxlint-disable` directives that turn off an
 * `avandar/*` rule without a meaningful ` -- reason`. The `ruleNames` option
 * lists other rules whose disables need a reason too, such as built-in rules
 * whose exceptions only a reviewer can judge. A disable naming a native
 * Oxlint rule by an alias Oxlint accepts, such as
 * `@typescript-eslint/no-explicit-any`, counts as that rule.
 */
export const requireDisableReason = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: "avlint-common-025",
      documentationPath: REQUIRE_DISABLE_REASON_DOCUMENTATION_URL,
    }),
    type: "problem",
    schema: [
      {
        type: "object",
        properties: {
          ruleNames: {
            type: "array",
            items: { type: "string", minLength: 1 },
            uniqueItems: true,
          },
        },
        additionalProperties: false,
      },
    ],
  },
  /** Checks lint directives for missing reasons. */
  createOnce: (context) => {
    const checkComment = (comment) => {
      const ruleNames = getRulesMissingDisableReasonFromComment({
        comment: comment.value,
        engine: "native",
        ruleNames: context.options[0]?.ruleNames ?? [],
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
