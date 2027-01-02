import { isPrimitiveConstant } from "./collectionSafety.js";
import { findVariableFromIdentifier } from "./scopeLookup.js";
import { unwrapTransparentExpression } from "./transparentWrappers.js";

const REFLECTIVE_NAMES = new Set([
  "__proto__",
  "prototype",
  "constructor",
  "caller",
  "callee",
  "arguments",
]);

function _isInside({ node, owner }) {
  return (
    owner !== undefined &&
    node.range[0] >= owner.range[0] &&
    node.range[1] <= owner.range[1]
  );
}

function _getInvocationDefinition({ state, identifier, root }) {
  const variable = findVariableFromIdentifier(state.sourceCode, identifier);
  const definition = variable?.defs.length === 1 ? variable.defs[0] : undefined;
  return definition && _isInside({ node: definition.node, owner: root })
    ? definition
    : undefined;
}

/**
 * Checks whether an AST expression is a primitive module constant. Used by
 * moduleBuilderProof and moduleBuilderRuntimeProof.
 */
export function isPrimitiveModuleConstant(node) {
  if (
    isPrimitiveConstant(node) ||
    (node?.type === "Literal" &&
      node.bigint !== undefined &&
      node.bigint !== null)
  ) {
    return true;
  }
  if (node?.type === "TemplateLiteral") {
    return node.expressions.length === 0;
  }
  return (
    node?.type === "UnaryExpression" &&
    ["+", "-"].includes(node.operator) &&
    node.argument.type === "Literal" &&
    (typeof node.argument.value === "number" ||
      (node.operator === "-" && typeof node.argument.bigint === "string"))
  );
}

/**
 * Proves that a parameter or destructuring pattern accesses no reflective
 * keys or unproved defaults. Used by moduleBuilderProof.
 */
export function proveModulePattern({
  node,
  state,
  root,
  getModulePropertyName,
  proveRuntimeNode,
}) {
  switch (node.type) {
    case "Identifier":
      return node.name !== "this";
    case "AssignmentPattern":
      return (
        proveModulePattern({
          node: node.left,
          state,
          root,
          getModulePropertyName,
          proveRuntimeNode,
        }) && proveRuntimeNode({ node: node.right, state, root })
      );
    case "RestElement":
      return proveModulePattern({
        node: node.argument,
        state,
        root,
        getModulePropertyName,
        proveRuntimeNode,
      });
    case "ArrayPattern":
      return node.elements.every((element) => {
        return (
          element === null ||
          proveModulePattern({
            node: element,
            state,
            root,
            getModulePropertyName,
            proveRuntimeNode,
          })
        );
      });
    case "ObjectPattern":
      return node.properties.every((property) => {
        if (property.type === "RestElement") {
          return proveModulePattern({
            node: property,
            state,
            root,
            getModulePropertyName,
            proveRuntimeNode,
          });
        }
        const name = getModulePropertyName(property);
        return (
          name !== undefined &&
          !REFLECTIVE_NAMES.has(name) &&
          proveModulePattern({
            node: property.value,
            state,
            root,
            getModulePropertyName,
            proveRuntimeNode,
          })
        );
      });
    default:
      return false;
  }
}

function _isInvocationWrite({ state, target, root }) {
  if (target.type !== "Identifier") {
    return false;
  }
  const definition = _getInvocationDefinition({
    state,
    identifier: target,
    root,
  });
  if (
    definition?.type !== "Parameter" &&
    !(definition?.type === "Variable" && definition.parent.kind === "let")
  ) {
    return false;
  }
  const variable = findVariableFromIdentifier(state.sourceCode, target);
  return (
    state.sourceCode.getScope(target).variableScope ===
    variable.scope.variableScope
  );
}

function _proveRuntimeIdentifier({ node, state, root, proveValue }) {
  const definition = _getInvocationDefinition({
    state,
    identifier: node,
    root,
  });
  // A captured function can be called through a proven direct binding.
  // Reading arbitrary properties or passing that function as runtime data
  // could depend on mutable properties attached outside this function.
  return (
    definition?.type === "Parameter" ||
    (definition?.type === "Variable" &&
      definition.node.range[1] <= node.range[0]) ||
    proveValue({ node, state, root }) === "primitive"
  );
}

function _proveStatement({
  node,
  state,
  root,
  provePattern,
  proveRuntimeNode,
}) {
  const prove = (child) => {
    return proveRuntimeNode({ node: child, state, root });
  };
  switch (node.type) {
    case "BlockStatement":
      return node.body.every(prove);
    case "ReturnStatement":
      return node.argument === null || prove(node.argument);
    case "ExpressionStatement":
      return prove(node.expression);
    case "VariableDeclaration":
      return (
        ["const", "let"].includes(node.kind) &&
        node.declarations.every((entry) => {
          return (
            provePattern({ node: entry.id, state, root }) &&
            entry.init &&
            prove(entry.init)
          );
        })
      );
    case "IfStatement":
      return (
        prove(node.test) &&
        prove(node.consequent) &&
        (node.alternate === null || prove(node.alternate))
      );
    default:
      return false;
  }
}

function _proveOperator({ node, state, root, proveRuntimeNode }) {
  const prove = (child) => {
    return proveRuntimeNode({ node: child, state, root });
  };
  switch (node.type) {
    case "ConditionalExpression":
      return (
        prove(node.test) && prove(node.consequent) && prove(node.alternate)
      );
    case "BinaryExpression":
      return (
        !["in", "instanceof"].includes(node.operator) &&
        prove(node.left) &&
        prove(node.right)
      );
    case "LogicalExpression":
      return prove(node.left) && prove(node.right);
    case "UnaryExpression":
      return node.operator !== "delete" && prove(node.argument);
    case "AwaitExpression":
      return prove(node.argument);
    case "AssignmentExpression":
    case "UpdateExpression": {
      const target =
        node.type === "AssignmentExpression" ? node.left : node.argument;
      return (
        _isInvocationWrite({ state, target, root }) &&
        (node.type === "UpdateExpression" || prove(node.right))
      );
    }
    default:
      return false;
  }
}

function _proveRuntimeExpression({
  node,
  state,
  root,
  getModulePropertyName,
  proveValue,
  proveRuntimeNode,
}) {
  const prove = (child) => {
    return proveRuntimeNode({ node: child, state, root });
  };
  switch (node.type) {
    case "Literal":
      return isPrimitiveModuleConstant(node);
    case "Identifier":
      return _proveRuntimeIdentifier({ node, state, root, proveValue });
    case "TemplateLiteral":
      return node.expressions.every(prove);
    case "ArrayExpression":
      return node.elements.every((element) => {
        return element === null || prove(element);
      });
    case "ObjectExpression":
      return node.properties.every((property) => {
        const name = getModulePropertyName(property);
        return (
          name !== undefined && name !== "__proto__" && prove(property.value)
        );
      });
    case "MemberExpression":
      return (
        !node.optional &&
        !node.computed &&
        node.property.type === "Identifier" &&
        !REFLECTIVE_NAMES.has(node.property.name) &&
        prove(node.object)
      );
    case "CallExpression":
      return (
        !node.optional &&
        proveValue({ node: node.callee, state, root }) === "function" &&
        node.arguments.every(prove)
      );
    default:
      // Unsupported syntax may observe external state or invoke unproved code.
      return _proveOperator({ node, state, root, proveRuntimeNode });
  }
}

/**
 * Proves that a statement or expression inside a builder function observes no
 * external mutable state. Used by moduleBuilderProof.
 */
export function proveModuleRuntimeNode({
  node,
  state,
  root,
  functionTypes,
  getModulePropertyName,
  proveFunction,
  provePattern,
  proveValue,
  proveRuntimeNode,
}) {
  const unwrapped = unwrapTransparentExpression(node);
  if (!unwrapped) {
    return false;
  }
  if (functionTypes.has(unwrapped.type)) {
    return proveFunction({ node: unwrapped, state, root });
  }
  if (
    unwrapped.type.endsWith("Statement") ||
    unwrapped.type === "VariableDeclaration"
  ) {
    return _proveStatement({
      node: unwrapped,
      state,
      root,
      provePattern,
      proveRuntimeNode,
    });
  }
  return _proveRuntimeExpression({
    node: unwrapped,
    state,
    root,
    getModulePropertyName,
    proveValue,
    proveRuntimeNode,
  });
}
