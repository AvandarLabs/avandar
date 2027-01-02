import { findVariableFromIdentifier } from "./scopeLookup.js";

/** Returns the runtime import for an already resolved lexical binding. */
export function getValueImportFromVariable(variable) {
  if (variable?.defs.length !== 1) {
    return undefined;
  }
  const def = variable.defs[0];
  if (
    def.type !== "ImportBinding" ||
    def.parent.importKind === "type" || def.node.importKind === "type" ||
    variable.references.some((reference) => {
      return reference.isWrite();
    })
  ) {
    return undefined;
  }
  const imported = def.node.type === "ImportDefaultSpecifier"
    ? "default"
    : def.node.type === "ImportNamespaceSpecifier"
      ? "*"
      : def.node.imported?.name ?? def.node.imported?.value;
  return typeof imported === "string"
    ? { source: def.parent.source.value, imported }
    : undefined;
}

/** Resolves an identifier to its runtime import for API recognition rules. */
export function getValueImport({ sourceCode, identifier }) {
  return getValueImportFromVariable(
    findVariableFromIdentifier(sourceCode, identifier),
  );
}
