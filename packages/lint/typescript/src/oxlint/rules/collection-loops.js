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

/** Returns the name an assignment or update writes, if it is a plain name. */
function _getWrittenName(node) {
  const target = node.type === "UpdateExpression" ? node.argument : node.left;
  return target.type === "Identifier" ? target.name : undefined;
}

/**
 * Builds listeners that add a loop to `exemptLoops` when it awaits anywhere
 * in it, yields in its body, or writes its walk index in its body, outside
 * nested functions. They run before the loop's exit listener.
 */
function _createExemptionListeners(exemptLoops) {
  const markIndexWrite = (node) => {
    const name = _getWrittenName(node);
    _forEachEnclosingLoop(node, (loop, child) => {
      if (
        name &&
        child === loop.body &&
        loop.type === "ForStatement" &&
        _getIndexWalkName(loop) === name
      ) {
        exemptLoops.add(loop);
      }
    });
  };
  return {
    AwaitExpression: (node) => {
      _forEachEnclosingLoop(node, (loop) => {
        exemptLoops.add(loop);
      });
    },
    YieldExpression: (node) => {
      _forEachEnclosingLoop(node, (loop, child) => {
        if (child === loop.body) {
          exemptLoops.add(loop);
        }
      });
    },
    AssignmentExpression: markIndexWrite,
    UpdateExpression: markIndexWrite,
  };
}

/**
 * Reports `for...of`, `for...in` and plain zero-based, unit-step index `for`
 * loops over a `.length`. Loops that `await` anywhere in them or `yield` in
 * their body, outside nested functions, are not reported, nor are
 * `for await`, `while` and `do` loops, other `for` shapes, and index walks
 * whose body writes the index.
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
      ..._createExemptionListeners(exemptLoops),
      "ForOfStatement:exit": (node) => {
        if (!node.await) {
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
