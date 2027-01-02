import { isPrimitiveConstant } from "./collectionSafety.js";
import { findVariableFromIdentifier } from "./scopeLookup.js";

const TRANSPARENT_WRAPPERS = new Set([
  "TSAsExpression", "TSTypeAssertion", "TSNonNullExpression",
  "TSSatisfiesExpression", "ParenthesizedExpression",
]);
const FUNCTION_TYPES = new Set([
  "ArrowFunctionExpression", "FunctionExpression", "FunctionDeclaration",
]);
const REFLECTIVE_NAMES = new Set([
  "__proto__", "prototype", "constructor", "caller", "callee", "arguments",
]);
const RESERVED_MEMBERS = new Set([
  "__proto__", "getModuleName", "getState", "setState", "set", "mixin",
]);

/** Removes wrappers that preserve the runtime module expression. */
export function unwrapModuleExpression(node) {
  while (TRANSPARENT_WRAPPERS.has(node?.type)) {
    node = node.expression;
  }
  return node;
}

/** Returns the outermost transparent wrapper around a module expression. */
export function getOuterModuleExpression(node) {
  while (TRANSPARENT_WRAPPERS.has(node.parent?.type) &&
    node.parent.expression === node) {
    node = node.parent;
  }
  return node;
}

/** Returns a unique-name candidate for a plain module object property. */
export function getModulePropertyName(property) {
  if (property.type !== "Property" || property.computed || property.kind !== "init") {
    return undefined;
  }
  if (property.key.type === "Identifier") {
    return property.key.name;
  }
  if (property.key.type === "Literal" && typeof property.key.value === "string") {
    return property.key.value;
  }
  return undefined;
}

function _getBuilderReturn(builder) {
  const body = builder.body;
  if (body.type !== "BlockStatement") {
    return { result: unwrapModuleExpression(body), declarations: [] };
  }
  const returned = body.body.at(-1);
  if (returned?.type !== "ReturnStatement") {
    return undefined;
  }
  const declarations = body.body.slice(0, -1);
  if (declarations.some((statement) => {
    return statement.type !== "VariableDeclaration" ||
      statement.kind !== "const" || statement.declarations.some((entry) => {
        return entry.id.type !== "Identifier" || !entry.init;
      });
  })) {
    return undefined;
  }
  return { result: unwrapModuleExpression(returned.argument), declarations };
}

/** Lists a supported builder's explicit return properties. */
export function getBuilderMembers(builder) {
  builder = unwrapModuleExpression(builder);
  if (
    !FUNCTION_TYPES.has(builder?.type) || builder.async || builder.generator ||
    builder.params.length !== 0
  ) {
    return undefined;
  }
  const returned = _getBuilderReturn(builder);
  if (returned?.result?.type !== "ObjectExpression" || !returned.result.properties.length) {
    return undefined;
  }
  const members = returned.result.properties;
  const names = members.map(getModulePropertyName);
  if (names.some((name) => {
    return name === undefined || RESERVED_MEMBERS.has(name);
  }) || new Set(names).size !== names.length) {
    return undefined;
  }
  return members;
}

function _isPrimitiveModuleConstant(node) {
  if (isPrimitiveConstant(node) || (node?.type === "Literal" && node.bigint !== undefined && node.bigint !== null)) {
    return true;
  }
  if (node?.type === "TemplateLiteral") {
    return node.expressions.length === 0;
  }
  return node?.type === "UnaryExpression" && ["+", "-"].includes(node.operator) &&
    node.argument.type === "Literal" &&
    (typeof node.argument.value === "number" || (node.operator === "-" && typeof node.argument.bigint === "string"));
}

function _isInside({ node, owner }) {
  return owner !== undefined && node.range[0] >= owner.range[0] &&
    node.range[1] <= owner.range[1];
}

function _getStableDefinition({ state, identifier }) {
  const variable = findVariableFromIdentifier(state.sourceCode, identifier);
  if (
    !variable || variable.defs.length !== 1 ||
    variable.references.some((ref) => {
      return ref.isWrite() && !ref.init;
    })
  ) {
    return undefined;
  }
  const definition = variable.defs[0];
  if (definition.type === "FunctionName" && FUNCTION_TYPES.has(definition.node.type)) {
    return { variable, value: definition.node };
  }
  if (definition.type === "Variable" && definition.parent.kind === "const" && definition.node.id.type === "Identifier" && definition.node.init && definition.node.range[1] <= identifier.range[0]) {
    return { variable, value: definition.node.init };
  }
  return undefined;
}

function _getInvocationDefinition({ state, identifier, root }) {
  const variable = findVariableFromIdentifier(state.sourceCode, identifier);
  const definition = variable?.defs.length === 1 ? variable.defs[0] : undefined;
  return definition && _isInside({ node: definition.node, owner: root })
    ? definition
    : undefined;
}

// A closed binding is evaluated independently of the invocation that reads
// it. Cache successful proofs by binding. Invocation-local closures depend on
// their enclosing function, so they are proved with that function in scope.
function _proveValue({ node, state, root }) {
  node = unwrapModuleExpression(node);
  if (_isPrimitiveModuleConstant(node)) {
    return "primitive";
  }
  if (FUNCTION_TYPES.has(node?.type)) {
    return _proveFunction({ node, state, root: _isInside({ node, owner: root }) ? root : node }) ? "function" : undefined;
  }
  if (node?.type !== "Identifier") {
    return undefined;
  }
  const binding = _getStableDefinition({ state, identifier: node });
  if (!binding || state.visiting.has(binding.variable)) {
    return undefined;
  }
  const local = _isInside({ node: binding.value, owner: root });
  if (!local && state.proved.has(binding.variable)) {
    return state.proved.get(binding.variable);
  }
  state.visiting.add(binding.variable);
  const kind = _proveValue({
    node: binding.value, state, root: local ? root : undefined,
  });
  state.visiting.delete(binding.variable);
  if (kind && !local) {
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
  const proved = node.params.every((param) => {
    return _provePattern({ node: param, state, root });
  }) && _proveRuntimeNode({ node: node.body, state, root });
  state.visiting.delete(node);
  if (proved) {
    provedFunctions.add(node);
  }
  return proved;
}

function _provePattern({ node, state, root }) {
  switch (node.type) {
    case "Identifier":
      return node.name !== "this";
    case "AssignmentPattern":
      return _provePattern({ node: node.left, state, root }) &&
        _proveRuntimeNode({ node: node.right, state, root });
    case "RestElement":
      return _provePattern({ node: node.argument, state, root });
    case "ArrayPattern":
      return node.elements.every((element) => {
        return element === null ||
          _provePattern({ node: element, state, root });
      });
    case "ObjectPattern":
      return node.properties.every(property => {
        if (property.type === "RestElement") {
          return _provePattern({ node: property, state, root });
        }
        const name = getModulePropertyName(property);
        return name !== undefined && !REFLECTIVE_NAMES.has(name) &&
          _provePattern({ node: property.value, state, root });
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
    state, identifier: target, root,
  });
  if (definition?.type !== "Parameter" && !(definition?.type === "Variable" && definition.parent.kind === "let")) {
    return false;
  }
  const variable = findVariableFromIdentifier(state.sourceCode, target);
  return state.sourceCode.getScope(target).variableScope ===
    variable.scope.variableScope;
}

function _proveRuntimeIdentifier({ node, state, root }) {
  const definition = _getInvocationDefinition({
    state, identifier: node, root,
  });
  // A captured function can be called through a proven direct binding.
  // Reading arbitrary properties or passing that function as runtime data
  // could depend on mutable properties attached outside this function.
  return (
    definition?.type === "Parameter" ||
    (definition?.type === "Variable" && definition.node.range[1] <= node.range[0]) ||
    _proveValue({ node, state, root }) === "primitive"
  );
}

function _proveStatement({ node, state, root }) {
  const prove = (child) => {
    return _proveRuntimeNode({ node: child, state, root });
  };
  switch (node.type) {
    case "BlockStatement":
      return node.body.every(prove);
    case "ReturnStatement":
      return node.argument === null || prove(node.argument);
    case "ExpressionStatement":
      return prove(node.expression);
    case "VariableDeclaration":
      return ["const", "let"].includes(node.kind) && node.declarations.every(entry => {
        return _provePattern({ node: entry.id, state, root }) &&
          entry.init && prove(entry.init);
      });
    case "IfStatement":
      return prove(node.test) && prove(node.consequent) &&
        (node.alternate === null || prove(node.alternate));
    default:
      return false;
  }
}

function _proveOperator({ node, state, root }) {
  const prove = (child) => {
    return _proveRuntimeNode({ node: child, state, root });
  };
  switch (node.type) {
    case "ConditionalExpression":
      return prove(node.test) && prove(node.consequent) &&
        prove(node.alternate);
    case "BinaryExpression":
      return !["in", "instanceof"].includes(node.operator) && prove(node.left) && prove(node.right);
    case "LogicalExpression":
      return prove(node.left) && prove(node.right);
    case "UnaryExpression":
      return node.operator !== "delete" && prove(node.argument);
    case "AwaitExpression":
      return prove(node.argument);
    case "AssignmentExpression":
    case "UpdateExpression": {
      const target = node.type === "AssignmentExpression"
        ? node.left
        : node.argument;
      return _isInvocationWrite({ state, target, root }) &&
        (node.type === "UpdateExpression" || prove(node.right));
    }
    default:
      return false;
  }
}

function _proveRuntimeNode({ node, state, root }) {
  node = unwrapModuleExpression(node);
  if (!node) {
    return false;
  }
  if (FUNCTION_TYPES.has(node.type)) {
    return _proveFunction({ node, state, root });
  }
  if (node.type.endsWith("Statement") || node.type === "VariableDeclaration") {
    return _proveStatement({ node, state, root });
  }
  const prove = (child) => {
    return _proveRuntimeNode({ node: child, state, root });
  };
  switch (node.type) {
    case "Literal":
      return _isPrimitiveModuleConstant(node);
    case "Identifier":
      return _proveRuntimeIdentifier({ node, state, root });
    case "TemplateLiteral":
      return node.expressions.every(prove);
    case "ArrayExpression":
      return node.elements.every((element) => {
        return element === null || prove(element);
      });
    case "ObjectExpression":
      return node.properties.every(property => {
        const name = getModulePropertyName(property);
        return name !== undefined && name !== "__proto__" && prove(property.value);
      });
    case "MemberExpression":
      return !node.optional && !node.computed && node.property.type === "Identifier" &&
        !REFLECTIVE_NAMES.has(node.property.name) && prove(node.object);
    case "CallExpression":
      return !node.optional && _proveValue({ node: node.callee, state, root }) === "function" && node.arguments.every(prove);
    default:
      // Unsupported syntax may observe external state or invoke unproved code.
      return _proveOperator({ node, state, root });
  }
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
  const { declarations } = _getBuilderReturn(unwrapModuleExpression(builder));
  return declarations.every((statement) => {
    return statement.declarations.every((entry) => {
      const variables = sourceCode.getDeclaredVariables(statement);
      const variable = variables.find((binding) => {
        return binding.identifiers.includes(entry.id);
      });
      return variable?.defs.length === 1 &&
        !variable.references.some((ref) => {
          return ref.isWrite() && !ref.init;
        }) &&
        _proveValue({ node: entry.init, state }) !== undefined;
    });
  }) && members.every((member) => {
    return _proveValue({ node: member.value, state }) !== undefined;
  });
}
