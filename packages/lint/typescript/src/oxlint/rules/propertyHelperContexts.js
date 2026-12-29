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

/** Returns the name a function is declared or assigned under, if it has one. */
function _getFunctionName(node) {
  if (node.type === "FunctionDeclaration") {
    return node.id?.name;
  }
  return ["ArrowFunctionExpression", "FunctionExpression"].includes(
    node.type,
  ) && node.parent.type === "VariableDeclarator"
    ? node.parent.id.name
    : undefined;
}

/**
 * Lists the functions a call sends into a browser page by name, as in
 * `page.evaluate(readRows)`. Used by `propertyHelperCallbacks` to collect the
 * names `isInDetachedCode` needs.
 */
export function getPageFunctionNames(call) {
  return PAGE_METHODS.has(_getMethodName(call))
    ? call.arguments
        .filter((argument) => {
          return argument.type === "Identifier";
        })
        .map((argument) => {
          return argument.name;
        })
    : [];
}

/**
 * Tells whether code runs apart from its file's imports: in a function sent
 * into a browser page, directly or by a name in `pageFunctionNames`, or in a
 * `vi.mock` factory, which Vitest moves above the imports.
 *
 * Used by `propertyHelperCallbacks`, since an imported helper would not exist
 * there.
 */
export function isInDetachedCode({ node, pageFunctionNames }) {
  let ancestor = node.parent;
  let child = node;
  while (ancestor) {
    if (
      pageFunctionNames.has(_getFunctionName(ancestor)) ||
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
