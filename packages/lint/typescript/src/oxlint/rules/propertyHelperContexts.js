import { findVariableFromIdentifier } from "./scopeLookup.js";

const PAGE_METHODS = new Set([
  "$$eval",
  "$eval",
  "addInitScript",
  "evaluate",
  "evaluateAll",
  "evaluateHandle",
  "waitForFunction",
]);
const MOCK_METHODS = new Set(["doMock", "hoisted", "mock"]);
const WRAPPED_EXPRESSION_TYPES = new Set([
  "ParenthesizedExpression",
  "TSAsExpression",
  "TSInstantiationExpression",
  "TSNonNullExpression",
  "TSSatisfiesExpression",
  "TSTypeAssertion",
]);

function _getMethodName(call) {
  return call.callee.type === "MemberExpression" &&
    !call.callee.computed &&
    call.callee.property.type === "Identifier"
    ? call.callee.property.name
    : undefined;
}

function _isMockCall(call) {
  return (
    MOCK_METHODS.has(_getMethodName(call)) && call.callee.object.name === "vi"
  );
}

function _unwrapExpression(node) {
  let current = node;
  while (current && WRAPPED_EXPRESSION_TYPES.has(current.type)) {
    current = current.expression;
  }
  return current;
}

function _isNeverReassigned(variable) {
  return variable.references.every((reference) => {
    return reference.init || !reference.isWrite();
  });
}

function _collectDetachedFromIdentifier({
  sourceCode,
  identifier,
  detachedNodes,
  visited,
}) {
  const variable = findVariableFromIdentifier(sourceCode, identifier);
  if (!variable || visited.has(variable)) {
    return;
  }
  visited.add(variable);
  variable.defs.forEach((def) => {
    if (
      def.type === "FunctionName" &&
      def.node.type === "FunctionDeclaration"
    ) {
      detachedNodes.add(def.node);
      return;
    }
    if (def.type !== "Variable" || !def.node.init) {
      return;
    }
    const init = _unwrapExpression(def.node.init);
    if (
      init?.type === "ArrowFunctionExpression" ||
      init?.type === "FunctionExpression"
    ) {
      detachedNodes.add(init);
    } else if (init?.type === "Identifier" && _isNeverReassigned(variable)) {
      _collectDetachedFromIdentifier({
        sourceCode,
        identifier: init,
        detachedNodes,
        visited,
      });
    }
  });
}

/**
 * Collects function AST nodes passed by binding into a browser page call or a
 * `vi.mock` / `vi.hoisted` factory, including wrapped expressions and aliases.
 * Used by `propertyHelperCallbacks` so `isInDetachedCode` ignores them.
 */
export function collectDetachedFunctionNodes({
  sourceCode,
  call,
  detachedNodes,
}) {
  if (!PAGE_METHODS.has(_getMethodName(call)) && !_isMockCall(call)) {
    return;
  }
  call.arguments.forEach((argument) => {
    const unwrapped = _unwrapExpression(argument);
    if (unwrapped?.type === "Identifier") {
      _collectDetachedFromIdentifier({
        sourceCode,
        identifier: unwrapped,
        detachedNodes,
        visited: new Set(),
      });
    }
  });
}

/**
 * Tells whether code runs apart from its file's imports: in a function sent
 * into a browser page or a `vi.mock` / `vi.hoisted` factory, either inline or
 * via a resolved binding in `detachedNodes`.
 *
 * Used by `propertyHelperCallbacks`, since an imported helper would not exist
 * there.
 */
export function isInDetachedCode({ node, detachedNodes }) {
  let ancestor = node.parent;
  let child = node;
  while (ancestor) {
    if (
      detachedNodes.has(ancestor) ||
      (ancestor.type === "CallExpression" &&
        ancestor.arguments.includes(child) &&
        (PAGE_METHODS.has(_getMethodName(ancestor)) || _isMockCall(ancestor)))
    ) {
      return true;
    }
    child = ancestor;
    ancestor = ancestor.parent;
  }
  return false;
}
