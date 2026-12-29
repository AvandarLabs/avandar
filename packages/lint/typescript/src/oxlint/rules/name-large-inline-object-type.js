import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";
import { isInAmbientContext } from "./ambientContext.js";
import { getInlineObjectTypeFixes } from "./inlineObjectTypeFix.js";
import {
  countObjectTypeProperties,
  MINIMUM_NAMED_PROPERTIES,
} from "./objectTypeShapes.js";

const RULE_ID = "avlint-ts-029";
const TYPE_DECLARATION_TYPES = new Set([
  "TSTypeAliasDeclaration",
  "TSInterfaceDeclaration",
]);
const PATTERN_TYPES = new Set([
  "Identifier",
  "ObjectPattern",
  "ArrayPattern",
  "AssignmentPattern",
  "RestElement",
]);

/**
 * Tells whether an object type literal is written inline in code, such as in
 * a function signature, a variable annotation, an assertion or a call's type
 * arguments, rather than in a type declaration. A literal inside a type
 * alias, an interface, an enclosing literal that is itself large, or a
 * `declare` variable or function is not inline.
 */
function _isInlineInCode(typeLiteral) {
  let ancestor = typeLiteral.parent;
  while (ancestor) {
    if (
      TYPE_DECLARATION_TYPES.has(ancestor.type) ||
      (ancestor.type === "TSTypeLiteral" &&
        countObjectTypeProperties(ancestor) >= MINIMUM_NAMED_PROPERTIES) ||
      (ancestor.type === "TSDeclareFunction" && ancestor.declare)
    ) {
      return false;
    }
    if (!ancestor.type.startsWith("TS") && !PATTERN_TYPES.has(ancestor.type)) {
      return !(
        ancestor.type === "VariableDeclarator" && ancestor.parent.declare
      );
    }
    ancestor = ancestor.parent;
  }
  return false;
}

/** Tells whether `node` is, or sits inside, a `declare class`. */
function _isInDeclaredClass(node) {
  let ancestor = node;
  while (ancestor) {
    if (ancestor.type === "ClassDeclaration" && ancestor.declare) {
      return true;
    }
    ancestor = ancestor.parent;
  }
  return false;
}

/**
 * Reports an object type literal with five or more property or method
 * signatures that is written inline in code: in a parameter, a return type,
 * a variable, an assertion, a type argument or a type parameter constraint
 * of a function, for example. Index signatures do not count. A literal in a
 * type alias or interface is already named, and one nested in a reported
 * literal is left to that report. Ambient code is not reported.
 *
 * Reports wait for the end of the file, because whether a literal's alias
 * name is free depends on every other literal the file reports.
 */
export const nameLargeInlineObjectType = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: RULE_ID,
      documentationPath:
        "https://github.com/AvandarLabs/avandar/blob/develop/packages/lint/docs/rules/name-large-inline-object-type.md",
    }),
    type: "suggestion",
    fixable: "code",
    schema: [
      {
        type: "object",
        properties: {
          // Mirrors TypeScript's `moduleDetection`. With "force", every
          // file is a module, so a top-level alias stays private to it.
          moduleDetection: { enum: ["legacy", "auto", "force"] },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      largeInlineObjectType: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement: "Name object types that have five or more properties",
        fact: "This inline object type has {{propertyCount}} properties",
        objective:
          "Extract it into a named type alias, such as `Props` for a component's props or `<Function>Options` for an options object",
        rulePagePath:
          "packages/lint/docs/rules/name-large-inline-object-type.md",
      }),
    },
  },
  /** Registers a visitor for large object types written in code. */
  createOnce: (context) => {
    let reported = [];
    return {
      Program: () => {
        reported = [];
      },
      TSTypeLiteral: (node) => {
        const propertyCount = countObjectTypeProperties(node);
        if (
          propertyCount >= MINIMUM_NAMED_PROPERTIES &&
          _isInlineInCode(node) &&
          !isInAmbientContext(context, node) &&
          !_isInDeclaredClass(node)
        ) {
          reported.push({ node, propertyCount });
        }
      },
      "Program:exit": () => {
        const fixes = getInlineObjectTypeFixes({
          context,
          nodes: reported.map(({ node }) => {
            return node;
          }),
        });
        reported.forEach(({ node, propertyCount }) => {
          context.report({
            node,
            messageId: "largeInlineObjectType",
            data: { propertyCount: String(propertyCount) },
            fix: fixes.get(node),
          });
        });
      },
    };
  },
};
