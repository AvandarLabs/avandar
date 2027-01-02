import {
  isPrimitiveModuleConstant,
  proveModulePattern,
  proveModuleRuntimeNode,
} from "./moduleBuilderRuntimeProof.js";
import { findVariableFromIdentifier } from "./scopeLookup.js";
import { unwrapTransparentExpression } from "./transparentWrappers.js";

const FUNCTION_TYPES = new Set([
  "ArrowFunctionExpression",
  "FunctionExpression",
  "FunctionDeclaration",
]);
const RESERVED_MEMBERS = new Set([
  "__proto__",
  "getModuleName",
  "getState",
  "setState",
  "set",
  "mixin",
]);

/**
 * Extracts a static property name from a plain object property. Used by
 * noStatelessCreateModule and moduleBuilderProof to validate module options
 * and builder return keys.
 */
export function getModulePropertyName(property) {
  if (
    property.type !== "Property" ||
    property.computed ||
    property.kind !== "init"
  ) {
    return undefined;
  }
  if (property.key.type === "Identifier") {
    return property.key.name;
  }
  if (
    property.key.type === "Literal" &&
    typeof property.key.value === "string"
  ) {
    return property.key.value;
  }
  return undefined;
}

function _getBuilderReturn(builder) {
  const body = builder.body;
  if (body.type !== "BlockStatement") {
    return { result: unwrapTransparentExpression(body), declarations: [] };
  }
  const returned = body.body.at(-1);
  if (returned?.type !== "ReturnStatement") {
    return undefined;
  }
  const declarations = body.body.slice(0, -1);
  if (
    declarations.some((statement) => {
      return (
        statement.type !== "VariableDeclaration" ||
        statement.kind !== "const" ||
        statement.declarations.some((entry) => {
          return entry.id.type !== "Identifier" || !entry.init;
        })
      );
    })
  ) {
    return undefined;
  }
  return {
    result: unwrapTransparentExpression(returned.argument),
    declarations,
  };
}

/**
 * Lists the static return properties of a zero-parameter module builder. Used
 * by noStatelessCreateModule and isStatelessBuilder to verify declared members.
 */
export function getBuilderMembers(builder) {
  builder = unwrapTransparentExpression(builder);
  if (
    !FUNCTION_TYPES.has(builder?.type) ||
    builder.async ||
    builder.generator ||
    builder.params.length !== 0
  ) {
    return undefined;
  }
  const returned = _getBuilderReturn(builder);
  if (
    returned?.result?.type !== "ObjectExpression" ||
    !returned.result.properties.length
  ) {
    return undefined;
  }
  const members = returned.result.properties;
  const names = members.map(getModulePropertyName);
  if (
    names.some((name) => {
      return name === undefined || RESERVED_MEMBERS.has(name);
    }) ||
    new Set(names).size !== names.length
  ) {
    return undefined;
  }
  return members;
}

function _isInside({ node, owner }) {
  return (
    owner !== undefined &&
    node.range[0] >= owner.range[0] &&
    node.range[1] <= owner.range[1]
  );
}

function _getStableDefinition({ state, identifier }) {
  const variable = findVariableFromIdentifier(state.sourceCode, identifier);
  if (
    !variable ||
    variable.defs.length !== 1 ||
    variable.references.some((reference) => {
      return reference.isWrite() && !reference.init;
    })
  ) {
    return undefined;
  }
  const definition = variable.defs[0];
  if (
    definition.type === "FunctionName" &&
    FUNCTION_TYPES.has(definition.node.type)
  ) {
    return { variable, value: definition.node };
  }
  if (
    definition.type === "Variable" &&
    definition.parent.kind === "const" &&
    definition.node.id.type === "Identifier" &&
    definition.node.init &&
    definition.node.range[1] <= identifier.range[0]
  ) {
    return { variable, value: definition.node.init };
  }
  return undefined;
}

function _proveRuntimeNode({ node, state, root }) {
  return proveModuleRuntimeNode({
    node,
    state,
    root,
    functionTypes: FUNCTION_TYPES,
    getModulePropertyName,
    proveFunction: _proveFunction,
    provePattern: _provePattern,
    proveValue: _proveValue,
    proveRuntimeNode: _proveRuntimeNode,
  });
}

function _provePattern({ node, state, root }) {
  return proveModulePattern({
    node,
    state,
    root,
    getModulePropertyName,
    proveRuntimeNode: _proveRuntimeNode,
  });
}

// A closed binding is evaluated independently of the invocation that reads
// it. Cache successful proofs by binding. Invocation-local closures depend on
// their enclosing function, so they are proved with that function in scope.
function _proveValue({ node, state, root }) {
  node = unwrapTransparentExpression(node);
  if (isPrimitiveModuleConstant(node)) {
    return "primitive";
  }
  if (FUNCTION_TYPES.has(node?.type)) {
    return _proveFunction({
      node,
      state,
      root: _isInside({ node, owner: root }) ? root : node,
    })
      ? "function"
      : undefined;
  }
  if (node?.type !== "Identifier") {
    return undefined;
  }
  const binding = _getStableDefinition({ state, identifier: node });
  if (!binding || state.visiting.has(binding.variable)) {
    return undefined;
  }
  const isLocal = _isInside({ node: binding.value, owner: root });
  if (!isLocal && state.proved.has(binding.variable)) {
    return state.proved.get(binding.variable);
  }
  state.visiting.add(binding.variable);
  const kind = _proveValue({
    node: binding.value,
    state,
    root: isLocal ? root : undefined,
  });
  state.visiting.delete(binding.variable);
  if (kind && !isLocal) {
    state.proved.set(binding.variable, kind);
  }
  return kind;
}

function _proveFunction({ node, state, root }) {
  if (node.generator || !node.body || state.visiting.has(node)) {
    return false;
  }
  let provedFunctions = state.provedFunctions.get(root);
  if (!provedFunctions) {
    provedFunctions = new Set();
    state.provedFunctions.set(root, provedFunctions);
  }
  if (provedFunctions.has(node)) {
    return true;
  }
  state.visiting.add(node);
  const isProved =
    node.params.every((param) => {
      return _provePattern({ node: param, state, root });
    }) && _proveRuntimeNode({ node: node.body, state, root });
  state.visiting.delete(node);
  if (isProved) {
    provedFunctions.add(node);
  }
  return isProved;
}

/**
 * Proves that an inline builder returns only closed functions and primitive
 * constants. Used by noStatelessCreateModule before checking module consumers.
 */
export function isStatelessBuilder({ sourceCode, builder }) {
  const members = getBuilderMembers(builder);
  if (!members) {
    return false;
  }
  const state = {
    sourceCode,
    visiting: new Set(),
    proved: new Map(),
    provedFunctions: new Map(),
  };
  const { declarations } = _getBuilderReturn(
    unwrapTransparentExpression(builder),
  );
  return (
    declarations.every((statement) => {
      return statement.declarations.every((entry) => {
        const variables = sourceCode.getDeclaredVariables(statement);
        const variable = variables.find((binding) => {
          return binding.identifiers.includes(entry.id);
        });
        return (
          variable?.defs.length === 1 &&
          !variable.references.some((reference) => {
            return reference.isWrite() && !reference.init;
          }) &&
          _proveValue({ node: entry.init, state }) !== undefined
        );
      });
    }) &&
    members.every((member) => {
      return _proveValue({ node: member.value, state }) !== undefined;
    })
  );
}
