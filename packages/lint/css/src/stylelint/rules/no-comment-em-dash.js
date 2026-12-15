import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { TokenType, tokenize } from "@csstools/css-tokenizer";
import stylelint from "stylelint";

const RULE_NAME = "avandar/no-comment-em-dash";
const RULE_PAGE_PATH = "packages/lint/docs/rules/comment-punctuation.md";
const messages = stylelint.utils.ruleMessages(RULE_NAME, {
  punctuation: buildDiagnosticMessage({
    ruleId: "avlint-common-003",
    requirement: "Use comment punctuation other than em dashes",
    fact: "This comment contains U+2014",
    objective: "Replace it with punctuation that preserves the meaning",
    rulePagePath: RULE_PAGE_PATH,
  }),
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
    const input = root.source?.input;
    if (!input?.css.includes("\u2014")) {
      return;
    }
    tokenize({ css: input.css }).forEach(([type, text, start, end]) => {
      if (type !== TokenType.Comment || !text.includes("\u2014")) {
        return;
      }
      const first = input.fromOffset(start);
      const last = input.fromOffset(end + 1);
      stylelint.utils.report({
        message: messages.punctuation,
        node: root,
        start: { line: first.line, column: first.col },
        end: { line: last.line, column: last.col },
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

/** Reports em dashes in CSS comment tokens for manual repair. */
export const noCommentEmDash = stylelint.createPlugin(RULE_NAME, _createRule);
