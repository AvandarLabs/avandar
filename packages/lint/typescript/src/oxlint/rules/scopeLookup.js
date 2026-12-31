/**
 * Resolves a name to the variable it means at `node`, by walking outward from
 * the node's scope, or returns `undefined` when no scope declares it. Use it,
 * for example, to check that new code placed at `node` would reach an import
 * rather than a local binding that shadows it.
 */
export function findVariableFromName({ sourceCode, node, name }) {
  let scope = sourceCode.getScope(node);
  while (scope) {
    const variable = scope.set.get(name);
    if (variable) {
      return variable;
    }
    scope = scope.upper;
  }
  return undefined;
}

/**
 * Resolves an identifier to the variable it refers to by walking outward
 * from its scope, or returns `undefined` when no scope declares the name.
 * Use it, for example, to tell an imported binding from a local one that
 * shadows it.
 */
export function findVariableFromIdentifier(sourceCode, identifier) {
  return findVariableFromName({
    sourceCode,
    node: identifier,
    name: identifier.name,
  });
}

/**
 * Tells whether a scope variable keeps the value it was first given, with no
 * later assignment or update expression writing to it.
 */
export function isVariableNeverReassigned(variable) {
  return variable.references.every((reference) => {
    return reference.init || !reference.isWrite();
  });
}
