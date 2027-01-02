import ts from "typescript";

function _name(node: ts.Node | undefined): string | undefined {
  return node && (ts.isIdentifier(node) || ts.isStringLiteralLike(node))
    ? node.text
    : undefined;
}

function _property({
  node,
  name,
}: {
  node: ts.Node | undefined;
  name: string;
}): ts.Expression | undefined {
  if (!node || !ts.isObjectLiteralExpression(node)) {
    return undefined;
  }
  const property = node.properties.find((entry) => {
    return _name(entry.name) === name;
  });
  if (property && ts.isPropertyAssignment(property)) {
    return property.initializer;
  }
  return property && ts.isShorthandPropertyAssignment(property)
    ? property.name
    : undefined;
}

function _unwrap(node: ts.Expression): ts.Expression {
  if (
    ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node) ||
    ts.isParenthesizedExpression(node) ||
    ts.isNonNullExpression(node)
  ) {
    return _unwrap(node.expression);
  }
  return node;
}

function _importedName(node: ts.Identifier): string {
  const imports = node
    .getSourceFile()
    .statements.filter(ts.isImportDeclaration);
  return (
    imports.flatMap((entry) => {
      const bindings = entry.importClause?.namedBindings;
      return bindings && ts.isNamedImports(bindings)
        ? bindings.elements
            .filter((binding) => {
              return binding.name.text === node.text;
            })
            .map((binding) => {
              return (binding.propertyName ?? binding.name).text;
            })
        : [];
    })[0] ?? node.text
  );
}

function _isSyncExport(options: {
  identifier: ts.Identifier;
  exportedName: string;
}): boolean {
  const { identifier, exportedName } = options;
  return identifier.getSourceFile().statements.some((statement) => {
    const bindings =
      ts.isImportDeclaration(statement) &&
      ts.isStringLiteral(statement.moduleSpecifier) &&
      statement.moduleSpecifier.text === "@avandar/sync"
        ? statement.importClause?.namedBindings
        : undefined;
    return (
      bindings !== undefined &&
      ts.isNamedImports(bindings) &&
      bindings.elements.some((binding) => {
        return (
          binding.name.text === identifier.text &&
          (binding.propertyName ?? binding.name).text === exportedName
        );
      })
    );
  });
}

function _isSyncType(options: {
  type: ts.TypeNode | undefined;
  exportedName: string;
}): boolean {
  const { type, exportedName } = options;
  return (
    type !== undefined &&
    ts.isTypeReferenceNode(type) &&
    ts.isIdentifier(type.typeName) &&
    _isSyncExport({ identifier: type.typeName, exportedName })
  );
}

/** Reads syntax without consulting type information or following bindings. */
export const CoverageSyntax = {
  /** Reads a literal property name. */
  name: _name,
  /** Reads a direct object's property initializer. */
  property: _property,
  /** Removes expression wrappers without changing the expression's value. */
  unwrap: _unwrap,
  /** Finds the exported name of a named import. */
  importedName: _importedName,
  /** Tells whether a name in a file is one of the sync package's exports. */
  isSyncExport: _isSyncExport,
  /**
   * Tells whether a declared type is one of the sync package's exports. A type
   * of the same name from another module does not count.
   */
  isSyncType: _isSyncType,
  /** Matches both dotted and indexed member expressions in a call chain. */
  isMember: (node: ts.Node): node is ts.AccessExpression => {
    return (
      ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)
    );
  },
};
