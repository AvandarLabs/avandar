import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";
import {
  getDirectCallBindingFromDeclaration,
  hasArrowBodyBoundary,
  hasNestedFunctionSyntax,
  hasRenameCollision,
  hasRepairBoundary,
  hasUnsafeFunctionContract,
} from "./functionSafety.js";

function _getHelper(node) {
  if (node.type === "FunctionDeclaration" && node.body) {
    return { identifier: node.id, functionNode: node };
  }
  if (
    node.type === "VariableDeclaration" &&
    node.kind === "const" &&
    node.declarations.length === 1
  ) {
    const declaration = node.declarations[0];
    if (
      declaration.id.type === "Identifier" &&
      ["ArrowFunctionExpression", "FunctionExpression"].includes(
        declaration.init?.type,
      ) &&
      !declaration.init.id
    ) {
      return { identifier: declaration.id, functionNode: declaration.init };
    }
  }
  return undefined;
}

function _getEligiblePrefixCandidate({ sourceCode, node, caller }) {
  const helper = _getHelper(node);
  if (!helper?.identifier || !/^[a-z]/.test(helper.identifier.name)) {
    return undefined;
  }
  const name = helper.identifier.name;
  const callerFunction =
    caller?.type === "ExportNamedDeclaration" && caller.declaration;
  if (
    callerFunction?.type !== "FunctionDeclaration" ||
    !callerFunction.body ||
    hasNestedFunctionSyntax(sourceCode, callerFunction) ||
    hasArrowBodyBoundary(helper.functionNode) ||
    hasRepairBoundary(sourceCode, [helper.functionNode, callerFunction])
  ) {
    return undefined;
  }
  const binding = getDirectCallBindingFromDeclaration(
    sourceCode,
    node,
    helper.functionNode,
  );
  if (
    !binding ||
    binding.references.some((reference) => {
      return (
        reference.identifier.range[0] < callerFunction.body.range[0] ||
        reference.identifier.range[1] > callerFunction.body.range[1]
      );
    }) ||
    hasNestedFunctionSyntax(sourceCode, helper.functionNode) ||
    hasRenameCollision(sourceCode, binding, `_${name}`) ||
    hasUnsafeFunctionContract(sourceCode, helper.functionNode, name)
  ) {
    return undefined;
  }
  return { helper, name, binding };
}

function _reportMissingPrefix({ context, program }) {
  const sourceCode = context.sourceCode;
  program.body.forEach((node, index) => {
    const candidate = _getEligiblePrefixCandidate({
      sourceCode,
      node,
      caller: program.body[index + 1],
    });
    if (!candidate) {
      return;
    }
    const { helper, name, binding } = candidate;
    context.report({
      node: helper.identifier,
      messageId: "prefix",
      fix: (fixer) => {
        return [
          helper.identifier,
          ...binding.references.map((reference) => {
            return reference.identifier;
          }),
        ].map((identifier) => {
          return fixer.replaceText(identifier, `_${name}`);
        });
      },
    });
  });
}

/**
 * Reports eligible private top-level helpers without an underscore and offers a
 * rename fix.
 * For example, Oxlint can apply it to a helper called directly by the following
 * exported function.
 */
export const privateHelperPrefix = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: "avlint-ts-008",
      documentationPath:
        "https://github.com/AvandarLabs/avandar/blob/develop/packages/lint/docs/rules/private-helper-prefix.md",
    }),
    type: "suggestion",
    fixable: "code",
    schema: [],
    messages: {
      prefix:
        "avlint-ts-008: Prefix a private top-level helper with an underscore.",
    },
  },
  /** Checks names of eligible module-private helpers. */
  createOnce: (context) => {
    return {
      Program: (program) => {
        _reportMissingPrefix({ context, program });
      },
    };
  },
};
