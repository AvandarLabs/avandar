import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";

const RULE_ID = "avlint-common-008";
const DENIED_NAMES = new Set(["next", "prev", "val", "n", "matrix"]);

/**
 * Tells whether a definition also declares a key read through an object
 * rather than a standalone binding: an enum member, read as
 * `Direction.next`, or a parameter property such as
 * `constructor(private prev: number)`, which also declares a class property.
 */
function _isKeyDefinition(definition) {
  const parent = definition.name.parent;
  return (
    definition.type === "TSEnumMemberName" ||
    parent?.type === "TSParameterProperty" ||
    (parent?.type === "AssignmentPattern" &&
      parent.parent?.type === "TSParameterProperty")
  );
}

/**
 * Lists the declaring identifier of every variable the scope manager
 * records with a denied name, once per identifier. A class declaration
 * defines its name in both the enclosing scope and its own scope, so both
 * variables share one identifier.
 */
function _findDeniedBindings(scopeManager) {
  const identifiers = new Set();
  scopeManager.scopes.forEach((scope) => {
    scope.variables.forEach((variable) => {
      const [definition] = variable.defs;
      const identifier = definition?.name;
      if (
        DENIED_NAMES.has(variable.name) &&
        identifier?.type === "Identifier" &&
        !_isKeyDefinition(definition)
      ) {
        identifiers.add(identifier);
      }
    });
  });
  return [...identifiers];
}

/**
 * Reports bindings named exactly `next`, `prev`, `val`, `n` or `matrix`:
 * variables, including each name a destructuring, rest or default pattern
 * binds, function and class names, parameters, catch parameters and import
 * local names. TypeScript type parameters, type aliases, interfaces, enums,
 * namespaces and the parameters of function and method signatures are
 * bindings too, so they are reported. Enum members and constructor parameter
 * properties also declare a key, so they are not. Object keys, type members,
 * member access, JSX attribute names, labels and export names are not
 * bindings, so they are never reported.
 */
export const identifierNames = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: RULE_ID,
      documentationPath:
        "https://github.com/AvandarLabs/avandar/blob/develop/packages/lint/docs/rules/identifier-names.md",
    }),
    type: "suggestion",
    schema: [],
    messages: {
      vagueName: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement: "Name each binding for the value it holds",
        fact: "`{{name}}` is a vague name",
        objective:
          "Rename it with a noun that says what it holds, such as nextPage or rowCount",
        rulePagePath: "packages/lint/docs/rules/identifier-names.md",
      }),
    },
  },
  /** Checks local and exported binding names. */
  createOnce: (context) => {
    return {
      "Program:exit": () => {
        _findDeniedBindings(context.sourceCode.scopeManager).forEach(
          (identifier) => {
            context.report({
              node: identifier,
              messageId: "vagueName",
              data: { name: identifier.name },
            });
          },
        );
      },
    };
  },
};
