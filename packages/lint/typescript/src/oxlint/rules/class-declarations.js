import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";
import { isErrorSubclass } from "./classHeritage.js";
import { findVariableFromIdentifier } from "./scopeLookup.js";

const RULE_ID = "avlint-ts-041";
const DEFAULT_FIRST_PARTY_SOURCES = ["@/", "$/", "@avandar/"];
const DECLARATION_FILE_PATTERN = /\.d\.[cm]?ts$/;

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

/**
 * Tells whether an import source matches a first-party entry. An entry
 * ending in `/` matches sources that start with it, or the entry without its
 * slash. Any other entry matches itself or its subpaths, so `@ui` matches
 * `@ui` and `@ui/x` but not `@uiw/react-codemirror`.
 */
function _matchesFirstPartySource(source, entry) {
  const prefix = entry.endsWith("/") ? entry : `${entry}/`;
  return source === entry.replace(/\/$/, "") || source.startsWith(prefix);
}

/**
 * Tells whether an import source names a third-party package: a bare
 * specifier that is neither a relative or absolute path nor a configured
 * first-party source.
 */
function _isThirdPartySource(source, firstPartySources) {
  return (
    typeof source === "string" &&
    !source.startsWith(".") &&
    !source.startsWith("/") &&
    !firstPartySources.some((entry) => {
      return _matchesFirstPartySource(source, entry);
    })
  );
}

/**
 * Tells whether a class extends a binding an `import` declaration brings in
 * from a third-party package, resolved through the scope manager so a local
 * binding that shadows the import does not count.
 */
function _extendsThirdPartyImport(context, node) {
  const root = _getSuperclassRoot(node.superClass);
  const variable = root
    ? findVariableFromIdentifier(context.sourceCode, root)
    : undefined;
  const definition = variable?.defs.length === 1 ? variable.defs[0] : undefined;
  const firstPartySources =
    context.options[0]?.firstPartySources ?? DEFAULT_FIRST_PARTY_SOURCES;
  return (
    definition?.type === "ImportBinding" &&
    definition.parent?.type === "ImportDeclaration" &&
    _isThirdPartySource(definition.parent.source.value, firstPartySources)
  );
}

/**
 * Tells whether a class is ambient: declared with `declare`, written in a
 * declaration file, or nested in a `declare module` or `declare global`
 * block.
 */
function _isAmbientClass(context, node) {
  if (node.declare || DECLARATION_FILE_PATTERN.test(context.filename)) {
    return true;
  }
  let ancestor = node.parent;
  while (ancestor) {
    if (ancestor.type === "TSModuleDeclaration" && ancestor.declare) {
      return true;
    }
    ancestor = ancestor.parent;
  }
  return false;
}

/**
 * Reports every class declaration and class expression, except ambient
 * classes, Error subclasses and classes that extend a binding imported from
 * a third-party package, such as React's `Component` or CodeMirror's
 * `WidgetType`. The `firstPartySources` option lists the import sources,
 * such as path aliases, that are not third-party packages.
 */
export const classDeclarations = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: RULE_ID,
      documentationPath:
        "https://github.com/AvandarLabs/avandar/blob/develop/packages/lint/docs/rules/class-declarations.md",
    }),
    type: "suggestion",
    schema: [
      {
        type: "object",
        properties: {
          firstPartySources: {
            type: "array",
            items: { type: "string", minLength: 1 },
            uniqueItems: true,
          },
        },
        additionalProperties: false,
      },
    ],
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
        !_isAmbientClass(context, node) &&
        !isErrorSubclass(node) &&
        !_extendsThirdPartyImport(context, node)
      ) {
        context.report({ node, messageId: "classDeclaration" });
      }
    };
    return { ClassDeclaration: check, ClassExpression: check };
  },
};
