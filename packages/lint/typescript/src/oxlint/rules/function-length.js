import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";
import eslintPlugin from "oxlint-plugin-eslint";

const RULE_ID = "avlint-common-006";
const MAX_LINES = 45;
const CORE_RULE = eslintPlugin.rules["max-lines-per-function"];
const CORE_OPTIONS = {
  max: MAX_LINES,
  skipBlankLines: true,
  skipComments: true,
  IIFEs: true,
};
const TEST_CALL_ROOTS = new Set([
  "describe",
  "suite",
  "context",
  "it",
  "test",
  "bench",
  "beforeEach",
  "afterEach",
  "beforeAll",
  "afterAll",
]);
const TEST_CALL_MODIFIERS = new Set([
  "each",
  "only",
  "skip",
  "todo",
  "concurrent",
  "sequential",
  "serial",
  "parallel",
  "fails",
  "runIf",
  "skipIf",
  "for",
  "describe",
  "step",
  "fixme",
  "extend",
  "beforeEach",
  "afterEach",
  "beforeAll",
  "afterAll",
]);

function _isTestCallModifier(memberExpression) {
  const property = memberExpression.property;
  return (
    !memberExpression.computed &&
    property.type === "Identifier" &&
    TEST_CALL_MODIFIERS.has(property.name)
  );
}

/**
 * Walks a callee through test-framework modifier, call and tagged-template
 * chains, so `describe.each(rows)` and `it.each\`...\`` resolve to their
 * root name. Any other member access, such as `context.route`, resolves to
 * nothing.
 */
function _getRootIdentifierName(callee) {
  switch (callee?.type) {
    case "Identifier":
      return callee.name;
    case "MemberExpression":
      return _isTestCallModifier(callee)
        ? _getRootIdentifierName(callee.object)
        : undefined;
    case "CallExpression":
      return _getRootIdentifierName(callee.callee);
    case "TaggedTemplateExpression":
      return _getRootIdentifierName(callee.tag);
    default:
      return undefined;
  }
}

function _isTestCallback(node) {
  const parent = node.parent;
  return (
    parent?.type === "CallExpression" &&
    parent.arguments.includes(node) &&
    TEST_CALL_ROOTS.has(_getRootIdentifierName(parent.callee))
  );
}

/**
 * Hands the core rule this rule's fixed options, and drops its reports for
 * functions passed directly to a test-framework call.
 */
function _createCoreContext(context) {
  return new Proxy(
    {},
    {
      get(_target, property) {
        if (property === "options") {
          return [CORE_OPTIONS];
        }
        if (property === "report") {
          return (descriptor) => {
            if (!_isTestCallback(descriptor.node)) {
              context.report({ ...descriptor, messageId: "tooLong" });
            }
          };
        }
        const value = Reflect.get(context, property, context);
        return typeof value === "function" ? value.bind(context) : value;
      },
    },
  );
}

/**
 * Reports functions longer than 45 lines, not counting blank lines and
 * comment-only lines. Callbacks passed directly to `describe`, `suite`,
 * `context`, `it`, `test`, `bench` or a setup or teardown hook, including
 * chained forms such as `describe.each(rows)(...)`, are not reported.
 */
export const functionLength = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: RULE_ID,
      documentationPath:
        "https://github.com/AvandarLabs/avandar/blob/develop/packages/lint/docs/rules/function-length.md",
    }),
    type: "suggestion",
    schema: [],
    messages: {
      tooLong: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement: `Keep each function at ${MAX_LINES} lines or fewer, not counting blank and comment lines`,
        fact: "{{name}} has {{lineCount}} lines",
        objective: "Split it into helpers that each do one step",
        rulePagePath: "packages/lint/docs/rules/function-length.md",
      }),
    },
  },
  /** Runs the function length check with Avandar diagnostics. */
  createOnce: (context) => {
    let coreListeners = {};
    return {
      before: () => {
        coreListeners = CORE_RULE.create(_createCoreContext(context));
      },
      FunctionDeclaration: (node) => {
        coreListeners.FunctionDeclaration(node);
      },
      FunctionExpression: (node) => {
        coreListeners.FunctionExpression(node);
      },
      ArrowFunctionExpression: (node) => {
        coreListeners.ArrowFunctionExpression(node);
      },
    };
  },
};
