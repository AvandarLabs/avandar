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
  /** Matches both dotted and indexed member expressions in a call chain. */
  isMember: (node: ts.Node): node is ts.AccessExpression => {
    return (
      ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)
    );
  },
};
