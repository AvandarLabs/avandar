import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";

const RULE_ID = "avlint-ts-039";
const RULE_PAGE_PATH = "packages/lint/docs/rules/static-ui-styles.md";
const UTILITIES = new Set(
  "transition-colors text-neutral-600 space-x-2 w-full text-left shrink-0 font-medium leading-tight min-h-4 min-w-4 items-center justify-between gap-2 p-4 px-4 py-2 mt-2 bg-blue-500 text-white rounded-md".split(
    " ",
  ),
);

function _isStaticStyleObject(node) {
  if (node?.type !== "ObjectExpression" || node.properties.length === 0) {
    return false;
  }
  return node.properties.every((property) => {
    if (
      property.type !== "Property" ||
      property.computed ||
      property.kind !== "init" ||
      property.method ||
      property.shorthand ||
      !["Identifier", "Literal"].includes(property.key.type) ||
      (property.key.type === "Literal" &&
        typeof property.key.value !== "string")
    ) {
      return false;
    }
    const value = property.value;
    if (value.type === "ObjectExpression") {
      return _isStaticStyleObject(value);
    }
    if (value.type === "Literal") {
      return (
        typeof value.value === "string" ||
        (typeof value.value === "number" && Number.isFinite(value.value))
      );
    }
    if (value.type === "TemplateLiteral") {
      return value.expressions.length === 0;
    }
    return (
      value.type === "UnaryExpression" &&
      ["-", "+"].includes(value.operator) &&
      value.argument.type === "Literal" &&
      typeof value.argument.value === "number" &&
      Number.isFinite(value.argument.value)
    );
  });
}

function _getUtilityRanges({ sourceCode, value }) {
  const literal =
    value?.type === "JSXExpressionContainer" ? value.expression : value;
  if (
    !literal ||
    (!(literal.type === "Literal" && typeof literal.value === "string") &&
      !(literal.type === "TemplateLiteral" && literal.expressions.length === 0))
  ) {
    return [];
  }
  const raw = sourceCode.text.slice(literal.range[0] + 1, literal.range[1] - 1);
  if (raw.includes("\\") || raw.includes("&")) {
    return [];
  }
  return [...raw.matchAll(/[^\t\n\f\r ]+/g)]
    .filter((match) => {
      return UTILITIES.has(match[0].replace(/^(?:hover|focus|sm|md):/, ""));
    })
    .map((match) => {
      return [
        literal.range[0] + 1 + match.index,
        literal.range[0] + 1 + match.index + match[0].length,
      ];
    });
}

/** Reports static inline styles and recognized Tailwind utility classes. */
export const staticUiStyles = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: RULE_ID,
      documentationPath: `https://github.com/AvandarLabs/avandar/blob/develop/${RULE_PAGE_PATH}`,
    }),
    type: "suggestion",
    schema: [],
    messages: {
      style: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement: "Keep static styles in CSS Modules",
        fact: "This inline style object is entirely static",
        objective: "Move it to a CSS Module or an equivalent Mantine prop",
        rulePagePath: RULE_PAGE_PATH,
      }),
      utility: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement: "Avoid Tailwind utilities",
        fact: "This class token is a Tailwind utility",
        objective: "Replace it with an equivalent CSS Module or Mantine prop",
        rulePagePath: RULE_PAGE_PATH,
      }),
    },
  },
  /** Creates the visitor for static style and utility class diagnostics. */
  createOnce: (context) => {
    return {
      JSXAttribute: (node) => {
        if (node.name.type !== "JSXIdentifier") {
          return;
        }
        if (
          ["style", "styles"].includes(node.name.name) &&
          node.value?.type === "JSXExpressionContainer" &&
          _isStaticStyleObject(node.value.expression)
        ) {
          context.report({ node: node.name, messageId: "style" });
        }
        if (node.name.name !== "className") {
          return;
        }
        _getUtilityRanges({
          sourceCode: context.sourceCode,
          value: node.value,
        }).forEach(([start, end]) => {
          context.report({
            loc: {
              start: context.sourceCode.getLocFromIndex(start),
              end: context.sourceCode.getLocFromIndex(end),
            },
            messageId: "utility",
          });
        });
      },
    };
  },
};
