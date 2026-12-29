import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";
import {
  forEachEnclosingLoop,
  getIndexWalkName,
  getPatternIdentifiers,
  writesLoopIndex,
} from "./loopShapes.js";

const RULE_ID = "avlint-common-009";
const LOOP_KINDS = {
  ForOfStatement: "`for...of`",
  ForInStatement: "`for...in`",
  ForStatement: "index `for`",
};
const LOOP_TYPES = new Set(Object.keys(LOOP_KINDS));

/** Tells whether the loop's `child` runs on every pass: body, test, update. */
function _runsEveryPass({ loop, child }) {
  return (
    child === loop.body ||
    (loop.type === "ForStatement" &&
      (child === loop.test || child === loop.update))
  );
}

/**
 * Adds to `exemptLoops` each enclosing index walk whose own index the
 * assignment or update `node` writes in the loop body, outside nested
 * functions.
 */
function _markIndexWritingLoops({ context, node, exemptLoops }) {
  const identifiers = getPatternIdentifiers(
    node.type === "UpdateExpression" ? node.argument : node.left,
  );
  if (identifiers.length === 0) {
    return;
  }
  forEachEnclosingLoop({
    node,
    loopTypes: LOOP_TYPES,
    visit: (loop, child) => {
      if (
        child === loop.body &&
        loop.type === "ForStatement" &&
        identifiers.some((identifier) => {
          return writesLoopIndex({
            sourceCode: context.sourceCode,
            loop,
            identifier,
          });
        })
      ) {
        exemptLoops.add(loop);
      }
    },
  });
}

/**
 * Builds listeners that add a loop to `exemptLoops` when, outside nested
 * functions, an `await`, `yield` or `await using` runs on every pass, or its
 * body writes its walk index. They run before the loop's exit listener.
 */
function _createExemptionListeners({ context, exemptLoops }) {
  const markEveryPass = (node) => {
    forEachEnclosingLoop({
      node,
      loopTypes: LOOP_TYPES,
      visit: (loop, child) => {
        if (_runsEveryPass({ loop, child })) {
          exemptLoops.add(loop);
        }
      },
    });
  };
  const markIndexWrite = (node) => {
    _markIndexWritingLoops({ context, node, exemptLoops });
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
  /** Registers visitors for loops that traverse collections. */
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
      ..._createExemptionListeners({ context, exemptLoops }),
      "ForOfStatement:exit": (node) => {
        if (!node.await && node.left.kind !== "await using") {
          reportUnlessExempt(node);
        }
      },
      "ForInStatement:exit": reportUnlessExempt,
      "ForStatement:exit": (node) => {
        if (getIndexWalkName(node)) {
          reportUnlessExempt(node);
        }
      },
    };
  },
};
