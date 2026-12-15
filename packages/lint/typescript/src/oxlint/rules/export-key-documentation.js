import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getAttachedDocumentation } from "./attachedDocumentation.js";
import {
  getCommentDiagnosticMetadata,
  PUBLIC_DOCUMENTATION_PATH,
} from "./commentDiagnosticMetadata.js";
import { getExportKeyMovesFromProgram } from "./export-key-jsdoc.js";
import { getContractDocumentation } from "./publicContractOwners.js";
import {
  forEachPublicExportGroup,
  getStaticMemberName,
} from "./publicExports.js";

const RULE_ID = "avlint-ts-019";
const EXPRESSION_WRAPPERS = new Set([
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSTypeAssertion",
  "TSNonNullExpression",
]);

function _getObjectContract(declaration) {
  const isBinding = declaration.type === "VariableDeclarator";
  if (isBinding && declaration.id.type !== "Identifier") {
    return undefined;
  }
  let expression = isBinding ? declaration.init : declaration;
  const owners = [];
  if (isBinding && declaration.id.typeAnnotation) {
    owners.push(declaration.id.typeAnnotation.typeAnnotation);
  }
  while (expression && EXPRESSION_WRAPPERS.has(expression.type)) {
    const annotation = expression.typeAnnotation;
    if (annotation && annotation.typeName?.name !== "const") {
      owners.push(annotation);
    }
    expression = expression.expression;
  }
  return expression?.type === "ObjectExpression"
    ? { properties: expression.properties, owners }
    : undefined;
}

function _getPropertyGroups(properties) {
  const groups = new Map();
  properties.forEach((property) => {
    const name = getStaticMemberName(property);
    if (name !== undefined) {
      if (!groups.has(name)) {
        groups.set(name, []);
      }
      groups.get(name).push(property);
    }
  });
  return groups;
}

function _reportMissingKeyDocs({ context, contract, scope, getSafeMoves }) {
  const { properties, owners } = contract;
  const { sourceCode } = context;
  const { documentedKeys, hasOpaqueOwner } = getContractDocumentation({
    sourceCode,
    scope,
    owners,
  });
  if (hasOpaqueOwner) {
    return;
  }
  _getPropertyGroups(properties).forEach((members, name) => {
    if (
      documentedKeys.has(name) ||
      members.some((member) => {
        return getAttachedDocumentation(sourceCode, member);
      })
    ) {
      return;
    }
    const [firstMember] = members;
    if (
      firstMember.value.type === "Identifier" &&
      getSafeMoves().has(firstMember.range[0])
    ) {
      return;
    }
    context.report({
      node: firstMember.key,
      messageId: "missing",
      data: { name },
    });
  });
}

/** Reports statically named exported object keys without owning JSDoc. */
export const exportKeyDocumentation = {
  meta: {
    ...getCommentDiagnosticMetadata({
      ruleId: RULE_ID,
      rulePagePath: PUBLIC_DOCUMENTATION_PATH,
    }),
    messages: {
      missing: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement: "Public object keys need JSDoc",
        fact: "`{{name}}` lacks attached documentation",
        objective: "Document the key or the matching member of its owning type",
        rulePagePath: PUBLIC_DOCUMENTATION_PATH,
      }),
    },
  },
  /** Checks statically known keys of exported object literals. */
  createOnce(context) {
    return {
      Program(program) {
        let safeMoves;
        const getSafeMoves = () => {
          safeMoves ??= new Set(
            getExportKeyMovesFromProgram(program, context.sourceCode).map(
              ({ property }) => {
                return property.range[0];
              },
            ),
          );
          return safeMoves;
        };
        forEachPublicExportGroup(program, (entries, scope) => {
          entries.forEach(({ declaration }) => {
            const contract = _getObjectContract(declaration);
            if (contract) {
              _reportMissingKeyDocs({ context, contract, scope, getSafeMoves });
            }
          });
        });
      },
    };
  },
};
