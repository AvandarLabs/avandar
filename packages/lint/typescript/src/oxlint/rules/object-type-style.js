import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";
import { isInAmbientContext } from "./ambientContext.js";

const RULE_ID = "avlint-ts-024";

/** Finds the interface declaration a node sits in, if any. */
function _findEnclosingInterface(node) {
  let ancestor = node.parent;
  while (ancestor && ancestor.type !== "TSInterfaceDeclaration") {
    ancestor = ancestor.parent;
  }
  return ancestor;
}

/**
 * Reads the rightmost name of an `implements` entry: `Store` for both
 * `implements Store` and `implements Contracts.Store`, whether the parser
 * gives a qualified name or a member expression.
 */
function _getHeritageName(expression) {
  if (expression?.type === "Identifier") {
    return expression.name;
  }
  if (expression?.type === "TSQualifiedName") {
    return expression.right.name;
  }
  return expression?.type === "MemberExpression" && !expression.computed
    ? expression.property.name
    : undefined;
}

/**
 * Reads the names a class's `implements` clause lists, such as `Store` in
 * `class Memory implements Store` or `class Memory implements Ns.Store`.
 */
function _getImplementedNames(node) {
  return (node.implements ?? [])
    .map((heritage) => {
      return _getHeritageName(heritage.expression);
    })
    .filter((name) => {
      return name !== undefined;
    });
}

/**
 * Reports every `interface` declaration so object types are declared with
 * `type`. It skips interfaces that only an interface can express: ambient
 * interfaces (in a declaration file, or in a `declare module`,
 * `declare global` or `declare namespace` block), interfaces that use the
 * polymorphic `this` type anywhere in their declaration, which a type
 * literal cannot, and interfaces a class in the same file names in its
 * `implements` clause, matched by the rightmost name of each entry.
 */
export const objectTypeStyle = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: RULE_ID,
      documentationPath:
        "https://github.com/AvandarLabs/avandar/blob/develop/packages/lint/docs/rules/object-type-style.md",
    }),
    type: "suggestion",
    schema: [],
    messages: {
      interfaceDeclaration: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement: "Declare object types with `type`, not `interface`",
        fact: "This interface is not ambient, uses no polymorphic `this` type and no class in this file implements it",
        objective:
          "Rewrite it as a type alias, or keep it with a reasoned disable when it must merge with another declaration",
        rulePagePath: "packages/lint/docs/rules/object-type-style.md",
      }),
    },
  },
  /** Checks interfaces whose declarations can use type aliases. */
  createOnce: (context) => {
    const candidates = [];
    const thisTypeInterfaces = new Set();
    const implementedNames = new Set();
    const collectImplemented = (node) => {
      _getImplementedNames(node).forEach((name) => {
        implementedNames.add(name);
      });
    };
    return {
      before: () => {
        candidates.length = 0;
        thisTypeInterfaces.clear();
        implementedNames.clear();
      },
      TSInterfaceDeclaration: (node) => {
        if (!isInAmbientContext(context, node)) {
          candidates.push(node);
        }
      },
      TSThisType: (node) => {
        thisTypeInterfaces.add(_findEnclosingInterface(node));
      },
      ClassDeclaration: collectImplemented,
      ClassExpression: collectImplemented,
      "Program:exit": () => {
        candidates
          .filter((node) => {
            return (
              !thisTypeInterfaces.has(node) &&
              !implementedNames.has(node.id.name)
            );
          })
          .forEach((node) => {
            context.report({ node, messageId: "interfaceDeclaration" });
          });
      },
    };
  },
};
