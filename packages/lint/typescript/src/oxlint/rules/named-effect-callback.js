import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";
import { getValueImport } from "./valueImports.js";

const ruleId = "avlint-ts-034";
const rulePagePath = "packages/lint/docs/rules/named-effect-callback.md";

function _isReactEffect({ sourceCode, node }) {
  if (node.optional) {
    return false;
  }
  const callee = node.callee;
  let binding;
  if (callee.type === "Identifier") {
    binding = getValueImport({
      sourceCode,
      identifier: callee,
    });
    if (binding?.imported !== "useEffect") {
      return false;
    }
  } else if (
    callee.type === "MemberExpression" &&
    !callee.computed && !callee.optional &&
    callee.object.type === "Identifier" &&
    callee.property.name === "useEffect"
  ) {
    binding = getValueImport({
      sourceCode,
      identifier: callee.object,
    });
    if (binding?.imported !== "default" && binding?.imported !== "*") {
      return false;
    }
  } else {
    return false;
  }
  return binding.source === "react";
}

/** Reports anonymous multiline callbacks passed to React's useEffect. */
export const namedEffectCallback = {
  meta: {
    ...getRuleMetadataFromIdentity({ ruleId, documentationPath: `https://github.com/AvandarLabs/avandar/blob/develop/${rulePagePath}` }),
    type: "suggestion",
    schema: [],
    messages: { effect: buildDiagnosticMessage({ ruleId, requirement: "Name multiline React effects", fact: "This useEffect callback spans lines and has no name", objective: "Give the callback a descriptive function name", rulePagePath }) },
  },
  /** Creates the visitor for React effect callback diagnostics. */
  createOnce: (context) => {
    return {
      CallExpression(node) {
        let callback = node.arguments[0];
        while (callback && [
          "TSAsExpression", "TSTypeAssertion", "TSNonNullExpression",
          "TSSatisfiesExpression", "ParenthesizedExpression",
        ].includes(callback.type)) {
          callback = callback.expression;
        }
        if (!callback || !(
          callback.type === "ArrowFunctionExpression" ||
          (callback.type === "FunctionExpression" && !callback.id)
        )) {
          return;
        }
        if (callback.loc.start.line !== callback.loc.end.line &&
          _isReactEffect({ sourceCode: context.sourceCode, node })) {
          context.report({ node: callback, messageId: "effect" });
        }
      },
    };
  },
};
