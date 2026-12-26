/**
 * Folds SQL identifiers for comparisons in query analysis and publish settings.
 * ASCII letters match without case while non-ASCII characters stay distinct.
 */
export function foldSqlIdentifier(identifier: string): string {
  return identifier.replace(/[A-Z]/gu, (char) => {
    return char.toLowerCase();
  });
}
