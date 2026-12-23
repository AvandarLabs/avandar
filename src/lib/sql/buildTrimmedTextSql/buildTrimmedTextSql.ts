/**
 * Builds a DuckDB expression that removes, from both ends of `expression`, the
 * characters JavaScript's `String.prototype.trim` removes: the ECMAScript
 * WhiteSpace and LineTerminator code points. SQL that groups or counts text the
 * browser parser trims must use this, so both sides agree on which values are
 * the same category.
 *
 * The class is RE2 syntax, which DuckDB uses. `\x09-\x0D` covers tab, line
 * feed, vertical tab, form feed and carriage return, and `\p{Zs}` covers the
 * space separators. The explicit code points are the two line separators and
 * the byte order mark.
 */
export function buildTrimmedTextSql(expression: string): string {
  const trimmedCharacter = String.raw`[\x09-\x0D\p{Zs}\x{2028}\x{2029}\x{FEFF}]`;
  return `regexp_replace(${expression}, '^${trimmedCharacter}+|${trimmedCharacter}+$', '', 'g')`;
}
