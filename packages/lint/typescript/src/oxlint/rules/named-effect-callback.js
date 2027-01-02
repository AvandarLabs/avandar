import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";
import { unwrapTransparentExpression } from "./transparentWrappers.js";
import { getValueImportFromIdentifier } from "./valueImports.js";

const RULE_ID = "avlint-ts-034";
const RULE_PAGE_PATH = "packages/lint/docs/rules/named-effect-callback.md";

function _isReactEffect({ sourceCode, node }) {
  if (node.optional) {
    return false;
  }
  const callee = node.callee;
  if (callee.type === "Identifier") {
    const binding = getValueImportFromIdentifier({
      sourceCode,
      identifier: callee,
    });
    return binding?.source === "react" && binding.imported === "useEffect";
  }
  if (
    callee.type === "MemberExpression" &&
    !callee.computed &&
    !callee.optional &&
    callee.object.type === "Identifier" &&
    callee.property.name === "useEffect"
  ) {
    const binding = getValueImportFromIdentifier({
      sourceCode,
      identifier: callee.object,
    });
    return (
      binding?.source === "react" &&
      (binding.imported === "default" || binding.imported === "*")
    );
  }
  return false;
}

/** Reports anonymous multiline callbacks passed to React's useEffect. */
export const namedEffectCallback = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: RULE_ID,
      documentationPath: `https://github.com/AvandarLabs/avandar/blob/develop/${RULE_PAGE_PATH}`,
    }),
    type: "suggestion",
    schema: [],
    messages: {
      effect: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement: "Name multiline React effects",
        fact: "This useEffect callback spans lines and has no name",
        objective: "Give the callback a descriptive function name",
        rulePagePath: RULE_PAGE_PATH,
      }),
    },
  },
  /** Creates the visitor for React effect callback diagnostics. */
  createOnce: (context) => {
    return {
      CallExpression: (node) => {
        const callback = unwrapTransparentExpression(node.arguments[0]);
        if (
          !callback ||
          !(
            callback.type === "ArrowFunctionExpression" ||
            (callback.type === "FunctionExpression" && !callback.id)
          )
        ) {
          return;
        }
        if (
          callback.loc.start.line !== callback.loc.end.line &&
          _isReactEffect({ sourceCode: context.sourceCode, node })
        ) {
          context.report({ node: callback, messageId: "effect" });
        }
      },
    };
  },
};
