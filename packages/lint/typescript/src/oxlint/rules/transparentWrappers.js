const TRANSPARENT_WRAPPERS = new Set([
  "TSAsExpression",
  "TSTypeAssertion",
  "TSNonNullExpression",
  "TSSatisfiesExpression",
  "ParenthesizedExpression",
]);

/**
 * Unwraps TypeScript assertions and parenthesized expressions to their runtime
 * node. Used by moduleBuilderProof, noStatelessCreateModule, and
 * namedEffectCallback when inspecting wrapped expressions.
 */
export function unwrapTransparentExpression(node) {
  let current = node;
  while (TRANSPARENT_WRAPPERS.has(current?.type)) {
    current = current.expression;
  }
  return current;
}

/**
 * Walks upward through transparent TypeScript assertions and parenthesized
 * expressions to find the outermost AST node in its parent context. Used by
 * noStatelessCreateModule and noTranslationFunctionEscape.
 */
export function getOuterTransparentExpression(node) {
  let current = node;
  while (
    TRANSPARENT_WRAPPERS.has(current.parent?.type) &&
    current.parent.expression === current
  ) {
    current = current.parent;
  }
  return current;
}
