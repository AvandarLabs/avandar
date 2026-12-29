import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";
import {
  forEachEnclosingLoop,
  getIndexWalkName,
  getPatternIdentifiers,
  isIdentifierNamed,
  writesLoopIndex,
} from "./loopShapes.js";

const RULE_ID = "avlint-common-009";
const LOOP_KINDS = {
  WhileStatement: "`while`",
  DoWhileStatement: "`do...while`",
  ForStatement: "`for`",
};
const LOOP_TYPES = new Set(Object.keys(LOOP_KINDS));

/** Tells whether the loop's `child` runs on every pass: body, test, update. */
function _runsEveryPass({ loop, child }) {
  return (
    child === loop.body ||
    child === loop.test ||
    (loop.type === "ForStatement" && child === loop.update)
  );
}

/** Tells whether the loop's `child` bounds the walk: test or `for` init. */
function _boundsLoop({ loop, child }) {
  return (
    child === loop.test || (loop.type === "ForStatement" && child === loop.init)
  );
}

/**
 * Builds listeners that add a loop to `boundedLoops` when a non-computed
 * `.length` read sits in its test or `for` init, and to `exemptLoops` when an
 * `await`, `yield` or `await using` runs on every pass, both outside nested
 * functions. They run before the loop's exit listener.
 */
function _createLoopFactListeners({ boundedLoops, exemptLoops }) {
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
  return {
    AwaitExpression: markEveryPass,
    YieldExpression: markEveryPass,
    'VariableDeclaration[kind="await using"]': markEveryPass,
    MemberExpression: (node) => {
      if (node.computed || !isIdentifierNamed(node.property, "length")) {
        return;
      }
      forEachEnclosingLoop({
        node,
        loopTypes: LOOP_TYPES,
        visit: (loop, child) => {
          if (_boundsLoop({ loop, child })) {
            boundedLoops.add(loop);
          }
        },
      });
    },
  };
}

/**
 * Builds listeners that add a plain index walk to `indexWritingLoops` when its
 * body assigns or increments its own index, outside nested functions. Such a
 * walk skips or repeats elements, so `avandar/collection-loops` leaves it out.
 */
function _createIndexWriteListeners({ context, indexWritingLoops }) {
  const markIndexWrite = (node) => {
    const identifiers = getPatternIdentifiers(
      node.type === "UpdateExpression" ? node.argument : node.left,
    );
    forEachEnclosingLoop({
      node,
      loopTypes: LOOP_TYPES,
      visit: (loop, child) => {
        const writesIndex =
          child === loop.body &&
          loop.type === "ForStatement" &&
          identifiers.some((identifier) => {
            return writesLoopIndex({
              sourceCode: context.sourceCode,
              loop,
              identifier,
            });
          });
        if (writesIndex) {
          indexWritingLoops.add(loop);
        }
      },
    });
  };
  return {
    AssignmentExpression: markIndexWrite,
    UpdateExpression: markIndexWrite,
  };
}

/**
 * Reports `while`, `do...while` and `for` loops whose test, or `for` init,
 * reads a `.length`, so the loop walks a collection or a string: a reverse
 * walk, a stride, a queue drained by `while` or an index walk that skips
 * elements, for example. These are the loops `avandar/collection-loops`
 * leaves out, so its plain zero-based index walk is skipped unless its body
 * writes its own index. So is a loop where an `await`, `yield` or
 * `await using` runs on every pass, outside nested functions.
 */
export const requireImperativeReason = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: RULE_ID,
      documentationPath:
        "https://github.com/AvandarLabs/avandar/blob/develop/packages/lint/docs/rules/require-imperative-reason.md",
    }),
    type: "suggestion",
    schema: [],
    messages: {
      boundedLoop: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement:
          "Iterate collections with array methods, or give an imperative loop a reasoned disable",
        fact: "This {{kind}} loop is bounded by a `.length`, so it walks a collection",
        objective:
          "Rewrite it with an array method, or keep it with a reasoned disable that names the semantics it needs, such as a reverse walk, a stride or a queue that grows during the walk",
        rulePagePath: "packages/lint/docs/rules/require-imperative-reason.md",
      }),
    },
  },
  /** Registers visitors for loops bounded by a `.length`. */
  createOnce: (context) => {
    const boundedLoops = new Set();
    const exemptLoops = new Set();
    const indexWritingLoops = new Set();
    const reportBoundedLoop = (node) => {
      const isCollectionLoopsWalk =
        node.type === "ForStatement" &&
        getIndexWalkName(node) !== undefined &&
        !indexWritingLoops.has(node);
      if (
        boundedLoops.has(node) &&
        !exemptLoops.has(node) &&
        !isCollectionLoopsWalk
      ) {
        context.report({
          node,
          messageId: "boundedLoop",
          data: { kind: LOOP_KINDS[node.type] },
        });
      }
    };
    return {
      before: () => {
        boundedLoops.clear();
        exemptLoops.clear();
        indexWritingLoops.clear();
      },
      ..._createLoopFactListeners({ boundedLoops, exemptLoops }),
      ..._createIndexWriteListeners({ context, indexWritingLoops }),
      "WhileStatement:exit": reportBoundedLoop,
      "DoWhileStatement:exit": reportBoundedLoop,
      "ForStatement:exit": reportBoundedLoop,
    };
  },
};
