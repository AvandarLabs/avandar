import {
  buildDiagnosticMessage,
  getAvandarRulesMissingDisableReasonFromComment,
} from "@avandar/lint/diagnostics";

const DOCUMENTATION_PATH = "packages/lint/docs/rules/README.md";
const PARTS = {
  ruleId: "avlint-common-025",
  requirement: "Avandar rule disables need a reason",
  fact: "This disable of {{rules}} gives none",
  objective: "Add ` -- <why this exception is valid>` after the rule names",
};

function _createVariantRule({ message, documentationUrl }) {
  return {
    meta: {
      docs: documentationUrl ? { url: documentationUrl } : undefined,
      schema: [],
      messages: { missing: message },
    },
    createOnce: (context) => {
      const checkComment = (comment) => {
        const rules = getAvandarRulesMissingDisableReasonFromComment({
          comment: comment.value,
          engine: "native",
        });
        if (rules.length > 0) {
          context.report({
            loc: comment.loc,
            messageId: "missing",
            data: { rules: rules.join(", ") },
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
}

/**
 * Supplies three message strategies for one branching repair, so the
 * agent-output test can measure what Oxlint's `agent` format prints for each.
 */
const plugin = {
  meta: { name: "agent-output-variants" },
  rules: {
    detailed: _createVariantRule({
      message: [
        "avlint-common-025: Avandar rule disables need a reason.",
        "This disable of {{rules}} gives none.",
        "Every disable of an Avandar rule is an explicit exception, and the",
        "reason tells reviewers why the exception is valid. Either fix the",
        "code so the rule passes and delete the directive, or keep the",
        "directive and add ` -- <why this exception is valid>` after the rule",
        "names. A reason must contain a letter or a digit.",
        `See ${DOCUMENTATION_PATH} for every repair option.`,
      ].join(" "),
    }),
    "terse-path": _createVariantRule({
      message: buildDiagnosticMessage({
        ...PARTS,
        rulePagePath: DOCUMENTATION_PATH,
      }),
    }),
    "terse-metadata": _createVariantRule({
      message: buildDiagnosticMessage(PARTS),
      documentationUrl: DOCUMENTATION_PATH,
    }),
  },
};
export default plugin;
