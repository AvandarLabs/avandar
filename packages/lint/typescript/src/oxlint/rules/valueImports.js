import { findVariableFromIdentifier } from "./scopeLookup.js";

/** Returns the runtime import for an already resolved lexical binding. */
export function getValueImportFromVariable(variable) {
  if (variable?.defs.length !== 1) {
    return undefined;
  }
  const definition = variable.defs[0];
  if (
    definition.type !== "ImportBinding" ||
    definition.parent.importKind === "type" ||
    definition.node.importKind === "type" ||
    variable.references.some((reference) => {
      return reference.isWrite();
    })
  ) {
    return undefined;
  }
  const imported =
    definition.node.type === "ImportDefaultSpecifier"
      ? "default"
      : definition.node.type === "ImportNamespaceSpecifier"
        ? "*"
        : (definition.node.imported?.name ?? definition.node.imported?.value);
  return typeof imported === "string"
    ? { source: definition.parent.source.value, imported }
    : undefined;
}

/** Resolves an identifier to its runtime import for API recognition rules. */
export function getValueImportFromIdentifier({ sourceCode, identifier }) {
  return getValueImportFromVariable(
    findVariableFromIdentifier(sourceCode, identifier),
  );
}
