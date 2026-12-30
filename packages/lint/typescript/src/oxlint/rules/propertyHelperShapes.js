const READ_METHODS = new Set(["map", "flatMap"]);
const TEST_METHODS = new Set([
  "filter",
  "find",
  "findIndex",
  "findLast",
  "findLastIndex",
  "some",
  "every",
]);
const HELPER_SUFFIXES = new Map([
  ["===", "Eq"],
  ["!==", "NotEq"],
  [">", "Gt"],
  [">=", "Gte"],
  ["<", "Lt"],
  ["<=", "Lte"],
]);
const FLIPPED_OPERATORS = new Map([
  [">", "<"],
  [">=", "<="],
  ["<", ">"],
  ["<=", ">="],
]);
const EQUALITY_OPERATORS = new Set(["===", "!=="]);

// `length` reads better inline, and `__proto__` is not an ordinary property.
const EXCLUDED_KEYS = new Set(["length", "__proto__"]);

/**
 * Reads the name a parameter binds and the property path that leads to it:
 * `row` binds the whole item, and `{ user: { id } }` binds `user.id`.
 * Annotations, defaults, rest elements, computed keys and patterns with more
 * than one property have no such path.
 */
function _getBindingFromPattern(pattern) {
  if (pattern.typeAnnotation || pattern.optional) {
    return undefined;
  }
  if (pattern.type === "Identifier") {
    return { name: pattern.name, path: [] };
  }
  const property =
    pattern.type === "ObjectPattern" && pattern.properties.length === 1
      ? pattern.properties[0]
      : undefined;
  if (
    property?.type !== "Property" ||
    property.computed ||
    property.key.type !== "Identifier"
  ) {
    return undefined;
  }
  const inner = _getBindingFromPattern(property.value);
  return inner && { ...inner, path: [property.key.name, ...inner.path] };
}

/** Returns the expression a plain callback returns, if it has that shape. */
function _getReturnedExpression(callback) {
  if (
    !["ArrowFunctionExpression", "FunctionExpression"].includes(
      callback?.type,
    ) ||
    callback.id ||
    callback.async ||
    callback.generator ||
    callback.returnType ||
    callback.typeParameters ||
    callback.params.length !== 1
  ) {
    return undefined;
  }
  if (callback.body.type !== "BlockStatement") {
    return callback.body;
  }
  const [statement, ...others] = callback.body.body;
  return !others.length && statement?.type === "ReturnStatement"
    ? (statement.argument ?? undefined)
    : undefined;
}

/** Returns the keys read from `binding`, or `undefined` for anything else. */
function _getPathFromExpression({ expression, binding }) {
  if (expression.type === "Identifier") {
    return expression.name === binding.name ? binding.path : undefined;
  }
  if (
    expression.type !== "MemberExpression" ||
    expression.computed ||
    expression.property.type !== "Identifier"
  ) {
    return undefined;
  }
  const path = _getPathFromExpression({
    expression: expression.object,
    binding,
  });
  return path && [...path, expression.property.name];
}

function _getComparison({ expression, binding }) {
  if (
    expression.type !== "BinaryExpression" ||
    !HELPER_SUFFIXES.has(expression.operator)
  ) {
    return undefined;
  }
  const { left, right, operator } = expression;
  const leftPath = _getPathFromExpression({ expression: left, binding });
  if (leftPath) {
    return { path: leftPath, operator, operand: right };
  }
  const path = _getPathFromExpression({ expression: right, binding });
  return (
    path && {
      path,
      operator: FLIPPED_OPERATORS.get(operator) ?? operator,
      operand: left,
    }
  );
}

function _getReadShape({ expression, binding }) {
  const path = _getPathFromExpression({ expression, binding });
  // A dotted `prop` throws when a key is missing, where inline code would
  // return `undefined`.
  return path?.length === 1 ? { helper: "prop", path } : undefined;
}

function _getTestShape({ expression, binding }) {
  const comparison = _getComparison({ expression, binding });
  // A dotted `propEq` throws when a key is missing. Dotted ordering is
  // reported without an automatic fix because missing-key rejection depends
  // on `noUncheckedIndexedAccess` and non-`any` types.
  if (
    !comparison ||
    (comparison.path.length > 1 && EQUALITY_OPERATORS.has(comparison.operator))
  ) {
    return undefined;
  }
  const { path, operator, operand } = comparison;
  const subject = path.length ? "prop" : "val";
  return {
    helper: `${subject}${HELPER_SUFFIXES.get(operator)}`,
    path,
    operand,
  };
}

/**
 * Describes the utility helper that says the same as an array method's inline
 * callback: its name, the property path it takes and the node it compares
 * against. Returns `undefined` when no helper matches the callback's shape.
 *
 * Used by `propertyHelperCallbacks`, which still has to check that `operand`
 * is safe to evaluate once, before the array method runs.
 */
export function getPropertyHelperShapeFromCall(call) {
  const { callee } = call;
  const [callback] = call.arguments;
  const expression = _getReturnedExpression(callback);
  if (
    !expression ||
    call.arguments.length !== 1 ||
    callee.type !== "MemberExpression" ||
    callee.computed ||
    callee.property.type !== "Identifier"
  ) {
    return undefined;
  }
  const binding = _getBindingFromPattern(callback.params[0]);
  const method = callee.property.name;
  if (!binding) {
    return undefined;
  }
  const shape = READ_METHODS.has(method)
    ? _getReadShape({ expression, binding })
    : TEST_METHODS.has(method) && _getTestShape({ expression, binding });
  return shape &&
    !shape.path.some((key) => {
      return EXCLUDED_KEYS.has(key);
    })
    ? { ...shape, callback, method }
    : undefined;
}
