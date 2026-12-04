/**
 * Resolves an identifier to the variable it refers to by walking outward
 * from its scope, or returns `undefined` when no scope declares the name.
 * Use it, for example, to tell an imported binding from a local one that
 * shadows it.
 */
export function findVariableFromIdentifier(sourceCode, identifier) {
  let scope = sourceCode.getScope(identifier);
  while (scope) {
    const variable = scope.set.get(identifier.name);
    if (variable) {
      return variable;
    }
    scope = scope.upper;
  }
  return undefined;
}
