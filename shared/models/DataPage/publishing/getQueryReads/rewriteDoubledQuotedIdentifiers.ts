import { foldSqlIdentifier } from "$/models/DataPage/publishing/foldSqlIdentifier/foldSqlIdentifier.ts";

/** SQL rewritten with parser-safe placeholders and their original names. */
export type RewrittenSqlIdentifiers = {
  sql: string;
  originalNameByPlaceholder: ReadonlyMap<string, string>;
};

/**
 * Gives query analysis parser-safe names for double-quoted SQL identifiers.
 * The returned map restores exact names after collecting query dependencies.
 */
export function rewriteDoubledQuotedIdentifiers(
  sqlQuery: string,
): RewrittenSqlIdentifiers | undefined {
  const prefix = Array.from(
    foldSqlIdentifier(sqlQuery).matchAll(/__ava_qi_*/gu),
  ).reduce((candidate, [existing]) => {
    return existing.length >= candidate.length ? `${existing}_` : candidate;
  }, "__ava_qi_");
  const originalNameByPlaceholder = new Map<string, string>();
  const placeholderByFoldedName = new Map<string, string>();
  let previousEnd = 0;
  let isComplete = true;
  // Only identifiers are captured. Comments and strings stay verbatim.
  const tokens = sqlQuery.matchAll(
    /--[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/|'(?:[^']|'')*'|("(?:[^"]|"")*")|[^'"/-]+|\/(?!\*)|-(?!-)/gu,
  );
  const sql = Array.from(tokens, (token) => {
    if (token.index !== previousEnd) {
      isComplete = false;
    }
    previousEnd = token.index + token[0].length;
    const identifier = token[1];
    if (identifier === undefined || !identifier.includes('""')) {
      return token[0];
    }
    const originalName = identifier.slice(1, -1).replaceAll('""', '"');
    const foldedName = foldSqlIdentifier(originalName);
    let placeholder = placeholderByFoldedName.get(foldedName);
    if (placeholder === undefined) {
      placeholder = `${prefix}${placeholderByFoldedName.size}`;
      placeholderByFoldedName.set(foldedName, placeholder);
      originalNameByPlaceholder.set(placeholder, originalName);
    }
    return `"${placeholder}"`;
  }).join("");
  if (!isComplete || previousEnd !== sqlQuery.length) {
    return undefined;
  }
  return { sql, originalNameByPlaceholder };
}
