import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";
import {
  getDataPropertiesFromNode,
  isPrimitiveConstant,
} from "./collectionSafety.js";
import { getUtilityImportFromSource } from "./utilityImports.js";

function _isLiteralArrayCallbackCall(call) {
  const method = call.callee;
  const callback = call.arguments[0];
  return (
    !call.optional &&
    call.arguments.length === 1 &&
    method.type === "MemberExpression" &&
    !method.computed &&
    !method.optional &&
    ["map", "filter"].includes(method.property.name) &&
    method.object.type === "ArrayExpression" &&
    Boolean(method.object.elements.length) &&
    callback?.type === "FunctionExpression" &&
    !callback.id &&
    !callback.async &&
    !callback.generator &&
    callback.params.length === 1 &&
    !callback.returnType &&
    !callback.typeParameters &&
    callback.params[0].type === "Identifier" &&
    !callback.params[0].typeAnnotation &&
    callback.body.body.length === 1 &&
    callback.body.body[0].type === "ReturnStatement"
  );
}

function _getCallbackShape(call) {
  if (!_isLiteralArrayCallbackCall(call)) {
    return undefined;
  }
  const callback = call.arguments[0];
  const returned = callback.body.body[0].argument;
  const isEquality = call.callee.property.name === "filter";
  if (
    !returned ||
    (isEquality &&
      (returned.type !== "BinaryExpression" ||
        returned.operator !== "===" ||
        !isPrimitiveConstant(returned.right) ||
        returned.right.value === null))
  ) {
    return undefined;
  }
  const member = isEquality ? returned.left : returned;
  if (
    member.type !== "MemberExpression" ||
    member.computed ||
    member.optional ||
    member.object.type !== "Identifier" ||
    member.object.name !== callback.params[0].name ||
    member.property.type !== "Identifier" ||
    member.property.name === "__proto__"
  ) {
    return undefined;
  }
  return {
    callback,
    key: member.property.name,
    value: isEquality ? returned.right : undefined,
    helper: isEquality ? "propEq" : "prop",
  };
}

function _hasLiteralRows({ call, key }) {
  return call.callee.object.elements.every((element) => {
    const properties = getDataPropertiesFromNode(element);
    return (
      properties &&
      properties.every((property) => {
        return property.key.name !== "__proto__";
      }) &&
      properties.some((property) => {
        return property.key.name === key;
      })
    );
  });
}

/**
 * Reports exact literal-row callbacks that can use public property helpers.
 * For example, use it to simplify a literal-row map that reads a property.
 */
export const propertyHelperCallbacks = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: "avlint-ts-012",
      documentationPath:
        "https://github.com/AvandarLabs/avandar/blob/develop/packages/lint/docs/rules/property-helper-callbacks.md",
    }),
    type: "suggestion",
    fixable: "code",
    schema: [],
    messages: {
      helper: "avlint-ts-012: Use the exact property helper callback.",
    },
  },
  /** Checks callbacks that read or compare an object property. */
  createOnce: (context) => {
    return {
      CallExpression: (node) => {
        const shape = _getCallbackShape(node);
        const sourceCode = context.sourceCode;
        if (
          !shape ||
          !_hasLiteralRows({ call: node, key: shape.key }) ||
          sourceCode.getCommentsInside(node).length
        ) {
          return;
        }
        const plan = getUtilityImportFromSource(
          sourceCode,
          node,
          shape.helper,
          context.filename,
        );
        if (!plan) {
          return;
        }
        if (plan.hasEdits) {
          context.report({
            node: plan.declaration,
            messageId: "helper",
            fix: (fixer) => {
              return plan.fix(fixer);
            },
          });
        }
        const value = shape.value ? `, ${sourceCode.getText(shape.value)}` : "";
        context.report({
          node: shape.callback,
          messageId: "helper",
          fix: (fixer) => {
            return fixer.replaceText(
              shape.callback,
              `${plan.localName}(${JSON.stringify(shape.key)}${value})`,
            );
          },
        });
      },
    };
  },
};
