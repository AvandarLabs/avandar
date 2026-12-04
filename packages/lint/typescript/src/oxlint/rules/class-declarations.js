import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";
import { isErrorSubclass } from "./classHeritage.js";

const RULE_ID = "avlint-ts-041";
const FIRST_PARTY_SOURCE_PREFIXES = ["@/", "$/", "@avandar/"];

/**
 * Reads the identifier at the root of a superclass expression: the
 * identifier itself, or the object at the start of a non-computed member
 * chain such as `React.Component`.
 */
function _getSuperclassRoot(superClass) {
  if (superClass?.type === "Identifier") {
    return superClass;
  }
  return superClass?.type === "MemberExpression" && !superClass.computed
    ? _getSuperclassRoot(superClass.object)
    : undefined;
}

/** Resolves an identifier to the variable it refers to, if declared. */
function _resolveVariable(sourceCode, identifier) {
  let scope = sourceCode.getScope(identifier);
  while (scope) {
    const variable = scope.set.get(identifier.name);
    if (variable) {
      return variable;
    }
    scope = scope.upper;
  }
  return undefined;
}

/**
 * Tells whether an import source names a third-party package: a bare
 * specifier that is neither a relative or absolute path nor a first-party
 * alias such as `@/`, `$/` or `@avandar/`.
 */
function _isThirdPartySource(source) {
  return (
    typeof source === "string" &&
    !source.startsWith(".") &&
    !source.startsWith("/") &&
    !FIRST_PARTY_SOURCE_PREFIXES.some((prefix) => {
      return source.startsWith(prefix);
    })
  );
}

/**
 * Tells whether a class extends a binding imported from a third-party
 * package, resolved through the scope manager so a local binding that
 * shadows the import does not count.
 */
function _extendsThirdPartyImport(sourceCode, node) {
  const root = _getSuperclassRoot(node.superClass);
  const variable = root ? _resolveVariable(sourceCode, root) : undefined;
  const definition = variable?.defs.length === 1 ? variable.defs[0] : undefined;
  return (
    definition?.type === "ImportBinding" &&
    _isThirdPartySource(definition.parent.source.value)
  );
}

/**
 * Reports every class declaration and class expression, except Error
 * subclasses and classes that extend a binding imported from a third-party
 * package, such as React's `Component` or CodeMirror's `WidgetType`.
 */
export const classDeclarations = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: RULE_ID,
      documentationPath:
        "https://github.com/AvandarLabs/avandar/blob/develop/packages/lint/docs/rules/class-declarations.md",
    }),
    type: "suggestion",
    schema: [],
    messages: {
      classDeclaration: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement: "Use functions and plain objects instead of classes",
        fact: "This class neither extends an Error nor a class imported from a third-party package",
        objective:
          "Rewrite it with functions and plain objects, or keep it with a reasoned disable when a real constraint needs a class",
        rulePagePath: "packages/lint/docs/rules/class-declarations.md",
      }),
    },
  },
  createOnce: (context) => {
    const check = (node) => {
      if (
        !isErrorSubclass(node) &&
        !_extendsThirdPartyImport(context.sourceCode, node)
      ) {
        context.report({ node, messageId: "classDeclaration" });
      }
    };
    return { ClassDeclaration: check, ClassExpression: check };
  },
};
