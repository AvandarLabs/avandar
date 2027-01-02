import { Parser } from "node-sql-parser";
import { getAstNodes } from "@/lib/agent/dataAgent/pagePrivacy/sqlAstHelpers";
import type { AstNode } from "@/lib/agent/dataAgent/pagePrivacy/sqlAstHelpers";

/** The parser dialect the app uses for DuckDB SQL. */
const SQL_PARSER_DATABASE = "postgresql";

/** Quoted strings and quoted identifiers, which rewriting must not touch. */
const QUOTED_TEXT_PATTERN = /('(?:[^']|'')*'|"(?:[^"]|"")*")/;

/**
 * DuckDB forms the parser cannot read, and a form with the same conditions
 * that it can. `GROUP BY ALL` and `ORDER BY ALL` name no column, so any
 * position stands in for them.
 */
const READABLE_FORMS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bTRY_CAST\s*\(/gi, "CAST("],
  [/\bGROUP\s+BY\s+ALL\b/gi, "GROUP BY 1"],
  [/\bORDER\s+BY\s+ALL\b/gi, "ORDER BY 1"],
  [/\bQUALIFY\b/gi, "HAVING"],
];

function _rewriteText(text: string): string {
  return READABLE_FORMS.reduce((rewritten, [pattern, replacement]) => {
    return rewritten.replace(pattern, replacement);
  }, text);
}

/** The SQL with DuckDB-only forms replaced, outside quoted text. */
function _toReadableSql(sql: string): string {
  return sql
    .split(QUOTED_TEXT_PATTERN)
    .map((part, index) => {
      const isQuoted = index % 2 === 1;
      return isQuoted ? part : _rewriteText(part);
    })
    .join("");
}

/**
 * Parses one DuckDB SELECT into its syntax tree. The tree is only read,
 * never turned back into SQL, because a few DuckDB forms are replaced with
 * ones the parser knows first. Throws when the SQL still cannot be read or
 * is not one SELECT. Called by `ColumnLabelCounts`.
 */
export function parseReadableSql(sql: string): AstNode {
  const ast: unknown = new Parser().astify(
    _toReadableSql(sql.trim().replace(/;\s*$/, "")),
    { database: SQL_PARSER_DATABASE },
  );
  const statements = Array.isArray(ast) ? ast : [ast];
  const statement = getAstNodes(statements[0])[0];
  if (statements.length !== 1 || statement?.type !== "select") {
    throw new Error("The SQL is not one SELECT statement.");
  }
  return statement;
}
