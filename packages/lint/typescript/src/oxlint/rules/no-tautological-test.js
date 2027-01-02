import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";
import { findVariableFromIdentifier } from "./scopeLookup.js";
import { getValueImportFromIdentifier } from "./valueImports.js";

const RULE_ID = "avlint-common-010";
const RULE_PAGE_PATH = "packages/lint/docs/rules/no-tautological-test.md";

function _isPrimitiveLiteral(node) {
  if (node?.type !== "Literal" || node.regex || node.bigint) {
    return false;
  }
  return (
    node.value === null ||
    typeof node.value === "string" ||
    typeof node.value === "boolean" ||
    (typeof node.value === "number" && Number.isFinite(node.value))
  );
}

function _isSamePrimitiveConst({ sourceCode, left, right }) {
  if (left.type !== "Identifier" || right.type !== "Identifier") {
    return false;
  }
  const variable = findVariableFromIdentifier(sourceCode, left);
  if (
    !variable ||
    variable !== findVariableFromIdentifier(sourceCode, right) ||
    variable.defs.length !== 1
  ) {
    return false;
  }
  const definition = variable.defs[0];
  return (
    definition.type === "Variable" &&
    definition.parent.kind === "const" &&
    _isPrimitiveLiteral(definition.node.init) &&
    definition.node.range[1] < left.range[0] &&
    definition.node.range[1] < right.range[0] &&
    !variable.references.some((reference) => {
      return reference.isWrite() && !reference.init;
    })
  );
}

function _isInsideTest({ sourceCode, node }) {
  let current = node.parent;
  while (
    current &&
    ![
      "ArrowFunctionExpression",
      "FunctionExpression",
      "FunctionDeclaration",
    ].includes(current.type)
  ) {
    current = current.parent;
  }
  if (!current || current.type === "FunctionDeclaration") {
    return false;
  }
  const call = current.parent;
  if (
    call?.type !== "CallExpression" ||
    call.optional ||
    call.arguments[1] !== current ||
    call.callee.type !== "Identifier"
  ) {
    return false;
  }
  const binding = getValueImportFromIdentifier({
    sourceCode,
    identifier: call.callee,
  });
  return (
    binding?.source === "vitest" && ["it", "test"].includes(binding.imported)
  );
}

function _isTautologicalMatcher({ sourceCode, matcher, left, args }) {
  if (
    ["toBe", "toEqual", "toStrictEqual"].includes(matcher) &&
    args.length === 1
  ) {
    const right = args[0];
    return (
      (_isPrimitiveLiteral(left) &&
        _isPrimitiveLiteral(right) &&
        left.value === right.value) ||
      (matcher === "toBe" && _isSamePrimitiveConst({ sourceCode, left, right }))
    );
  }
  if (args.length === 0 && _isPrimitiveLiteral(left)) {
    return (
      (matcher === "toBeTruthy" && left.value === true) ||
      (matcher === "toBeFalsy" && left.value === false)
    );
  }
  return false;
}

function _reportTautology({ context, node }) {
  const member = node.callee;
  if (
    node.optional ||
    member.type !== "MemberExpression" ||
    member.computed ||
    member.optional ||
    member.property.type !== "Identifier"
  ) {
    return;
  }
  const expectation = member.object;
  if (
    expectation.type !== "CallExpression" ||
    expectation.optional ||
    expectation.arguments.length !== 1 ||
    expectation.callee.type !== "Identifier" ||
    !/^(?:expect|assert|_expect|_assert)/.test(expectation.callee.name)
  ) {
    return;
  }
  const binding = getValueImportFromIdentifier({
    sourceCode: context.sourceCode,
    identifier: expectation.callee,
  });
  if (
    binding?.source !== "vitest" ||
    binding.imported !== "expect" ||
    !_isInsideTest({ sourceCode: context.sourceCode, node })
  ) {
    return;
  }
  const isTautology = _isTautologicalMatcher({
    sourceCode: context.sourceCode,
    matcher: member.property.name,
    left: expectation.arguments[0],
    args: node.arguments,
  });
  if (isTautology) {
    context.report({ node: member.property, messageId: "tautology" });
  }
}

/** Reports Vitest assertions whose primitive result is predetermined. */
export const noTautologicalTest = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: RULE_ID,
      documentationPath: `https://github.com/AvandarLabs/avandar/blob/develop/${RULE_PAGE_PATH}`,
    }),
    type: "suggestion",
    schema: [],
    messages: {
      tautology: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement: "Test observable behavior",
        fact: "This Vitest assertion has a predetermined result",
        objective: "Assert a result that changes when the behavior breaks",
        rulePagePath: RULE_PAGE_PATH,
      }),
    },
  },
  /** Creates the visitor for predetermined Vitest assertion diagnostics. */
  createOnce: (context) => {
    return {
      CallExpression: (node) => {
        _reportTautology({ context, node });
      },
    };
  },
};
