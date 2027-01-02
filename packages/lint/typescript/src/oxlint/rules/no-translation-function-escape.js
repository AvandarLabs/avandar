import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";
import { isTranslationReference } from "./linguiBindings.js";
import { getOuterTransparentExpression } from "./transparentWrappers.js";
import { getValueImportFromIdentifier } from "./valueImports.js";

const RULE_ID = "avlint-ts-035";
const RULE_PAGE_PATH =
  "packages/lint/docs/rules/no-translation-function-escape.md";
const DEPENDENCY_HOOKS = new Set([
  "useEffect",
  "useLayoutEffect",
  "useMemo",
  "useCallback",
  "useImperativeHandle",
]);
const VALUE_ASSIGNMENTS = new Set(["=", "&&=", "||=", "??="]);

function _getReactHook({ sourceCode, call }) {
  const callee = call.callee;
  if (call.optional) {
    return undefined;
  }
  if (callee.type === "Identifier") {
    const binding = getValueImportFromIdentifier({
      sourceCode,
      identifier: callee,
    });
    return binding?.source === "react" && DEPENDENCY_HOOKS.has(binding.imported)
      ? binding.imported
      : undefined;
  }
  if (
    callee.type === "MemberExpression" &&
    !callee.computed &&
    !callee.optional &&
    callee.object.type === "Identifier" &&
    callee.property.type === "Identifier"
  ) {
    const binding = getValueImportFromIdentifier({
      sourceCode,
      identifier: callee.object,
    });
    return binding?.source === "react" &&
      ["default", "*"].includes(binding.imported) &&
      DEPENDENCY_HOOKS.has(callee.property.name)
      ? callee.property.name
      : undefined;
  }
  return undefined;
}

function _isReactDependencyArray({ sourceCode, array }) {
  const wrapped = getOuterTransparentExpression(array);
  const call = wrapped.parent;
  if (call?.type !== "CallExpression") {
    return false;
  }
  const hook = _getReactHook({ sourceCode, call });
  return (
    hook !== undefined &&
    call.arguments[hook === "useImperativeHandle" ? 2 : 1] === wrapped
  );
}

function _isEscapeSite({ context, node }) {
  const wrapped = getOuterTransparentExpression(node);
  const parent = wrapped.parent;
  switch (parent?.type) {
    case "CallExpression":
    case "NewExpression":
      return parent.arguments.includes(wrapped);
    case "ReturnStatement":
      return parent.argument === wrapped;
    case "ArrowFunctionExpression":
      return parent.body === wrapped;
    case "VariableDeclarator":
      return parent.init === wrapped;
    case "AssignmentPattern":
      return parent.right === wrapped;
    case "AssignmentExpression":
      return parent.right === wrapped && VALUE_ASSIGNMENTS.has(parent.operator);
    case "Property":
      return (
        parent.parent.type === "ObjectExpression" && parent.value === wrapped
      );
    case "JSXExpressionContainer":
      return (
        /\.[jt]sx$/.test(context.filename) &&
        parent.expression === wrapped &&
        ["JSXAttribute", "JSXElement", "JSXFragment"].includes(
          parent.parent.type,
        )
      );
    case "ArrayExpression":
      return (
        parent.elements.includes(wrapped) &&
        !_isReactDependencyArray({
          sourceCode: context.sourceCode,
          array: parent,
        })
      );
    default:
      return false;
  }
}

/** Reports uses that pass the Lingui macro translator out of its scope. */
export const noTranslationFunctionEscape = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: RULE_ID,
      documentationPath: `https://github.com/AvandarLabs/avandar/blob/develop/${RULE_PAGE_PATH}`,
    }),
    type: "suggestion",
    schema: [],
    messages: {
      escape: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement: "Keep the translator in its macro scope",
        fact: "This use passes the translation function as a value",
        objective:
          "Pass translated text or pass i18n and resolve a msg descriptor",
        rulePagePath: RULE_PAGE_PATH,
      }),
    },
  },
  /** Creates the visitors for escaping translator diagnostics. */
  createOnce: (context) => {
    const reportEscape = (node) => {
      const { sourceCode } = context;
      if (
        _isEscapeSite({ context, node }) &&
        isTranslationReference({ sourceCode, node })
      ) {
        context.report({ node, messageId: "escape" });
      }
    };
    return { Identifier: reportEscape, MemberExpression: reportEscape };
  },
};
