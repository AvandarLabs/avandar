/**
 * Escapes text so that a `LIKE` or `ILIKE` pattern with `ESCAPE '\'` matches it
 * literally. `%`, `_` and the escape character itself stop being special.
 *
 * The result still goes through `quoteSqlLiteral` before it is put in SQL.
 *
 * @example
 * escapeLikePattern("100%") // => "100\\%"
 */
export function escapeLikePattern(text: string): string {
  return text
    .replaceAll("\\", "\\\\")
    .replaceAll("%", "\\%")
    .replaceAll("_", "\\_");
}
