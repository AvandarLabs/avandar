const ERROR_SUFFIX = "Error";

/**
 * Reads the name a class extends: the superclass identifier, or the property
 * of a non-computed member expression such as `errors.ValidationError`.
 */
function _getSuperclassName(node) {
  const superClass = node.superClass;
  if (superClass?.type === "Identifier") {
    return superClass.name;
  }
  return superClass?.type === "MemberExpression" &&
    !superClass.computed &&
    superClass.property.type === "Identifier"
    ? superClass.property.name
    : undefined;
}

/**
 * Tells whether a class extends `Error` or any superclass whose name ends in
 * `Error`, such as `TypeError` or `errors.ValidationError`.
 */
export function isErrorSubclass(node) {
  return _getSuperclassName(node)?.endsWith(ERROR_SUFFIX) ?? false;
}
