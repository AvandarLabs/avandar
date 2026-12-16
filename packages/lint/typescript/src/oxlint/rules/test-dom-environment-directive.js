import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";

const DIRECTIVE = "// @vitest-environment happy-dom";
const ENVIRONMENT_PATTERN = /@(?:vitest|jest)-environment\s+[\w-]+/;
const TEST_FILE_PATTERN = /\.test\.[cm]?ts$/;
const OUT_OF_SCOPE_PATTERN =
  /(?:^|\/)(?:apps|packages|tests\/e2e|shared\/lib)\//;

/**
 * Globals that exist only in a browser DOM. Node globals that merely overlap
 * (`navigator`, `Event`, `location`) are deliberately absent so a node test
 * is never forced into a DOM environment.
 */
const DOM_GLOBAL_NAMES = new Set([
  "window",
  "document",
  "localStorage",
  "sessionStorage",
  "matchMedia",
  "getComputedStyle",
  "DOMParser",
  "MutationObserver",
  "ResizeObserver",
  "IntersectionObserver",
  "Element",
  "HTMLElement",
  "HTMLInputElement",
  "HTMLDivElement",
  "HTMLButtonElement",
  "HTMLAnchorElement",
  "HTMLImageElement",
  "HTMLTextAreaElement",
  "HTMLSelectElement",
]);

function _isInScope(filename) {
  const path = filename.replaceAll("\\", "/");
  return TEST_FILE_PATTERN.test(path) && !OUT_OF_SCOPE_PATTERN.test(path);
}

/**
 * A DOM global is either unresolved or resolved to a configured global
 * variable that has no declaration in the file.
 */
function _isDomUsage(reference) {
  const parent = reference.identifier.parent;
  return (
    reference.isRead() &&
    (!reference.resolved || reference.resolved.defs.length === 0) &&
    DOM_GLOBAL_NAMES.has(reference.identifier.name) &&
    !(parent.type === "UnaryExpression" && parent.operator === "typeof")
  );
}

/**
 * Reports a frontend `.ts` unit test that reads a browser-only global without
 * a Vitest environment directive. `.ts` tests default to the node
 * environment, so the missing directive crashes the test. The fix inserts
 * `// @vitest-environment happy-dom` as the first line of the file.
 */
export const testDomEnvironmentDirective = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: "avlint-ts-059",
      documentationPath:
        "https://github.com/AvandarLabs/avandar/blob/develop/packages/lint/docs/rules/test-dom-environment-directive.md",
    }),
    type: "problem",
    fixable: "code",
    schema: [],
    messages: {
      directive:
        "avlint-ts-059: This .ts test uses `{{name}}`. Add `" +
        DIRECTIVE +
        "` as the first line.",
    },
  },
  /** Checks frontend tests that use DOM globals. */
  createOnce: (context) => {
    return {
      "Program:exit": () => {
        const sourceCode = context.sourceCode;
        if (
          !_isInScope(context.filename) ||
          ENVIRONMENT_PATTERN.test(sourceCode.text)
        ) {
          return;
        }
        const usage = sourceCode.scopeManager.scopes
          .flatMap((scope) => {
            return scope.references;
          })
          .find(_isDomUsage);
        if (!usage) {
          return;
        }
        context.report({
          node: usage.identifier,
          messageId: "directive",
          data: { name: usage.identifier.name },
          fix: (fixer) => {
            return fixer.insertTextBeforeRange([0, 0], `${DIRECTIVE}\n`);
          },
        });
      },
    };
  },
};
