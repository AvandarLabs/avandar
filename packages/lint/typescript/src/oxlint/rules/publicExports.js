function _getBindingIdentifiers(pattern) {
  switch (pattern?.type) {
    case "Identifier":
      return [pattern];
    case "ArrayPattern":
      return pattern.elements.flatMap(_getBindingIdentifiers);
    case "ObjectPattern":
      return pattern.properties.flatMap((property) => {
        return _getBindingIdentifiers(
          property.type === "Property" ? property.value : property,
        );
      });
    case "RestElement":
      return _getBindingIdentifiers(pattern.argument);
    case "AssignmentPattern":
      return _getBindingIdentifiers(pattern.left);
    default:
      return [];
  }
}

function _getDeclarationEntries({ declaration, anchor }) {
  if (declaration.type === "VariableDeclaration") {
    return declaration.declarations.flatMap((binding) => {
      return _getBindingIdentifiers(binding.id).map((identifier) => {
        return {
          name: identifier.name,
          identifier,
          anchor,
          declaration: binding,
          ownsStatementDoc: binding === declaration.declarations[0],
        };
      });
    });
  }
  if (declaration.type === "TSImportEqualsDeclaration") {
    return [];
  }
  let identifier = declaration.id;
  while (identifier?.type === "TSQualifiedName") {
    identifier = identifier.left;
  }
  return identifier?.type === "Identifier"
    ? [{ name: identifier.name, identifier, anchor, declaration }]
    : [];
}

/** Unwraps export syntax to expose the statement's local declaration. */
export function getDeclarationFromStatement(statement) {
  return statement.type === "ExportNamedDeclaration" ||
    statement.type === "ExportDefaultDeclaration"
    ? statement.declaration
    : statement;
}

function _addExportName({ names, local, exported }) {
  if (!names.has(local)) {
    names.set(local, new Set());
  }
  names.get(local).add(exported);
}

function _getExportNames(statements) {
  const names = new Map();
  statements.forEach((statement) => {
    if (statement.source) {
      return;
    }
    if (statement.type === "ExportNamedDeclaration") {
      statement.specifiers.forEach(({ local, exported }) => {
        const exportedName = exported.name ?? exported.value;
        _addExportName({ names, local: local.name, exported: exportedName });
        if (exportedName === "default") {
          _addExportName({ names, local: local.name, exported: local.name });
        }
      });
    } else if (
      statement.type === "ExportDefaultDeclaration" &&
      statement.declaration.type === "Identifier"
    ) {
      const name = statement.declaration.name;
      _addExportName({ names, local: name, exported: "default" });
      _addExportName({ names, local: name, exported: name });
    }
  });
  return names;
}

function _getPublicEntries(scope) {
  const exportNames = _getExportNames(scope.body);
  return scope.body.flatMap((statement) => {
    const isDirectExport =
      statement.type === "ExportNamedDeclaration" ||
      statement.type === "ExportDefaultDeclaration";
    if (!isDirectExport && exportNames.size === 0) {
      return [];
    }
    const declaration = getDeclarationFromStatement(statement);
    if (!declaration) {
      return [];
    }
    const entries = _getDeclarationEntries({ declaration, anchor: statement });
    if (statement.type === "ExportDefaultDeclaration") {
      if (declaration.type === "Identifier") {
        return [];
      }
      return [
        {
          ...(entries[0] ?? {
            name: "default",
            identifier: undefined,
            anchor: statement,
            declaration,
          }),
          exportNames: [entries[0]?.name, "default"],
        },
      ];
    }
    return entries.flatMap((entry) => {
      const names =
        statement.type === "ExportNamedDeclaration"
          ? [entry.name, ...(exportNames.get(entry.name) ?? [])]
          : [...(exportNames.get(entry.name) ?? [])];
      return names.length ? [{ ...entry, exportNames: names }] : [];
    });
  });
}

/**
 * Visits locally declared named exports and default exports in an ES module
 * and its exported namespaces. Groups overloads by their declared name.
 */
export function forEachPublicExportGroup(scope, visit) {
  const groups = new Map();
  _getPublicEntries(scope).forEach((entry) => {
    if (!groups.has(entry.name)) {
      groups.set(entry.name, []);
    }
    groups.get(entry.name).push(entry);
  });
  groups.forEach((entries) => {
    visit(entries, scope);
    entries.forEach(({ declaration }) => {
      if (
        declaration.type === "TSModuleDeclaration" &&
        declaration.body?.type === "TSModuleBlock"
      ) {
        forEachPublicExportGroup(declaration.body, visit);
      }
    });
  });
}

/** Returns a member name when it is statically known from its syntax. */
export function getStaticMemberName(member) {
  if (member.key?.type === "Identifier" && !member.computed) {
    return member.key.name;
  }
  if (
    member.key?.type === "Literal" &&
    ["string", "number", "bigint"].includes(typeof member.key.value)
  ) {
    return String(member.key.value);
  }
  return undefined;
}
