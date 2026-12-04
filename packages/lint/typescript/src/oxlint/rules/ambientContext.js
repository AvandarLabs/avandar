const DECLARATION_FILE_PATTERN = /\.d\.[cm]?ts$/;

/**
 * Tells whether a node sits in an ambient context: written in a declaration
 * file such as `.d.ts`, `.d.mts` or `.d.cts`, or nested in a `declare module`,
 * `declare global` or `declare namespace` block. A `declare` keyword on the
 * node itself is left to the caller.
 */
export function isInAmbientContext(context, node) {
  if (DECLARATION_FILE_PATTERN.test(context.filename)) {
    return true;
  }
  let ancestor = node.parent;
  while (ancestor) {
    if (ancestor.type === "TSModuleDeclaration" && ancestor.declare) {
      return true;
    }
    ancestor = ancestor.parent;
  }
  return false;
}
