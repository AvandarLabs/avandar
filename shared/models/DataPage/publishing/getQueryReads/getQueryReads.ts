import { isPlainObject, isString, traverse } from "@avandar/utils";
import { Parser } from "node-sql-parser";

/** What a query reads from its tables. */
export type QueryReads =
  | {
      kind: "columns";
      columns: readonly string[];
      /** Names the query gives to its results, as `n` in `COUNT(*) AS n`. */
      aliases: readonly string[];
    }
  /** The query selects every column. */
  | { kind: "all" }
  /** The query could not be parsed, or reads columns it does not name. */
  | { kind: "unknown" };

const PARSER_OPTIONS = { database: "PostgresQL" };
const PARSER = new Parser();

/** The names in a list of columns the parser made. */
function _getColumnRefNames(columnRefs: unknown): string[] {
  const names: string[] = [];
  traverse(columnRefs, (node) => {
    if (isPlainObject(node) && isString(node["value"])) {
      names.push(node["value"]);
    }
  });
  return names;
}

/**
 * The names each SELECT gives to its results, or names in the column list of
 * a WITH, as in `WITH totals(county, n) AS (...)`.
 */
function _getAliases(ast: unknown): string[] {
  const aliases = new Set<string>();
  traverse(ast, (node) => {
    if (
      isPlainObject(node) &&
      node["type"] === "select" &&
      Array.isArray(node["columns"])
    ) {
      node["columns"].forEach((column) => {
        if (isPlainObject(column) && isString(column["as"])) {
          aliases.add(column["as"]);
        }
      });
    }
    if (isPlainObject(node) && node["stmt"]) {
      _getColumnRefNames(node["columns"]).forEach((name) => {
        aliases.add(name);
      });
    }
  });
  return Array.from(aliases);
}

/**
 * Whether the query has a `NATURAL JOIN`, which joins by columns it does not
 * name. The parser takes the word for the alias of the first table.
 */
function _hasNaturalJoin(ast: unknown): boolean {
  let hasNaturalJoin = false;
  traverse(ast, (node) => {
    if (
      isPlainObject(node) &&
      isString(node["table"]) &&
      isString(node["as"]) &&
      node["as"].toUpperCase() === "NATURAL"
    ) {
      hasNaturalJoin = true;
    }
  });
  return hasNaturalJoin;
}

/** Columns in `JOIN ... USING (...)`, which the parser's list leaves out. */
function _getUsingColumns(ast: unknown): string[] {
  const columns = new Set<string>();
  traverse(ast, (node) => {
    if (isPlainObject(node) && Array.isArray(node["using"])) {
      node["using"].forEach((column) => {
        if (isPlainObject(column) && isString(column["value"])) {
          columns.add(column["value"]);
        }
      });
    }
  });
  return Array.from(columns);
}

/**
 * Which columns a query reads. `columns` can hold a name the query gives to
 * its own result, because the parser lists a name in `ORDER BY` too. Those
 * names are in `aliases`.
 *
 * @param sqlQuery The query, in the SQL that DuckDB runs.
 */
export function getQueryReads(sqlQuery: string): QueryReads {
  try {
    const columns = PARSER.columnList(sqlQuery, PARSER_OPTIONS)
      .map((entry) => {
        // An entry is `select::table::column`, and a name can hold `::`.
        return entry.split("::").slice(2).join("::");
      })
      .filter((columnName) => {
        return columnName.length > 0;
      });
    const readsEveryColumn = columns.some((columnName) => {
      return columnName === "(.*)" || columnName === "*";
    });
    if (readsEveryColumn) {
      return { kind: "all" };
    }
    const ast = PARSER.astify(sqlQuery, PARSER_OPTIONS);
    if (_hasNaturalJoin(ast)) {
      return { kind: "unknown" };
    }
    return {
      kind: "columns",
      columns: Array.from(new Set([...columns, ..._getUsingColumns(ast)])),
      aliases: _getAliases(ast),
    };
  } catch {
    return { kind: "unknown" };
  }
}
