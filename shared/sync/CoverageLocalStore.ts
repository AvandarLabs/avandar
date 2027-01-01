import ts from "typescript";
import { CoverageSource } from "$/sync/CoverageSource/CoverageSource.ts";
import { CoverageSyntax } from "$/sync/CoverageSyntax.ts";

const DEXIE_MODULE = /(?:\/AvaDexie(?:\.ts)?$|^dexie$)/;

function _isInsideStore(node: ts.Node): boolean {
  return (
    ((ts.isFunctionLike(node) || ts.isVariableDeclaration(node)) &&
      CoverageSyntax.isSyncType({
        type: node.type,
        exportedName: "LocalStore",
      })) ||
    (node.parent !== undefined && _isInsideStore(node.parent))
  );
}

function _getImportedNames(node: ts.ImportDeclaration): string[] {
  const { name, namedBindings } = node.importClause ?? {};
  const namedImports =
    namedBindings && ts.isNamedImports(namedBindings)
      ? namedBindings.elements
          .filter((binding) => {
            return !binding.isTypeOnly;
          })
          .map((binding) => {
            return binding.name.text;
          })
      : [];
  const namespace =
    namedBindings && ts.isNamespaceImport(namedBindings)
      ? [namedBindings.name.text]
      : [];
  return [...(name ? [name.text] : []), ...namespace, ...namedImports];
}

function _findUses(options: {
  node: ts.Node;
  names: readonly string[];
}): ts.Identifier[] {
  const { node, names } = options;
  if (ts.isImportDeclaration(node)) {
    return [];
  }
  if (ts.isIdentifier(node)) {
    return names.includes(node.text) ? [node] : [];
  }
  const uses: ts.Identifier[] = [];
  ts.forEachChild(node, (child) => {
    uses.push(..._findUses({ node: child, names }));
  });
  return uses;
}

/**
 * Recognizes the declarations that keep records on this computer: a client
 * created with `createLocalCrudClient`, and a function or constant declared
 * with the `LocalStore` type. Both names must be imported from the sync
 * package, so a file cannot register its storage calls by its name or place.
 */
export const CoverageLocalStore = {
  /** Tells whether a call creates a client of local records. */
  isClientFactoryCall: (node: ts.CallExpression): boolean => {
    const callee = CoverageSource.unwrap(node.expression);
    return (
      ts.isIdentifier(callee) &&
      CoverageSyntax.isSyncExport({
        identifier: callee,
        exportedName: "createLocalCrudClient",
      })
    );
  },
  /** Tells whether code belongs to a declared `LocalStore`. */
  isInsideStore: _isInsideStore,
  /**
   * Tells whether an import brings in the browser database and the file uses
   * it only inside its declared local stores. Any other module, for example a
   * server client, keeps nothing on this computer, so a store that imports it
   * is still reported.
   */
  isDatabaseImportForStores: (node: ts.Node): boolean => {
    if (
      !ts.isImportDeclaration(node) ||
      !ts.isStringLiteral(node.moduleSpecifier) ||
      !DEXIE_MODULE.test(node.moduleSpecifier.text)
    ) {
      return false;
    }
    const uses = _findUses({
      node: node.getSourceFile(),
      names: _getImportedNames(node),
    });
    return uses.length > 0 && uses.every(_isInsideStore);
  },
};
