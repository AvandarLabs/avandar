import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";
import {
  getBuilderMembers,
  getModulePropertyName,
  isStatelessBuilder,
} from "./moduleBuilderProof.js";
import {
  getOuterTransparentExpression,
  unwrapTransparentExpression,
} from "./transparentWrappers.js";
import { getValueImportFromIdentifier } from "./valueImports.js";

const RULE_ID = "avlint-ts-036";
const RULE_PAGE_PATH = "packages/lint/docs/rules/no-stateless-create-module.md";

function _getModuleBinding({ sourceCode, call }) {
  const wrapped = getOuterTransparentExpression(call);
  const declarator = wrapped.parent;
  if (
    declarator?.type !== "VariableDeclarator" ||
    declarator.init !== wrapped ||
    declarator.id.type !== "Identifier"
  ) {
    return undefined;
  }
  const declaration = declarator.parent;
  if (
    declaration.kind !== "const" ||
    declaration.declarations.length !== 1 ||
    declaration.declare
  ) {
    return undefined;
  }
  const variables = sourceCode.getDeclaredVariables(declaration);
  const variable = variables.find((binding) => {
    return binding.identifiers.includes(declarator.id);
  });
  return variable?.defs.length === 1 && variable.identifiers.length === 1
    ? variable
    : undefined;
}

function _getBuilder(call) {
  if (call.arguments.length !== 2) {
    return undefined;
  }
  const name = unwrapTransparentExpression(call.arguments[0]);
  const options = unwrapTransparentExpression(call.arguments[1]);
  if (
    name?.type !== "Literal" ||
    typeof name.value !== "string" ||
    options?.type !== "ObjectExpression"
  ) {
    return undefined;
  }
  const names = options.properties.map(getModulePropertyName);
  if (
    !names.includes("builder") ||
    names.some((key) => {
      return key !== "builder" && key !== "state";
    }) ||
    new Set(names).size !== names.length
  ) {
    return undefined;
  }
  const state = options.properties.find((property) => {
    return getModulePropertyName(property) === "state";
  });
  if (state) {
    const value = unwrapTransparentExpression(state.value);
    if (value?.type !== "ObjectExpression" || value.properties.length !== 0) {
      return undefined;
    }
  }
  return options.properties.find((property) => {
    return getModulePropertyName(property) === "builder";
  }).value;
}

function _isMemberRead(member) {
  let wrapped = getOuterTransparentExpression(member);
  // A member used as an assignment target can appear inside a pattern.
  while (
    [
      "Property",
      "ObjectPattern",
      "ArrayPattern",
      "RestElement",
      "AssignmentPattern",
    ].includes(wrapped.parent?.type)
  ) {
    const parent = wrapped.parent;
    if (parent.type === "Property" && parent.parent.type !== "ObjectPattern") {
      return true;
    }
    if (parent.type === "AssignmentPattern" && parent.left !== wrapped) {
      return true;
    }
    wrapped = parent;
  }
  const parent = wrapped.parent;
  return (
    !(parent?.type === "AssignmentExpression" && parent.left === wrapped) &&
    !(
      parent?.type === "UpdateExpression" ||
      (parent?.type === "UnaryExpression" && parent.operator === "delete")
    ) &&
    !(
      ["ForInStatement", "ForOfStatement"].includes(parent?.type) &&
      parent.left === wrapped
    )
  );
}

function _hasOnlyDeclaredMemberReads({ variable, builder }) {
  const names = new Set(getBuilderMembers(builder).map(getModulePropertyName));
  return variable.references.every((reference) => {
    if (reference.init) {
      return true;
    }
    if (!reference.isReadOnly()) {
      return false;
    }
    const node = getOuterTransparentExpression(reference.identifier);
    const parent = node.parent;
    if (parent?.type === "ExportSpecifier" && parent.local === node) {
      return true;
    }
    if (
      parent?.type === "ExportDefaultDeclaration" &&
      parent.declaration === node
    ) {
      return true;
    }
    return (
      parent?.type === "MemberExpression" &&
      parent.object === node &&
      !parent.computed &&
      !parent.optional &&
      names.has(parent.property.name) &&
      _isMemberRead(parent)
    );
  });
}

/** Reports modules whose builders and locally observed APIs are stateless. */
export const noStatelessCreateModule = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: RULE_ID,
      documentationPath: `https://github.com/AvandarLabs/avandar/blob/develop/${RULE_PAGE_PATH}`,
    }),
    type: "suggestion",
    schema: [],
    messages: {
      stateless: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement: "Use plain objects for stateless modules",
        fact: "This builder returns only functions or constants without state or mixins",
        objective:
          "Check generated API consumers before replacing the module with an object",
        rulePagePath: RULE_PAGE_PATH,
      }),
    },
  },
  /** Creates the visitors for stateless module diagnostics. */
  createOnce: (context) => {
    let hasDynamicEvaluation;
    return {
      Program: () => {
        hasDynamicEvaluation = undefined;
      },
      CallExpression: (node) => {
        const { sourceCode } = context;
        if (node.optional || node.callee.type !== "Identifier") {
          return;
        }
        const builder = _getBuilder(node);
        if (!builder) {
          return;
        }
        const imported = getValueImportFromIdentifier({
          sourceCode,
          identifier: node.callee,
        });
        if (
          imported?.source !== "@avandar/modules" ||
          imported.imported !== "createModule"
        ) {
          return;
        }
        const variable = _getModuleBinding({ sourceCode, call: node });
        if (
          !variable ||
          !isStatelessBuilder({ sourceCode, builder }) ||
          !_hasOnlyDeclaredMemberReads({ variable, builder })
        ) {
          return;
        }
        // A direct eval can access the module binding without a lexical
        // reference to its name in the AST.
        hasDynamicEvaluation ??= sourceCode
          .getTokens(sourceCode.ast)
          .some((token) => {
            return token.value === "eval";
          });
        if (!hasDynamicEvaluation) {
          context.report({ node: node.callee, messageId: "stateless" });
        }
      },
    };
  },
};
