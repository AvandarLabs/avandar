import ts from "typescript";
import { CoverageSyntax } from "$/sync/CoverageSyntax.ts";

function _isInsideSender(node: ts.Node): boolean {
  return (
    (ts.isVariableDeclaration(node) &&
      CoverageSyntax.isSyncType({
        type: node.type,
        exportedName: "WebSaveSender",
      })) ||
    (node.parent !== undefined && _isInsideSender(node.parent))
  );
}

/**
 * Recognizes the declaration of the function that sends the saves of the web
 * app: a variable declared with the `WebSaveSender` type. The type must be
 * imported from the sync package, so a file cannot register its calls by its
 * name or place.
 */
export const CoverageWebSave = {
  /**
   * Tells whether a procedure call is a save that a declared sender sends. The
   * name must be the string literal itself, because a variable can hold the
   * name of another procedure by the time of the call.
   */
  isDeclaredSave: (node: ts.CallExpression): boolean => {
    const [procedure] = node.arguments;
    return (
      procedure !== undefined &&
      ts.isStringLiteral(procedure) &&
      procedure.text === "sync_apply" &&
      _isInsideSender(node)
    );
  },
};
