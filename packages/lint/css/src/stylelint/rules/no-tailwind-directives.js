import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import stylelint from "stylelint";

const RULE_NAME = "avandar/no-tailwind-directives";
const RULE_PAGE_PATH = "packages/lint/docs/rules/no-tailwind-directives.md";
const messages = stylelint.utils.ruleMessages(RULE_NAME, {
  directive: (name) => {
    return buildDiagnosticMessage({
      ruleId: "avlint-ts-039",
      requirement: "Avoid Tailwind directives",
      fact: `This stylesheet uses @${name}`,
      objective:
        "Move the behavior to ordinary CSS or document a required entry dependency",
      rulePagePath: RULE_PAGE_PATH,
    });
  },
});

function _createRule(primary) {
  return (root, result) => {
    if (
      !stylelint.utils.validateOptions(result, RULE_NAME, {
        actual: primary,
        possible: [true],
      })
    ) {
      return;
    }
    root.walkAtRules((node) => {
      if (!["tailwind", "apply", "config", "screen"].includes(node.name)) {
        return;
      }
      stylelint.utils.report({
        message: messages.directive(node.name),
        node,
        index: 0,
        endIndex: 1 + node.name.length,
        result,
        ruleName: RULE_NAME,
      });
    });
  };
}
_createRule.ruleName = RULE_NAME;
_createRule.messages = messages;
_createRule.meta = {
  url: `https://github.com/AvandarLabs/avandar/blob/develop/${RULE_PAGE_PATH}`,
};

/** Reports Tailwind directives for manual migration. */
export const noTailwindDirectives = stylelint.createPlugin(
  RULE_NAME,
  _createRule,
);
