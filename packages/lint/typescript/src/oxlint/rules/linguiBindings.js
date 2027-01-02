import { findVariableFromIdentifier } from "./scopeLookup.js";
import {
  getValueImportFromIdentifier,
  getValueImportFromVariable,
} from "./valueImports.js";

const TRANSLATION_ELEMENTS = new Set([
  "Trans",
  "Plural",
  "Select",
  "SelectOrdinal",
]);

function _getTranslationElementName({ sourceCode, openingElement }) {
  const name = openingElement.name;
  if (name.type === "JSXIdentifier" && !/^[a-z]/.test(name.name)) {
    const binding = getValueImportFromIdentifier({
      sourceCode,
      identifier: name,
    });
    return binding?.source === "@lingui/react/macro" &&
      TRANSLATION_ELEMENTS.has(binding.imported)
      ? binding.imported
      : undefined;
  }
  if (
    name.type === "JSXMemberExpression" &&
    name.object.type === "JSXIdentifier" &&
    name.property.type === "JSXIdentifier"
  ) {
    const binding = getValueImportFromIdentifier({
      sourceCode,
      identifier: name.object,
    });
    return binding?.source === "@lingui/react/macro" &&
      binding.imported === "*" &&
      TRANSLATION_ELEMENTS.has(name.property.name)
      ? name.property.name
      : undefined;
  }
  return undefined;
}

/**
 * Recognizes a JSX opening name bound to a Lingui React macro import. Used by
 * translatedDisplayCopy to exempt text already owned by a translation macro.
 */
export function isTranslationElement({ sourceCode, openingElement }) {
  return (
    _getTranslationElementName({ sourceCode, openingElement }) !== undefined
  );
}

/**
 * Recognizes a choice macro attribute whose JSX value is extracted by Lingui.
 * Used by translatedDisplayCopy to exempt plural/select option props.
 */
export function isTranslationChoiceAttribute({ sourceCode, attribute }) {
  if (
    attribute.name.type !== "JSXIdentifier" ||
    !/^(?:_\w+|zero|one|two|few|many|other)$/.test(attribute.name.name)
  ) {
    return false;
  }
  const macro = _getTranslationElementName({
    sourceCode,
    openingElement: attribute.parent,
  });
  return macro !== undefined && macro !== "Trans";
}

function _isMacroHookCall({ sourceCode, node }) {
  if (
    node?.type !== "CallExpression" ||
    node.optional ||
    node.callee.type !== "Identifier"
  ) {
    return false;
  }
  const binding = getValueImportFromIdentifier({
    sourceCode,
    identifier: node.callee,
  });
  return (
    binding?.source === "@lingui/react/macro" &&
    binding.imported === "useLingui"
  );
}

function _isTranslatorProperty({ property, identifier }) {
  return (
    property.type === "Property" &&
    !property.computed &&
    property.kind === "init" &&
    property.value === identifier &&
    (property.key.type === "Identifier"
      ? property.key.name === "t"
      : property.key.type === "Literal" && property.key.value === "t")
  );
}

function _isDestructuredTranslator({ sourceCode, variable }) {
  if (variable?.defs.length !== 1) {
    return false;
  }
  const definition = variable.defs[0];
  const declarator = definition.node;
  return (
    definition.type === "Variable" &&
    declarator.type === "VariableDeclarator" &&
    declarator.id.type === "ObjectPattern" &&
    declarator.id.properties.some((property) => {
      return _isTranslatorProperty({ property, identifier: definition.name });
    }) &&
    !variable.references.some((reference) => {
      return reference.isWrite() && !reference.init;
    }) &&
    _isMacroHookCall({ sourceCode, node: declarator.init })
  );
}

/**
 * Recognizes references to the Lingui macro translator, including direct and
 * destructured useLingui().t values, for rules checking its lexical scope.
 */
export function isTranslationReference({ sourceCode, node }) {
  if (node.type === "MemberExpression") {
    return (
      !node.optional &&
      !node.computed &&
      node.property.type === "Identifier" &&
      node.property.name === "t" &&
      _isMacroHookCall({ sourceCode, node: node.object })
    );
  }
  if (node.type !== "Identifier") {
    return false;
  }
  const variable = findVariableFromIdentifier(sourceCode, node);
  const binding = getValueImportFromVariable(variable);
  const isTranslator =
    (binding?.source === "@lingui/core/macro" && binding.imported === "t") ||
    _isDestructuredTranslator({ sourceCode, variable });
  return (
    isTranslator &&
    variable.references.some((reference) => {
      return reference.identifier === node && reference.isRead();
    })
  );
}
