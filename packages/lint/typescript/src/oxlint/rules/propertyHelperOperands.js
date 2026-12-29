import { isPrimitiveConstant } from "./collectionSafety.js";
import { findVariableFromIdentifier } from "./scopeLookup.js";

function _isStableLiteral(node) {
  if (node.type === "UnaryExpression" && node.operator === "-") {
    return node.argument.type === "Literal" && _isStableLiteral(node.argument);
  }
  if (node.type === "TemplateLiteral") {
    return !node.expressions.length;
  }
  return (
    node.type === "Literal" &&
    (Boolean(node.bigint) || (isPrimitiveConstant(node) && node.value !== null))
  );
}

/** Tells whether a variable keeps the value it was first given. */
function _isNeverReassigned(variable) {
  return variable.references.every((reference) => {
    return reference.init || !reference.isWrite();
  });
}

/**
 * Tells whether a declaration later in the same function body has not run yet
 * when the callback is created. The callback would read the variable only for
 * the first item, while the helper reads it at once.
 */
function _isDeclaredAfter({ sourceCode, variable, definition, callback }) {
  const isLater = definition.node.range[1] > callback.range[0];
  return (
    isLater &&
    definition.type === "Variable" &&
    variable.scope.variableScope ===
      sourceCode.getScope(callback.parent).variableScope
  );
}

/**
 * Tells whether a comparison's operand gives the same result evaluated once,
 * when the helper is created, as evaluated for every item: a literal, an
 * import, or a variable or parameter that is never reassigned.
 *
 * Used by `propertyHelperCallbacks` before it reports a comparison.
 */
export function isStableOperand({ sourceCode, operand, callback }) {
  if (operand.type !== "Identifier") {
    return _isStableLiteral(operand);
  }
  const variable = findVariableFromIdentifier(sourceCode, operand);
  const definition = variable?.defs.length === 1 ? variable.defs[0] : undefined;
  return (
    ["ImportBinding", "Variable", "Parameter"].includes(definition?.type) &&
    definition.node !== callback &&
    _isNeverReassigned(variable) &&
    !_isDeclaredAfter({ sourceCode, variable, definition, callback })
  );
}
