import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";

const RULE_ID = "avlint-common-009";
const LOOP_KINDS = {
  ForOfStatement: "`for...of`",
  ForInStatement: "`for...in`",
  ForStatement: "index `for`",
};
const FUNCTION_TYPES = new Set([
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
]);

function _isLiteral(node, raw) {
  return node?.type === "Literal" && node.raw === raw;
}

function _isIdentifierNamed(node, name) {
  return node?.type === "Identifier" && node.name === name;
}

/** Reads the index name of a `let i = 0`-style single-declarator init. */
function _getZeroInitName(init) {
  const declarator =
    init?.type === "VariableDeclaration" && init.declarations.length === 1
      ? init.declarations[0]
      : undefined;
  return declarator?.id.type === "Identifier" &&
    _isLiteral(declarator.init, "0")
    ? declarator.id.name
    : undefined;
}

/** Matches exactly `index < <expression>.length`. */
function _isLengthTest(test, name) {
  return (
    test?.type === "BinaryExpression" &&
    test.operator === "<" &&
    _isIdentifierNamed(test.left, name) &&
    test.right.type === "MemberExpression" &&
    !test.right.computed &&
    !test.right.optional &&
    _isIdentifierNamed(test.right.property, "length")
  );
}

/** Matches `index++`, `++index` and `index += 1`. */
function _isUnitStep(update, name) {
  if (update?.type === "UpdateExpression") {
    return (
      update.operator === "++" && _isIdentifierNamed(update.argument, name)
    );
  }
  return (
    update?.type === "AssignmentExpression" &&
    update.operator === "+=" &&
    _isIdentifierNamed(update.left, name) &&
    _isLiteral(update.right, "1")
  );
}

/**
 * Returns the index name of a plain zero-based, unit-step `for` walk over a
 * `.length`, or `undefined` for any other `for` shape.
 */
function _getIndexWalkName(loop) {
  const name = _getZeroInitName(loop.init);
  return name &&
    _isLengthTest(loop.test, name) &&
    _isUnitStep(loop.update, name)
    ? name
    : undefined;
}

/**
 * Visits each loop that encloses `node` within the same function, passing
 * the loop and the child of the loop that holds `node`.
 */
function _forEachEnclosingLoop(node, visit) {
  let child = node;
  let ancestor = node.parent;
  while (ancestor && !FUNCTION_TYPES.has(ancestor.type)) {
    if (ancestor.type in LOOP_KINDS) {
      visit(ancestor, child);
    }
    child = ancestor;
    ancestor = ancestor.parent;
  }
}

/** Tells whether the loop's `child` runs on every pass: body, test, update. */
function _runsEveryPass(loop, child) {
  return (
    child === loop.body ||
    (loop.type === "ForStatement" &&
      (child === loop.test || child === loop.update))
  );
}

/**
 * Collects the plain names an assignment target, update argument or pattern
 * writes, looking through TypeScript `as`, `satisfies`, `!` and `<T>`
 * wrappers.
 */
function _getPatternIdentifiers(pattern) {
  switch (pattern?.type) {
    case "Identifier":
      return [pattern];
    case "ArrayPattern":
      return pattern.elements.flatMap(_getPatternIdentifiers);
    case "ObjectPattern":
      return pattern.properties.flatMap((property) => {
        return _getPatternIdentifiers(
          property.type === "RestElement" ? property.argument : property.value,
        );
      });
    case "AssignmentPattern":
      return _getPatternIdentifiers(pattern.left);
    case "RestElement":
      return _getPatternIdentifiers(pattern.argument);
    case "TSAsExpression":
    case "TSSatisfiesExpression":
    case "TSNonNullExpression":
    case "TSTypeAssertion":
      return _getPatternIdentifiers(pattern.expression);
    default:
      return [];
  }
}

/** Resolves an identifier to the variable it refers to, if declared. */
function _resolveVariable(sourceCode, identifier) {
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

/**
 * Tells whether `identifier` writes the index variable declared by the
 * index walk `loop`, rather than a binding that shadows it.
 */
function _writesLoopIndex(sourceCode, loop, identifier) {
  if (_getIndexWalkName(loop) !== identifier.name) {
    return false;
  }
  const [indexVariable] = sourceCode.getDeclaredVariables(
    loop.init.declarations[0],
  );
  return _resolveVariable(sourceCode, identifier) === indexVariable;
}

/**
 * Builds listeners that add a loop to `exemptLoops` when, outside nested
 * functions, an `await`, `yield` or `await using` runs on every pass, or its
 * body writes its walk index. They run before the loop's exit listener.
 */
function _createExemptionListeners(context, exemptLoops) {
  const markEveryPass = (node) => {
    _forEachEnclosingLoop(node, (loop, child) => {
      if (_runsEveryPass(loop, child)) {
        exemptLoops.add(loop);
      }
    });
  };
  const markIndexWrite = (node) => {
    const identifiers = _getPatternIdentifiers(
      node.type === "UpdateExpression" ? node.argument : node.left,
    );
    if (identifiers.length === 0) {
      return;
    }
    _forEachEnclosingLoop(node, (loop, child) => {
      if (
        child === loop.body &&
        loop.type === "ForStatement" &&
        identifiers.some((identifier) => {
          return _writesLoopIndex(context.sourceCode, loop, identifier);
        })
      ) {
        exemptLoops.add(loop);
      }
    });
  };
  return {
    AwaitExpression: markEveryPass,
    YieldExpression: markEveryPass,
    'VariableDeclaration[kind="await using"]': markEveryPass,
    AssignmentExpression: markIndexWrite,
    UpdateExpression: markIndexWrite,
  };
}

/**
 * Reports `for...of`, `for...in` and plain zero-based, unit-step index `for`
 * loops over a `.length`. A loop is not reported when an `await`, `yield` or
 * `await using` declaration runs on every pass, outside nested functions: in
 * its body, or in a `for` loop's test or update. One that runs once, in a
 * `for...of` or `for...in` right-hand side or a `for` loop's init, does not
 * exempt the loop. `for await` and `for (await using ...)` loops, `while`
 * and `do` loops, other `for` shapes, and index walks whose body writes the
 * index variable itself are not reported either.
 */
export const collectionLoops = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: RULE_ID,
      documentationPath:
        "https://github.com/AvandarLabs/avandar/blob/develop/packages/lint/docs/rules/imperative-syntax.md",
    }),
    type: "suggestion",
    schema: [],
    messages: {
      collectionLoop: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement:
          "Iterate collections with array methods such as `map`, `filter` and `reduce`",
        fact: "This {{kind}} loop walks a collection",
        objective:
          "Rewrite it with an array method, or keep it with a reasoned disable when it needs early exit, sparse-array or mid-loop-mutation semantics",
        rulePagePath: "packages/lint/docs/rules/imperative-syntax.md",
      }),
    },
  },
  createOnce: (context) => {
    const exemptLoops = new Set();
    const reportUnlessExempt = (node) => {
      if (!exemptLoops.has(node)) {
        context.report({
          node,
          messageId: "collectionLoop",
          data: { kind: LOOP_KINDS[node.type] },
        });
      }
    };
    return {
      before: () => {
        exemptLoops.clear();
      },
      ..._createExemptionListeners(context, exemptLoops),
      "ForOfStatement:exit": (node) => {
        if (!node.await && node.left.kind !== "await using") {
          reportUnlessExempt(node);
        }
      },
      "ForInStatement:exit": reportUnlessExempt,
      "ForStatement:exit": (node) => {
        if (_getIndexWalkName(node)) {
          reportUnlessExempt(node);
        }
      },
    };
  },
};
