import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";
import { isInAmbientContext } from "./ambientContext.js";
import { FUNCTION_TYPES, isIdentifierNamed } from "./loopShapes.js";
import {
  countObjectTypeProperties,
  getObjectTypeLiteralFromTypeNode,
  getWrappedTypeFromTypeNode,
  MINIMUM_NAMED_PROPERTIES,
} from "./objectTypeShapes.js";

const RULE_ID = "avlint-ts-032";
const RULE_PAGE_PATH = "packages/lint/docs/rules/function-signature-shape.md";
const EXPORT_TYPES = new Set([
  "ExportNamedDeclaration",
  "ExportDefaultDeclaration",
]);
/** Abbreviations and synonyms of `options` an options parameter may not use. */
const OPTIONS_SYNONYMS = new Set([
  "opts",
  "opt",
  "option",
  "args",
  "arg",
  "param",
  "parameters",
  "cfg",
  "conf",
  "configuration",
]);

/** Lists a function's parameters, leaving out a TypeScript `this` parameter. */
function _getParameters(functionNode) {
  return functionNode.params.filter((parameter) => {
    return !isIdentifierNamed(parameter, "this");
  });
}

/** Reads the binding a parameter declares, looking through a default value. */
function _getParameterBinding(parameter) {
  return parameter.type === "AssignmentPattern" ? parameter.left : parameter;
}

/**
 * Reads the function a declaration binds to a name: a function declaration,
 * or a `const` initialized with an arrow function or function expression.
 */
function _getBoundFunction(node) {
  if (node.type === "FunctionDeclaration" && node.id && node.body) {
    return {
      id: node.id,
      functionNode: node,
      bindingNode: node,
      declaration: node,
    };
  }
  const isFunctionConst =
    node.type === "VariableDeclarator" &&
    node.id.type === "Identifier" &&
    node.parent.kind === "const" &&
    FUNCTION_TYPES.has(node.init?.type);
  return isFunctionConst
    ? {
        id: node.id,
        functionNode: node.init,
        bindingNode: node,
        declaration: node.parent,
      }
    : undefined;
}

/**
 * Returns every call of a bound function when only this file can call it:
 * the binding is not exported, is not a component or constructor name, and
 * every reference to it is the callee of a call. Otherwise `undefined`.
 */
function _getLocalCalls({ sourceCode, boundFunction }) {
  const { id, bindingNode, declaration } = boundFunction;
  const isTopLevel = declaration.parent.type === "Program";
  if (
    EXPORT_TYPES.has(declaration.parent.type) ||
    /^[A-Z]/.test(id.name) ||
    (isTopLevel && sourceCode.ast.sourceType !== "module")
  ) {
    return undefined;
  }
  const variable = sourceCode
    .getDeclaredVariables(bindingNode)
    .find((candidate) => {
      return candidate.identifiers.includes(id);
    });
  const references = (variable?.references ?? []).filter((reference) => {
    return !reference.init;
  });
  const calls = references.map((reference) => {
    const parent = reference.identifier.parent;
    return parent.type === "CallExpression" &&
      parent.callee === reference.identifier
      ? parent
      : undefined;
  });
  return calls.length > 0 && calls.every(Boolean) ? calls : undefined;
}

/** Tells whether a call passes exactly one object literal with one property. */
function _passesOnePropertyObject(call) {
  const [argument] = call.arguments;
  return (
    call.arguments.length === 1 &&
    argument.type === "ObjectExpression" &&
    argument.properties.length === 1 &&
    argument.properties[0].type === "Property"
  );
}

/**
 * Tells whether a parameter declares an object with exactly one property:
 * a one-property destructuring pattern, unannotated or annotated with a
 * one-property object type, or a name annotated with a one-property object
 * type.
 */
function _declaresOneProperty(parameter) {
  const binding = _getParameterBinding(parameter);
  const typeLiteral = getObjectTypeLiteralFromTypeNode(
    binding.typeAnnotation?.typeAnnotation,
  );
  const hasOnePropertyType =
    typeLiteral !== undefined && countObjectTypeProperties(typeLiteral) === 1;
  if (binding.type === "ObjectPattern") {
    return (
      binding.properties.length === 1 &&
      binding.properties[0].type === "Property" &&
      (!binding.typeAnnotation || hasOnePropertyType)
    );
  }
  return binding.type === "Identifier" && hasOnePropertyType;
}

/**
 * Reports the positional or one-property signature of a function whose
 * every call is in this file.
 */
function _reportLocalSignature({ context, boundFunction }) {
  const calls = _getLocalCalls({
    sourceCode: context.sourceCode,
    boundFunction,
  });
  const parameters = _getParameters(boundFunction.functionNode);
  if (!calls) {
    return;
  }
  const name = boundFunction.id.name;
  if (
    parameters.length >= 2 &&
    parameters.every((parameter) => {
      return parameter.type !== "RestElement";
    })
  ) {
    context.report({
      node: boundFunction.id,
      messageId: "positionalParameters",
      data: { name, parameterCount: String(parameters.length) },
    });
  } else if (
    parameters.length === 1 &&
    _declaresOneProperty(parameters[0]) &&
    calls.every(_passesOnePropertyObject)
  ) {
    context.report({
      node: boundFunction.id,
      messageId: "singlePropertyOptions",
      data: { name },
    });
  }
}

/**
 * Reports a function's only parameter when it is an inline object type
 * named with a synonym of `options`, such as `opts` or `args`.
 */
function _reportParameterNoun({ context, functionNode }) {
  const parameters = _getParameters(functionNode);
  const binding =
    parameters.length === 1 ? _getParameterBinding(parameters[0]) : undefined;
  if (
    binding?.type === "Identifier" &&
    OPTIONS_SYNONYMS.has(binding.name) &&
    getObjectTypeLiteralFromTypeNode(binding.typeAnnotation?.typeAnnotation)
  ) {
    context.report({
      node: binding,
      messageId: "parameterNoun",
      data: { name: binding.name },
    });
  }
}

/**
 * Tells whether a type reference is the annotation of a function
 * parameter, directly or wrapped in `Readonly`, `Partial` or `Required`.
 */
function _isParameterAnnotation(typeReference) {
  let typeNode = typeReference;
  while (getWrappedTypeFromTypeNode(typeNode.parent.parent) === typeNode) {
    typeNode = typeNode.parent.parent;
  }
  const annotation = typeNode.parent;
  const binding = annotation.type === "TSTypeAnnotation" && annotation.parent;
  const parameter =
    binding?.parent?.type === "AssignmentPattern" ? binding.parent : binding;
  return (
    Boolean(parameter) &&
    FUNCTION_TYPES.has(parameter.parent?.type) &&
    parameter.parent.params.includes(parameter)
  );
}

/**
 * Reports a module-private type alias for a small object type that only
 * one parameter annotation uses, so the shape belongs inline.
 */
function _reportOneUseAlias({ context, alias }) {
  const typeLiteral = alias.typeAnnotation;
  if (
    alias.declare ||
    alias.typeParameters ||
    alias.id.name === "Props" ||
    EXPORT_TYPES.has(alias.parent.type) ||
    typeLiteral.type !== "TSTypeLiteral" ||
    countObjectTypeProperties(typeLiteral) === 0 ||
    countObjectTypeProperties(typeLiteral) >= MINIMUM_NAMED_PROPERTIES ||
    isInAmbientContext(context, alias)
  ) {
    return;
  }
  const references =
    context.sourceCode.getDeclaredVariables(alias)[0]?.references ?? [];
  const reference = references.length === 1 ? references[0] : undefined;
  const typeReference = reference?.identifier.parent;
  if (
    typeReference?.type === "TSTypeReference" &&
    _isParameterAnnotation(typeReference)
  ) {
    context.report({
      node: alias.id,
      messageId: "oneUseOptionsAlias",
      data: { name: alias.id.name },
    });
  }
}

/**
 * Reports function signatures whose shape is a current-file decision: two
 * or more positional parameters, or one object parameter wrapping a single
 * value, on a function only this file calls; an inline options object
 * parameter named with a synonym of `options`; and a small options type
 * alias that one parameter uses. Exported functions keep their positional
 * signatures here, since changing them needs evidence from other files.
 */
export const functionSignatureShape = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: RULE_ID,
      documentationPath:
        "https://github.com/AvandarLabs/avandar/blob/develop/packages/lint/docs/rules/function-signature-shape.md",
    }),
    type: "suggestion",
    schema: [],
    messages: {
      positionalParameters: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement: "Pass two or more inputs as one options object",
        fact: "`{{name}}` takes {{parameterCount}} positional parameters, and every call to it is in this file",
        objective:
          "Take one object, destructured or named `options`, `params` or `config`, and update the calls in this file",
        rulePagePath: RULE_PAGE_PATH,
      }),
      singlePropertyOptions: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement:
          "Pass a single input as a plain parameter, not wrapped in an object",
        fact: "Every call to `{{name}}` wraps one value in an object literal",
        objective:
          "Take that value as the only parameter and pass it directly at each call in this file",
        rulePagePath: RULE_PAGE_PATH,
      }),
      parameterNoun: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement:
          "Name an options object parameter `options`, `params` or `config`",
        fact: "This options object parameter is named `{{name}}`",
        objective:
          "Rename it to whichever of `options`, `params` or `config` fits the function",
        rulePagePath: RULE_PAGE_PATH,
      }),
      oneUseOptionsAlias: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement: "Write a small options type inline unless it is reused",
        fact: "`{{name}}` has fewer than four properties and only one parameter annotation uses it",
        objective:
          "Inline its object type in that parameter's annotation and delete the alias",
        rulePagePath: RULE_PAGE_PATH,
      }),
    },
  },
  /** Registers visitors for function signatures and small option aliases. */
  createOnce: (context) => {
    const checkFunction = (functionNode) => {
      _reportParameterNoun({ context, functionNode });
    };
    const checkBinding = (node) => {
      const boundFunction = _getBoundFunction(node);
      if (boundFunction) {
        _reportLocalSignature({ context, boundFunction });
      }
    };
    return {
      FunctionDeclaration: (node) => {
        checkFunction(node);
        checkBinding(node);
      },
      FunctionExpression: checkFunction,
      ArrowFunctionExpression: checkFunction,
      VariableDeclarator: checkBinding,
      TSTypeAliasDeclaration: (alias) => {
        _reportOneUseAlias({ context, alias });
      },
    };
  },
};
