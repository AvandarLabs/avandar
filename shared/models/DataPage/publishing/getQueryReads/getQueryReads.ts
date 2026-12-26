import { isPlainObject, isString, traverse } from "@avandar/utils";
import { Parser } from "node-sql-parser";
import { foldSqlIdentifier } from "$/models/DataPage/publishing/foldSqlIdentifier/foldSqlIdentifier.ts";
import {
  getColumnRefNames,
  getQuerySourceColumns,
} from "$/models/DataPage/publishing/getQueryReads/getQuerySourceColumns.ts";
import { rewriteDoubledQuotedIdentifiers } from "$/models/DataPage/publishing/getQueryReads/rewriteDoubledQuotedIdentifiers.ts";

/** What a query reads from its tables. */
export type QueryReads =
  | {
      kind: "columns";
      columns: readonly string[];
      /** Names the query gives to its results, as `n` in `COUNT(*) AS n`. */
      aliases: readonly string[];
      /** Source dependencies when column names may also refer to results. */
      sourceColumns?: readonly string[];
      /** Names that bind to source columns when present, else results. */
      sourcePreferredColumns?: readonly string[];
    }
  /** The query selects every column. */
  | { kind: "all" }
  /** The query could not be parsed, or reads columns it does not name. */
  | { kind: "unknown" };

const PARSER_OPTIONS = { database: "PostgresQL" };
const PARSER = new Parser();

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
      getColumnRefNames(node["columns"]).forEach((name) => {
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

function _readsEveryColumn(ast: unknown): boolean {
  let readsEveryColumn = false;
  traverse(ast, (node) => {
    if (
      isPlainObject(node) &&
      node["type"] === "column_ref" &&
      node["column"] === "*"
    ) {
      readsEveryColumn = true;
    }
  });
  return readsEveryColumn;
}

function _restoreIdentifierNames({
  names,
  originalNameByPlaceholder,
}: Readonly<{
  names: readonly string[];
  originalNameByPlaceholder: ReadonlyMap<string, string>;
}>): string[] {
  return names.map((name) => {
    return originalNameByPlaceholder.get(name) ?? name;
  });
}

type RestoreQueryReadColumnsOptions = {
  columns: readonly string[];
  usingColumns: readonly string[];
  aliases: readonly string[];
  sourceReads: ReturnType<typeof getQuerySourceColumns> | undefined;
  originalNameByPlaceholder: ReadonlyMap<string, string>;
};

function _restoreQueryReadColumns({
  columns,
  usingColumns,
  aliases,
  sourceReads,
  originalNameByPlaceholder,
}: Readonly<RestoreQueryReadColumnsOptions>): QueryReads {
  return {
    kind: "columns",
    columns: _restoreIdentifierNames({
      names: Array.from(new Set([...columns, ...usingColumns])),
      originalNameByPlaceholder,
    }),
    aliases: _restoreIdentifierNames({
      names: aliases,
      originalNameByPlaceholder,
    }),
    ...(sourceReads !== undefined
      ? {
          sourceColumns: _restoreIdentifierNames({
            names: sourceReads.sourceColumns,
            originalNameByPlaceholder,
          }),
        }
      : {}),
    ...(sourceReads?.sourcePreferredColumns !== undefined
      ? {
          sourcePreferredColumns: _restoreIdentifierNames({
            names: sourceReads.sourcePreferredColumns,
            originalNameByPlaceholder,
          }),
        }
      : {}),
  };
}

function _buildColumnsQueryReads({
  ast,
  rewritten,
}: Readonly<{
  ast: unknown;
  rewritten: Readonly<{
    sql: string;
    originalNameByPlaceholder: ReadonlyMap<string, string>;
  }>;
}>): QueryReads {
  const referencedColumns = new Set(getColumnRefNames(ast));
  const usingColumns = _getUsingColumns(ast);
  const columns = PARSER.columnList(rewritten.sql, PARSER_OPTIONS)
    .map((entry) => {
      // An entry is `select::table::column`, and a name can hold `::`.
      return entry.split("::").slice(2).join("::");
    })
    .filter((columnName) => {
      return referencedColumns.has(columnName);
    });
  const aliases = _getAliases(ast);
  const hasReferencedAlias = [...columns, ...usingColumns].some((name) => {
    return aliases.some((alias) => {
      return foldSqlIdentifier(alias) === foldSqlIdentifier(name);
    });
  });
  const sourceReads = hasReferencedAlias
    ? getQuerySourceColumns({ ast, usingColumns })
    : undefined;
  return _restoreQueryReadColumns({
    columns,
    usingColumns,
    aliases,
    sourceReads,
    originalNameByPlaceholder: rewritten.originalNameByPlaceholder,
  });
}

/**
 * Which columns a query reads. `columns` can hold a name the query gives to
 * its own result, because the parser lists a name in `ORDER BY` too. Those
 * names are in `aliases`.
 *
 * @param sqlQuery The query, in the SQL that DuckDB runs.
 */
export function getQueryReads(sqlQuery: string): QueryReads {
  const rewritten = rewriteDoubledQuotedIdentifiers(sqlQuery);
  if (rewritten === undefined) {
    return { kind: "unknown" };
  }
  try {
    const ast = PARSER.astify(rewritten.sql, PARSER_OPTIONS);
    if (_readsEveryColumn(ast)) {
      return { kind: "all" };
    }
    if (_hasNaturalJoin(ast)) {
      return { kind: "unknown" };
    }
    return _buildColumnsQueryReads({ ast, rewritten });
  } catch {
    return { kind: "unknown" };
  }
}
