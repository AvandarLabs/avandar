import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getCommentDiagnosticMetadata } from "./commentDiagnosticMetadata.js";

const RULE_ID = "avlint-common-003";
const RULE_PAGE_PATH = "packages/lint/docs/rules/comment-punctuation.md";

/** Reports em dashes in JS and TS comment tokens for manual repair. */
export const noCommentEmDash = {
  meta: {
    ...getCommentDiagnosticMetadata({
      ruleId: RULE_ID,
      rulePagePath: RULE_PAGE_PATH,
    }),
    messages: {
      punctuation: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement: "Use comment punctuation other than em dashes",
        fact: "This comment contains U+2014",
        objective: "Replace it with punctuation that preserves the meaning",
        rulePagePath: RULE_PAGE_PATH,
      }),
    },
  },
  /** Scans parsed comments for em dashes. */
  createOnce(context) {
    return {
      Program() {
        context.sourceCode.getAllComments().forEach((comment) => {
          if (comment.value.includes("\u2014")) {
            context.report({ loc: comment.loc, messageId: "punctuation" });
          }
        });
      },
    };
  },
};
