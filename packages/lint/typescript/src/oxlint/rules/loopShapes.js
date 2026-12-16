import { findVariableFromIdentifier } from "./scopeLookup.js";

/** Node types that start a new function, ending any enclosing-loop walk. */
export const FUNCTION_TYPES = new Set([
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
]);

/**
 * Visits each loop of a type in `loopTypes` that encloses `node` within the
 * same function, innermost first, passing the loop and the child of the loop
 * that holds `node`. Use it, for example, to tell whether an `await` sits in
 * a loop's body or in its test.
 */
export function forEachEnclosingLoop({ node, loopTypes, visit }) {
  let child = node;
  let ancestor = node.parent;
  while (ancestor && !FUNCTION_TYPES.has(ancestor.type)) {
    if (loopTypes.has(ancestor.type)) {
      visit(ancestor, child);
    }
    child = ancestor;
    ancestor = ancestor.parent;
  }
}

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

/**
 * Collects the plain names an assignment target, update argument or pattern
 * writes, looking through TypeScript `as`, `satisfies`, `!` and `<T>`
 * wrappers. Use it, for example, to find which variables an assignment in a
 * loop body changes.
 */
export function getPatternIdentifiers(pattern) {
  switch (pattern?.type) {
    case "Identifier":
      return [pattern];
    case "ArrayPattern":
      return pattern.elements.flatMap(getPatternIdentifiers);
    case "ObjectPattern":
      return pattern.properties.flatMap((property) => {
        return getPatternIdentifiers(
          property.type === "RestElement" ? property.argument : property.value,
        );
      });
    case "AssignmentPattern":
      return getPatternIdentifiers(pattern.left);
    case "RestElement":
      return getPatternIdentifiers(pattern.argument);
    case "TSAsExpression":
    case "TSSatisfiesExpression":
    case "TSNonNullExpression":
    case "TSTypeAssertion":
      return getPatternIdentifiers(pattern.expression);
    default:
      return [];
  }
}

/**
 * Tells whether `identifier` writes the index variable declared by the
 * index walk `loop`, rather than a binding that shadows it.
 */
export function writesLoopIndex({ sourceCode, loop, identifier }) {
  if (getIndexWalkName(loop) !== identifier.name) {
    return false;
  }
  const [indexVariable] = sourceCode.getDeclaredVariables(
    loop.init.declarations[0],
  );
  return findVariableFromIdentifier(sourceCode, identifier) === indexVariable;
}
