import { isPrimitiveConstant } from "./collectionSafety.js";
import {
  findVariableFromIdentifier,
  isVariableNeverReassigned,
} from "./scopeLookup.js";

const LOOP_TYPES = new Set([
  "DoWhileStatement",
  "ForInStatement",
  "ForOfStatement",
  "ForStatement",
  "WhileStatement",
]);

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

function _isInsideRange({ node, container }) {
  return (
    node.range[0] >= container.range[0] && node.range[1] <= container.range[1]
  );
}

function _isParameterUninitialized({ definition, callback }) {
  const fn = definition.node;
  if (!fn.body || callback.range[0] >= fn.body.range[0]) {
    return false;
  }
  if (definition.name.range[1] > callback.range[0]) {
    return true;
  }
  let current = definition.name.parent;
  while (current && current !== fn) {
    if (
      current.type === "AssignmentPattern" &&
      _isInsideRange({ node: definition.name, container: current.left }) &&
      _isInsideRange({ node: callback, container: current.right })
    ) {
      return true;
    }
    current = current.parent;
  }
  return false;
}

function _getEnclosingHoistedFunctions({ sourceCode, variable, node }) {
  const result = [];
  let current = node.parent;
  while (current && current !== variable.scope.block) {
    if (current.type === "FunctionDeclaration" && current.id) {
      const [functionVariable] = sourceCode.getDeclaredVariables(current);
      if (functionVariable?.scope === variable.scope) {
        result.push(functionVariable);
      }
    }
    current = current.parent;
  }
  return result;
}

/**
 * Tells whether `node` can run before the declaration does: it comes first in
 * the source, or in another clause of the `switch` whose clause declares it.
 */
function _isBeforeDeclaration({ definition, node }) {
  const declaration = definition.parent;
  const clause = declaration.parent;
  return (
    node.range[0] < definition.node.range[1] ||
    (declaration.kind !== "var" &&
      clause.type === "SwitchCase" &&
      !_isInsideRange({ node, container: clause }))
  );
}

function _hasEarlierReference({
  sourceCode,
  variable,
  functionVariable,
  definition,
  visited,
}) {
  if (visited.has(functionVariable)) {
    return false;
  }
  visited.add(functionVariable);
  return functionVariable.references.some((reference) => {
    if (_isBeforeDeclaration({ definition, node: reference.identifier })) {
      return true;
    }
    return _getEnclosingHoistedFunctions({
      sourceCode,
      variable,
      node: reference.identifier,
    }).some((outerFunctionVariable) => {
      return _hasEarlierReference({
        sourceCode,
        variable,
        functionVariable: outerFunctionVariable,
        definition,
        visited,
      });
    });
  });
}

/**
 * Tells whether a variable or parameter may not be initialized yet when the
 * callback is created. The callback would read it only on the first item,
 * while the helper reads it at once.
 */
function _isUninitialized({ sourceCode, variable, definition, callback }) {
  if (definition.type === "Parameter") {
    return _isParameterUninitialized({ definition, callback });
  }
  if (definition.type !== "Variable") {
    return false;
  }
  if (_isBeforeDeclaration({ definition, node: callback })) {
    return true;
  }
  return _getEnclosingHoistedFunctions({
    sourceCode,
    variable,
    node: callback,
  }).some((functionVariable) => {
    return _hasEarlierReference({
      sourceCode,
      variable,
      functionVariable,
      definition,
      visited: new Set(),
    });
  });
}

function _isVarInLoop({ variable, definition }) {
  if (definition.type !== "Variable" || definition.parent?.kind !== "var") {
    return false;
  }
  let current = definition.parent.parent;
  while (current && current !== variable.scope.block) {
    if (LOOP_TYPES.has(current.type)) {
      return true;
    }
    current = current.parent;
  }
  return false;
}

/**
 * Tells whether an operand identifier resolves to a single ES module import
 * binding, which may be a live `export let` binding in another file.
 *
 * Used by `makePropertyHelperFixesFromSites` to withhold automatic edits on
 * imported names.
 */
export function isImportedOperand({ sourceCode, operand }) {
  if (operand?.type !== "Identifier") {
    return false;
  }
  const variable = findVariableFromIdentifier(sourceCode, operand);
  return (
    variable?.defs.length === 1 && variable.defs[0].type === "ImportBinding"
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
    isVariableNeverReassigned(variable) &&
    !_isVarInLoop({ variable, definition }) &&
    !_isUninitialized({ sourceCode, variable, definition, callback })
  );
}
