import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";
import { isInAmbientContext } from "./ambientContext.js";

const RULE_ID = "avlint-ts-027";

/**
 * Tells whether an enum member's value is written as a string: a string
 * literal or a template literal with no `${}` expressions.
 */
function _hasStringValue(member) {
  const value = member.initializer;
  return (
    (value?.type === "Literal" && typeof value.value === "string") ||
    (value?.type === "TemplateLiteral" && value.expressions.length === 0)
  );
}

/**
 * Reports an enum, `const enum` included, that has at least one member and
 * gives every member a string value. Numeric, mixed and empty enums are not
 * reported, and neither are ambient enums: a `declare enum`, or one in a
 * declaration file or a `declare module`, `declare global` or
 * `declare namespace` block, which describes code this file does not own.
 */
export const preferStringUnion = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: RULE_ID,
      documentationPath:
        "https://github.com/AvandarLabs/avandar/blob/develop/packages/lint/docs/rules/prefer-string-union.md",
    }),
    type: "suggestion",
    schema: [],
    messages: {
      stringEnum: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement: "Use a string literal union instead of a string enum",
        fact: "Every member of enum `{{name}}` is a string",
        objective:
          "Replace it with an `as const` object and a union type derived from it, keeping the name for both",
        rulePagePath: "packages/lint/docs/rules/prefer-string-union.md",
      }),
    },
  },
  /** Registers a visitor for enums whose members are all strings. */
  createOnce: (context) => {
    return {
      TSEnumDeclaration: (node) => {
        const members = node.body?.members ?? node.members ?? [];
        if (
          !node.declare &&
          members.length > 0 &&
          members.every(_hasStringValue) &&
          !isInAmbientContext(context, node)
        ) {
          context.report({
            node: node.id,
            messageId: "stringEnum",
            data: { name: node.id.name },
          });
        }
      },
    };
  },
};
