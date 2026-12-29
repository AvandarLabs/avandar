import { isPrimitiveConstant } from "./collectionSafety.js";
import { findVariableFromIdentifier } from "./scopeLookup.js";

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

/** Tells whether a variable keeps the value it was first given. */
function _isNeverReassigned(variable) {
  return variable.references.every((reference) => {
    return reference.init || !reference.isWrite();
  });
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
  let cur = definition.name.parent;
  while (cur && cur !== fn) {
    if (
      cur.type === "AssignmentPattern" &&
      _isInsideRange({ node: definition.name, container: cur.left }) &&
      _isInsideRange({ node: callback, container: cur.right })
    ) {
      return true;
    }
    cur = cur.parent;
  }
  return false;
}

function _getEnclosingHoistedFunctions({ sourceCode, variable, node }) {
  const result = [];
  let cur = node.parent;
  while (cur && cur !== variable.scope.block) {
    if (cur.type === "FunctionDeclaration" && cur.id) {
      const [fnVar] = sourceCode.getDeclaredVariables(cur);
      if (fnVar?.scope === variable.scope) {
        result.push(fnVar);
      }
    }
    cur = cur.parent;
  }
  return result;
}

function _hasEarlierReference({
  sourceCode,
  variable,
  fnVar,
  initEnd,
  visited,
}) {
  if (visited.has(fnVar)) {
    return false;
  }
  visited.add(fnVar);
  return fnVar.references.some((reference) => {
    if (reference.identifier.range[0] < initEnd) {
      return true;
    }
    return _getEnclosingHoistedFunctions({
      sourceCode,
      variable,
      node: reference.identifier,
    }).some((outerFnVar) => {
      return _hasEarlierReference({
        sourceCode,
        variable,
        fnVar: outerFnVar,
        initEnd,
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
  if (definition.node.range[1] > callback.range[0]) {
    return true;
  }
  if (definition.parent?.kind === "var") {
    return false;
  }
  return _getEnclosingHoistedFunctions({
    sourceCode,
    variable,
    node: callback,
  }).some((fnVar) => {
    return _hasEarlierReference({
      sourceCode,
      variable,
      fnVar,
      initEnd: definition.node.range[1],
      visited: new Set(),
    });
  });
}

function _isVarInLoop({ variable, definition }) {
  if (definition.type !== "Variable" || definition.parent?.kind !== "var") {
    return false;
  }
  let cur = definition.parent.parent;
  while (cur && cur !== variable.scope.block) {
    if (LOOP_TYPES.has(cur.type)) {
      return true;
    }
    cur = cur.parent;
  }
  return false;
}

/**
 * Tells whether an operand identifier resolves to a single ES module import
 * binding, which may be a live `export let` binding in another file.
 *
 * Used by `propertyHelperFixes` to withhold automatic edits on imported names.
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
    _isNeverReassigned(variable) &&
    !_isVarInLoop({ variable, definition }) &&
    !_isUninitialized({ sourceCode, variable, definition, callback })
  );
}
