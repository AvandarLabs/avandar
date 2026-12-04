/** Node types that start a new function, ending any enclosing-loop walk. */
export const FUNCTION_TYPES = new Set([
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
]);

/** Tells whether `node` is a literal written exactly as `raw`, such as `0`. */
export function isLiteral(node, raw) {
  return node?.type === "Literal" && node.raw === raw;
}

/** Tells whether `node` is an identifier called `name`. */
export function isIdentifierNamed(node, name) {
  return node?.type === "Identifier" && node.name === name;
}

/** Reads the index name of a `let i = 0`-style single-declarator init. */
function _getZeroInitName(init) {
  const declarator =
    init?.type === "VariableDeclaration" && init.declarations.length === 1
      ? init.declarations[0]
      : undefined;
  return declarator?.id.type === "Identifier" && isLiteral(declarator.init, "0")
    ? declarator.id.name
    : undefined;
}

/** Matches exactly `index < <expression>.length`. */
export function isLengthTest(test, name) {
  return (
    test?.type === "BinaryExpression" &&
    test.operator === "<" &&
    isIdentifierNamed(test.left, name) &&
    test.right.type === "MemberExpression" &&
    !test.right.computed &&
    !test.right.optional &&
    isIdentifierNamed(test.right.property, "length")
  );
}

/** Matches `index++`, `++index` and `index += 1`. */
export function isUnitStep(update, name) {
  if (update?.type === "UpdateExpression") {
    return update.operator === "++" && isIdentifierNamed(update.argument, name);
  }
  return (
    update?.type === "AssignmentExpression" &&
    update.operator === "+=" &&
    isIdentifierNamed(update.left, name) &&
    isLiteral(update.right, "1")
  );
}

/**
 * Returns the index name of a plain zero-based, unit-step `for` walk over a
 * `.length`, or `undefined` for any other `for` shape.
 */
export function getIndexWalkName(loop) {
  const name = _getZeroInitName(loop.init);
  return name && isLengthTest(loop.test, name) && isUnitStep(loop.update, name)
    ? name
    : undefined;
}
