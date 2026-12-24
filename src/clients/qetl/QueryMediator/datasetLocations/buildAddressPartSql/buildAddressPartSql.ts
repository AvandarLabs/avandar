/**
 * Builds the DuckDB expression for one address column's normalized text:
 * the value cast to text, each run of ASCII whitespace turned into one
 * space, and both ends trimmed. A null value gives an empty string. The
 * address text and the address key are built from these parts, so a
 * change here changes every stored key.
 *
 * @param columnSql The column reference, already quoted for DuckDB.
 * @returns A DuckDB VARCHAR expression that is never null.
 */
export function buildAddressPartSql(columnSql: string): string {
  return `coalesce(trim(regexp_replace(CAST(${columnSql} AS VARCHAR), '\\s+', ' ', 'g')), '')`;
}
