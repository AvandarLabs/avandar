import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";

const RULE_ID = "avlint-ts-026";
const ASSERTION_TYPES = new Set(["TSAsExpression", "TSTypeAssertion"]);

/**
 * Reports a type assertion whose operand is itself asserted to `unknown`:
 * `value as unknown as T`, `<T><unknown>value`, and either mixed with the
 * other. Parentheses around the inner assertion do not matter. A double
 * assertion through `any` is left to `typescript/no-explicit-any`, which
 * already reports the `any`, so the same cast is never reported twice.
 */
export const noDoubleAssertion = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: RULE_ID,
      documentationPath:
        "https://github.com/AvandarLabs/avandar/blob/develop/packages/lint/docs/rules/no-double-assertion.md",
    }),
    type: "suggestion",
    schema: [],
    messages: {
      doubleAssertion: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement: "Do not assert a type through `unknown`",
        fact: "This assertion casts through `unknown`, which skips the check that the value's type and the target type are related",
        objective:
          "Delete it if the value already fits, otherwise fix the upstream type, and keep it only with a reasoned disable when TypeScript cannot prove the relationship",
        rulePagePath: "packages/lint/docs/rules/no-double-assertion.md",
      }),
    },
  },
  /** Registers visitors for type assertions made through `unknown`. */
  createOnce: (context) => {
    const reportDoubleAssertion = (node) => {
      const operand = node.expression;
      if (
        ASSERTION_TYPES.has(operand?.type) &&
        operand.typeAnnotation.type === "TSUnknownKeyword"
      ) {
        context.report({ node, messageId: "doubleAssertion" });
      }
    };
    return {
      TSAsExpression: reportDoubleAssertion,
      TSTypeAssertion: reportDoubleAssertion,
    };
  },
};
