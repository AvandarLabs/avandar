import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";
import {
  FUNCTION_TYPES,
  getIndexWalkName,
  isIdentifierNamed,
  isLengthTest,
  isLiteral,
  isUnitStep,
} from "./loopShapes.js";
import { findVariableFromIdentifier } from "./scopeLookup.js";

const RULE_ID = "avlint-common-009";
const SEARCH_LOOP_TYPES = new Set(["ForOfStatement", "ForStatement"]);
const MUTATING_METHOD_NAMES = new Set(["push", "set", "add", "delete"]);
/** The method each returned value maps to, keyed by its returned kind. */
const METHODS = {
  item: "`find`",
  index: "`findIndex`",
  true: "`some`",
  false: "`every`",
  pair: "nested `findIndex` calls",
};

function _getStatements(node) {
  return node.type === "BlockStatement" ? node.body : [node];
}

/**
 * Returns the `return` of a loop body made of zero or more `const`
 * declarations followed by one `if` without `else` whose consequent is only
 * that `return`, or `undefined` for any other body.
 */
function _getGuardedReturn(body) {
  const statements = _getStatements(body);
  const guard = statements.at(-1);
  const isConstPrefix = statements.slice(0, -1).every((statement) => {
    return (
      statement.type === "VariableDeclaration" && statement.kind === "const"
    );
  });
  if (guard?.type !== "IfStatement" || guard.alternate || !isConstPrefix) {
    return undefined;
  }
  const consequent = _getStatements(guard.consequent);
  return consequent.length === 1 && consequent[0].type === "ReturnStatement"
    ? consequent[0]
    : undefined;
}

/** Tells whether `identifier` refers to the variable `declarator` declares. */
function _refersTo({ sourceCode, identifier, declarator }) {
  const [variable] = sourceCode.getDeclaredVariables(declarator);
  return (
    identifier?.type === "Identifier" &&
    variable !== undefined &&
    findVariableFromIdentifier(sourceCode, identifier) === variable
  );
}

/** Returns `item` when a `for...of` loop returns its own loop variable. */
function _getForOfReturnedKind({ sourceCode, loop, argument }) {
  const declarations = loop.left.declarations;
  return declarations.length === 1 &&
    declarations[0].id.type === "Identifier" &&
    _refersTo({ sourceCode, identifier: argument, declarator: declarations[0] })
    ? "item"
    : undefined;
}

/** Classifies an index walk return as the index or the walked element. */
function _getIndexWalkReturnedKind({ sourceCode, loop, argument }) {
  const [declarator] = loop.init.declarations;
  if (_refersTo({ sourceCode, identifier: argument, declarator })) {
    return "index";
  }
  return argument?.type === "MemberExpression" &&
    argument.computed &&
    !argument.optional &&
    _refersTo({ sourceCode, identifier: argument.property, declarator }) &&
    sourceCode.getText(argument.object) ===
      sourceCode.getText(loop.test.right.object)
    ? "item"
    : undefined;
}

/** Returns `item`, `index`, `true` or `false` for a matching return value. */
function _getReturnedKind({ sourceCode, loop, argument }) {
  if (isLiteral(argument, "true") || isLiteral(argument, "false")) {
    return argument.raw;
  }
  return loop.type === "ForOfStatement"
    ? _getForOfReturnedKind({ sourceCode, loop, argument })
    : _getIndexWalkReturnedKind({ sourceCode, loop, argument });
}

function _isUndefinedReturn(statement) {
  return (
    statement?.type === "ReturnStatement" &&
    (statement.argument === null ||
      isIdentifierNamed(statement.argument, "undefined"))
  );
}

/** Tells whether `statement` returns what a search that finds nothing gives. */
function _isNotFoundReturn({ kind, statement }) {
  if (kind === "item" || kind === "pair") {
    return _isUndefinedReturn(statement);
  }
  const argument =
    statement?.type === "ReturnStatement" ? statement.argument : undefined;
  if (kind === "index") {
    return (
      argument?.type === "UnaryExpression" &&
      argument.operator === "-" &&
      isLiteral(argument.argument, "1")
    );
  }
  return isLiteral(argument, kind === "true" ? "false" : "true");
}

/** Returns the statement right after `loop` in its block, if any. */
function _getStatementAfter(loop) {
  const block = loop.parent;
  return block?.type === "BlockStatement"
    ? block.body[block.body.indexOf(loop) + 1]
    : undefined;
}

/**
 * Returns the inner walk of an index walk whose body is only a unit-step
 * `for (let j = i + 1; j < X.length; j++)` walk, or `undefined`.
 */
function _getInnerPairWalk({ loop, outerName }) {
  const statements = _getStatements(loop.body);
  const inner = statements.length === 1 ? statements[0] : undefined;
  const declarations =
    inner?.type === "ForStatement" && inner.init?.type === "VariableDeclaration"
      ? inner.init.declarations
      : [];
  const start = declarations.length === 1 ? declarations[0].init : undefined;
  const innerName = declarations[0]?.id.name;
  return start?.type === "BinaryExpression" &&
    start.operator === "+" &&
    isIdentifierNamed(start.left, outerName) &&
    isLiteral(start.right, "1") &&
    isLengthTest(inner.test, innerName) &&
    isUnitStep(inner.update, innerName)
    ? inner
    : undefined;
}

/** Tells whether an index walk is a nested pair search returning `[i, j]`. */
function _isPairSearch({ sourceCode, loop }) {
  const outerName = getIndexWalkName(loop);
  const inner = outerName ? _getInnerPairWalk({ loop, outerName }) : undefined;
  const argument = inner ? _getGuardedReturn(inner.body)?.argument : undefined;
  return (
    argument?.type === "ArrayExpression" &&
    argument.elements.length === 2 &&
    _refersTo({
      sourceCode,
      identifier: argument.elements[0],
      declarator: loop.init.declarations[0],
    }) &&
    _refersTo({
      sourceCode,
      identifier: argument.elements[1],
      declarator: inner.init.declarations[0],
    })
  );
}

/** Returns the kind of search a loop body expresses, or `undefined`. */
function _getSearchKind({ sourceCode, loop }) {
  if (loop.type === "ForStatement" && _isPairSearch({ sourceCode, loop })) {
    return "pair";
  }
  const guardedReturn = _getGuardedReturn(loop.body);
  return guardedReturn
    ? _getReturnedKind({ sourceCode, loop, argument: guardedReturn.argument })
    : undefined;
}

/**
 * Tells whether `loop` is a `for...of` loop declaring its own binding, or a
 * plain index walk, the shapes this rule reads.
 */
function _isSearchLoopShape(loop) {
  return loop.type === "ForOfStatement"
    ? !loop.await &&
        loop.left.type === "VariableDeclaration" &&
        loop.left.kind !== "await using"
    : getIndexWalkName(loop) !== undefined;
}

/**
 * Adds every search-shaped loop enclosing `node` in the same function to
 * `unsafeLoops`. A node inside a `for` loop's init or update belongs to that
 * loop's own step, so it marks nothing.
 */
function _markEnclosingLoops({ node, unsafeLoops }) {
  let child = node;
  let ancestor = node.parent;
  while (ancestor && !FUNCTION_TYPES.has(ancestor.type)) {
    if (
      ancestor.type === "ForStatement" &&
      (child === ancestor.init || child === ancestor.update)
    ) {
      return;
    }
    if (SEARCH_LOOP_TYPES.has(ancestor.type)) {
      unsafeLoops.add(ancestor);
    }
    child = ancestor;
    ancestor = ancestor.parent;
  }
}

/**
 * Builds listeners that add a loop to `unsafeLoops` when it holds an
 * `await`, `yield`, assignment, update, `break`, `continue`, `delete`
 * operator or a call to a method named `push`, `set`, `add` or `delete`,
 * outside nested functions.
 * They run before the loop's exit listener.
 */
function _createHazardListeners(unsafeLoops) {
  const mark = (node) => {
    _markEnclosingLoops({ node, unsafeLoops });
  };
  return {
    AwaitExpression: mark,
    YieldExpression: mark,
    AssignmentExpression: mark,
    UpdateExpression: mark,
    BreakStatement: mark,
    ContinueStatement: mark,
    'UnaryExpression[operator="delete"]': mark,
    CallExpression: (node) => {
      const callee = node.callee;
      if (
        callee.type === "MemberExpression" &&
        !callee.computed &&
        MUTATING_METHOD_NAMES.has(callee.property.name)
      ) {
        mark(node);
      }
    },
  };
}

/** Names the loop's shape for the message. */
function _getLoopKind({ loop, searchKind }) {
  if (searchKind === "pair") {
    return "nested index `for`";
  }
  return loop.type === "ForOfStatement" ? "`for...of`" : "index `for`";
}

/**
 * Reports an early-exit `for...of` loop or plain zero-based, unit-step index
 * `for` walk that `find`, `findIndex`, `some` or `every` expresses: a body of
 * `const` declarations and one `if` returning the item, the index or a
 * boolean, followed by a `return` of the matching not-found value. It also
 * reports an index walk wrapping only an inner walk from `i + 1` that returns
 * `[i, j]`, followed by `return undefined`, which nested `findIndex` calls
 * express. A loop holding an `await`, `yield`, assignment, update, `break`,
 * `continue`, `delete` operator or a `push`, `set`, `add` or `delete` call,
 * outside nested functions, is not reported.
 */
export const earlyExitLoops = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: RULE_ID,
      documentationPath:
        "https://github.com/AvandarLabs/avandar/blob/develop/packages/lint/docs/rules/early-exit-loops.md",
    }),
    type: "suggestion",
    schema: [],
    messages: {
      earlyExitLoop: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement:
          "Write an early-exit search as `find`, `findIndex`, `some` or `every`",
        fact: "This {{kind}} loop returns at the first match, like {{method}}",
        objective: "Rewrite it with {{method}}",
        rulePagePath: "packages/lint/docs/rules/early-exit-loops.md",
      }),
    },
  },
  /** Checks loops whose bodies exit before iterating every value. */
  createOnce: (context) => {
    const unsafeLoops = new Set();
    const checkLoop = (loop) => {
      if (unsafeLoops.has(loop) || !_isSearchLoopShape(loop)) {
        return;
      }
      const searchKind = _getSearchKind({
        sourceCode: context.sourceCode,
        loop,
      });
      if (
        searchKind &&
        _isNotFoundReturn({
          kind: searchKind,
          statement: _getStatementAfter(loop),
        })
      ) {
        context.report({
          node: loop,
          messageId: "earlyExitLoop",
          data: {
            kind: _getLoopKind({ loop, searchKind }),
            method: METHODS[searchKind],
          },
        });
      }
    };
    return {
      before: () => {
        unsafeLoops.clear();
      },
      ..._createHazardListeners(unsafeLoops),
      "ForOfStatement:exit": checkLoop,
      "ForStatement:exit": checkLoop,
    };
  },
};
