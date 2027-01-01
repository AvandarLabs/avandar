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
 * app: a constant declared with the `WebSaveSender` type. The type must be
 * imported from the sync package, so a file cannot register its calls by its
 * name or place.
 */
export const CoverageWebSave = {
  /**
   * Tells whether a procedure call is the save that its declared sender
   * sends. Any other call inside the sender is still reported.
   */
  isDeclaredSave: (
    options: Readonly<{ node: ts.CallExpression; procedure: string }>,
  ): boolean => {
    return options.procedure === "sync_apply" && _isInsideSender(options.node);
  },
};
