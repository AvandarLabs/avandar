import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";
import {
  getDataPropertiesFromNode,
  isPrimitiveConstant,
} from "./collectionSafety.js";
import {
  collectDetachedFunctionNodes,
  isInDetachedCode,
} from "./propertyHelperContexts.js";
import {
  getHelperCallTextFromSite,
  makePropertyHelperFixesFromSites,
} from "./propertyHelperFixes.js";
import { isStableOperand } from "./propertyHelperOperands.js";
import { getPropertyHelperShapeFromCall } from "./propertyHelperShapes.js";
import { getUtilityImportFromSource } from "./utilityImports.js";

const RULE_ID = "avlint-ts-012";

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

function _reportMissingImport({ context, helper, plan }) {
  if (!plan.hasEdits) {
    return;
  }
  context.report({
    node: plan.declaration,
    messageId: "missingImport",
    data: { helper },
    fix: (fixer) => {
      return plan.fix(fixer);
    },
  });
}

/**
 * Reports a callback on a literal array of plain data objects, in files where
 * the rule is not told that `@avandar/utils` can be imported. It needs a
 * runtime utils import that is already there, and every row must own the key.
 */
function _reportLiteralRowCallback({ context, node }) {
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
  const value = shape.value ? `, ${sourceCode.getText(shape.value)}` : "";
  const helperArguments = `(${JSON.stringify(shape.key)}${value})`;
  _reportMissingImport({ context, helper: shape.helper, plan });
  context.report({
    node: shape.callback,
    messageId: "inlineCallback",
    data: {
      method: node.callee.property.name,
      helperCall: `${shape.helper}${helperArguments}`,
    },
    fix: (fixer) => {
      return fixer.replaceText(
        shape.callback,
        `${plan.localName}${helperArguments}`,
      );
    },
  });
}

function _reportSites({ context, sites }) {
  const sourceCode = context.sourceCode;
  const fixes = makePropertyHelperFixesFromSites({ sourceCode, sites });
  sites.forEach((site) => {
    context.report({
      node: site.callback,
      messageId: "inlineCallback",
      data: {
        method: site.method,
        helperCall: getHelperCallTextFromSite({ sourceCode, site }),
      },
      fix: fixes.get(site.callback),
    });
  });
}

/**
 * Reports an array method's inline callback that only reads a property, or
 * only compares the item or a property with a stable value, and names the
 * `@avandar/utils` helper that does the same: `prop`, `propEq`, `valGt` and
 * their siblings.
 *
 * The `canImportUtils` option says that the files it applies to can load
 * `@avandar/utils`. Without it, and in JavaScript, the rule covers only
 * literal arrays of plain data in files that already import the package.
 */
export const propertyHelperCallbacks = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: RULE_ID,
      documentationPath:
        "https://github.com/AvandarLabs/avandar/blob/develop/packages/lint/docs/rules/property-helper-callbacks.md",
    }),
    type: "suggestion",
    fixable: "code",
    schema: [
      {
        type: "object",
        properties: { canImportUtils: { type: "boolean" } },
        additionalProperties: false,
      },
    ],
    messages: {
      inlineCallback: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement:
          "Use a named helper for a callback that only reads or compares a value",
        fact: "This callback does the same as `{{helperCall}}`",
        objective:
          "Write `.{{method}}({{helperCall}})` with the helper from `@avandar/utils`",
        rulePagePath: "packages/lint/docs/rules/property-helper-callbacks.md",
      }),
      missingImport: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement:
          "Use a named helper for a callback that only reads or compares a value",
        fact: "This file does not import `{{helper}}` yet",
        objective: "Add `{{helper}}` to this import",
      }),
    },
  },
  /** Collects callbacks a helper can replace and reports them together. */
  createOnce: (context) => {
    let sites = [];
    let detachedNodes = new Set();
    return {
      Program: () => {
        sites = [];
        detachedNodes = new Set();
      },
      CallExpression: (node) => {
        if (
          !context.options[0]?.canImportUtils ||
          !/\.tsx?$/.test(context.filename)
        ) {
          _reportLiteralRowCallback({ context, node });
          return;
        }
        collectDetachedFunctionNodes({
          sourceCode: context.sourceCode,
          call: node,
          detachedNodes,
        });
        const site = getPropertyHelperShapeFromCall(node);
        if (
          site &&
          (!site.operand ||
            isStableOperand({ sourceCode: context.sourceCode, ...site }))
        ) {
          sites.push(site);
        }
      },
      // Reports wait for the end of the file because one edit adds every
      // import the file's fixes need, and a function can be sent into a
      // browser page by a call further down.
      "Program:exit": () => {
        _reportSites({
          context,
          sites: sites.filter(({ callback }) => {
            return !isInDetachedCode({ node: callback, detachedNodes });
          }),
        });
      },
    };
  },
};
