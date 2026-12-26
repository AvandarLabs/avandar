import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";

const RULE_ID = "avlint-ts-021";
const HANDLER_NAME_PATTERN = /^_*handle[A-Z]/;
const FUNCTION_DECLARATION_TYPES = new Set([
  "FunctionDeclaration",
  "TSDeclareFunction",
]);

/**
 * Tells whether a scope-manager definition comes from a variable declarator,
 * including each name a destructuring pattern binds, or from a function
 * declaration. Function expression and class names, parameters, catch
 * parameters and imports are other definition kinds.
 */
function _isDeclaredHandler(definition) {
  return (
    definition.type === "Variable" ||
    (definition.type === "FunctionName" &&
      FUNCTION_DECLARATION_TYPES.has(definition.node.type))
  );
}

/**
 * Reports variable declarators and function declarations whose own binding
 * name starts with `handle` followed by an uppercase letter, after any
 * leading underscores, such as `const handleClick = ...`,
 * `function _handleSubmit() {}` or `const { handleClick } = props`, once per
 * binding at its first definition, so overload signatures report once.
 * Object keys, class members, JSX attribute names, type members, member
 * access, parameters and imports keep the name a library or caller chose, so
 * they are not reported.
 */
export const handlerNames = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: RULE_ID,
      documentationPath:
        "https://github.com/AvandarLabs/avandar/blob/develop/packages/lint/docs/rules/handler-names.md",
    }),
    type: "suggestion",
    schema: [],
    messages: {
      handlerName: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement: "Name event handlers with an on prefix, not handle",
        fact: "`{{name}}` starts with handle",
        objective:
          "Rename it to start with on, such as onClick for handleClick",
        rulePagePath: "packages/lint/docs/rules/handler-names.md",
      }),
    },
  },
  /** Checks names of declarations used as event handlers. */
  createOnce: (context) => {
    const check = (node) => {
      context.sourceCode.getDeclaredVariables(node).forEach((variable) => {
        const [definition] = variable.defs;
        if (
          HANDLER_NAME_PATTERN.test(variable.name) &&
          definition?.node === node &&
          _isDeclaredHandler(definition)
        ) {
          context.report({
            node: definition.name,
            messageId: "handlerName",
            data: { name: variable.name },
          });
        }
      });
    };
    return {
      VariableDeclarator: check,
      FunctionDeclaration: check,
      TSDeclareFunction: check,
    };
  },
};
