// Every character JavaScript's `\s` matches, written for DuckDB's regex engine.
const WHITESPACE_CLASS_SQL = [
  String.raw`\x{0009}-\x{000D}\x{0020}\x{00A0}\x{1680}\x{2000}-\x{200A}`,
  String.raw`\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}`,
].join("");

/**
 * Builds the DuckDB expression that gives null for a text with nothing but
 * whitespace and gives any other text back unchanged. `buildAddressTextSql`
 * wraps the joined address in it, so the read that collects addresses and the
 * join that places them agree on which rows have no address.
 *
 * Whitespace here is what JavaScript's `\s` matches, including the byte order
 * mark (U+FEFF), because the checks on found locations use `\s`. DuckDB's own
 * `\s` and `trim` leave some of those characters in place.
 *
 * Do not trim or replace characters here. That changes the keys of addresses
 * that already have a stored location, and they stop matching their rows.
 *
 * @param options.testedSql A DuckDB VARCHAR expression holding the content the
 * blank check reads.
 * @param options.valueSql A DuckDB VARCHAR expression returned unedited.
 * @returns A DuckDB VARCHAR expression, null when the tested content is null or
 * blank.
 */
export function buildNonBlankAddressValueSql(
  options: Readonly<{ testedSql: string; valueSql: string }>,
): string {
  const { testedSql, valueSql } = options;
  return `CASE WHEN regexp_matches(${testedSql}, '[^${WHITESPACE_CLASS_SQL}]') THEN ${valueSql} END`;
}
