import { isPlainObject, isString, traverse } from "@avandar/utils";
import { Parser } from "node-sql-parser";

/** What a query reads from its tables. */
export type QueryReads =
  | {
      kind: "columns";
      columns: readonly string[];
      /** Names the query gives to its results, as `n` in `COUNT(*) AS n`. */
      aliases: readonly string[];
      /** Source dependencies when column names may also refer to results. */
      sourceColumns?: readonly string[];
      /** Names that bind to source columns when present, otherwise to results. */
      sourcePreferredColumns?: readonly string[];
    }
  /** The query selects every column. */
  | { kind: "all" }
  /** The query could not be parsed, or reads columns it does not name. */
  | { kind: "unknown" };

const PARSER_OPTIONS = { database: "PostgresQL" };
const PARSER = new Parser();

type SourceScope = {
  ctes: ReadonlyMap<string, readonly string[]>;
  derivedTables: ReadonlyMap<string, readonly string[]>;
  aliases: ReadonlySet<string>;
  hasBaseTable: boolean;
};

function _getIdentifierName(value: unknown): string | undefined {
  if (isString(value)) {
    return value;
  }
  return isPlainObject(value) && isString(value["value"])
    ? value["value"]
    : undefined;
}

function _getColumnRefName(node: unknown): string | undefined {
  if (!isPlainObject(node) || node["type"] !== "column_ref") {
    return undefined;
  }
  const column = node["column"];
  return isPlainObject(column)
    ? _getIdentifierName(column["expr"])
    : _getIdentifierName(column);
}

/** The names in a list of columns the parser made. */
function _getColumnRefNames(columnRefs: unknown): string[] {
  const names: string[] = [];
  traverse(columnRefs, (node) => {
    const name = _getColumnRefName(node);
    if (name !== undefined) {
      names.push(name);
    }
  });
  return names;
}

/** Names a SELECT makes available to an enclosing query. */
function _getResultNames(node: unknown): string[] {
  if (!isPlainObject(node) || !Array.isArray(node["columns"])) {
    return [];
  }
  return node["columns"].flatMap((column) => {
    if (!isPlainObject(column)) {
      return [];
    }
    const name = _getIdentifierName(column["as"]) ?? _getColumnRefName(column["expr"]);
    return name === undefined ? [] : [name];
  });
}

/** Source references in each SELECT, with CTE and result names kept apart. */
function _getSourceColumns(
  ast: unknown,
  usingColumns: readonly string[],
): { sourceColumns: string[]; sourcePreferredColumns?: string[] } {
  const columns = new Set<string>();
  const sourcePreferredColumns = new Set<string>();
  const visit = (
    node: unknown,
    scope: Readonly<SourceScope>,
    aliasPrecedence: "none" | "source" | "result" = "none",
  ): void => {
    if (Array.isArray(node)) {
      node.forEach((item) => { visit(item, scope, aliasPrecedence); });
      return;
    }
    if (!isPlainObject(node)) {
      return;
    }
    if (node["type"] === "select") {
      const ctes = new Map(scope.ctes);
      if (Array.isArray(node["with"])) {
        node["with"].forEach((cte) => {
          if (isPlainObject(cte)) {
            visit(cte["stmt"], { ...scope, ctes });
            const name = _getIdentifierName(cte["name"]);
            if (name !== undefined) {
              ctes.set(name.toLowerCase(), Array.isArray(cte["columns"])
                ? _getColumnRefNames(cte["columns"])
                : _getResultNames(cte["stmt"]));
            }
          }
        });
      }
      const derivedTables = new Map<string, readonly string[]>();
      let hasBaseTable = false;
      if (Array.isArray(node["from"])) {
        node["from"].forEach((relation) => {
          if (!isPlainObject(relation)) {
            return;
          }
          const table = _getIdentifierName(relation["table"]);
          const name = _getIdentifierName(relation["as"]) ?? table;
          const expression = relation["expr"];
          const derivedColumns = isPlainObject(expression) && expression["ast"]
            ? _getResultNames(expression["ast"])
            : table === undefined ? undefined : ctes.get(table.toLowerCase());
          if (derivedColumns !== undefined && name !== undefined) {
            derivedTables.set(name.toLowerCase(), derivedColumns);
          } else if (table !== undefined) {
            hasBaseTable = true;
          }
        });
      }
      const aliases = new Set<string>();
      if (Array.isArray(node["columns"])) {
        node["columns"].forEach((column) => {
          if (isPlainObject(column) && isString(column["as"])) {
            aliases.add(column["as"].toLowerCase());
          }
        });
      }
      const selectScope = { ctes, derivedTables, aliases, hasBaseTable };
      Object.entries(node).forEach(([key, value]) => {
        if (key === "orderby" && Array.isArray(value)) {
          value.forEach((order) => {
            if (isPlainObject(order)) {
              const expression = order["expr"];
              visit(expression, selectScope,
                _getColumnRefName(expression) === undefined ? "source" : "result");
            }
          });
        } else if (key !== "with") {
          visit(value, selectScope, ["groupby", "having", "where"].includes(key) ? "source" : "none");
        }
      });
      return;
    }
    const name = _getColumnRefName(node);
    if (name !== undefined) {
      const table = _getIdentifierName(node["table"]);
      const isDerived = table !== undefined
        ? scope.derivedTables.has(table.toLowerCase())
        : (!scope.hasBaseTable && scope.derivedTables.size > 0)
          || Array.from(scope.derivedTables.values()).some((names) => {
            return names.some((derivedName) => derivedName.toLowerCase() === name.toLowerCase());
          });
      const isAlias = table === undefined && aliasPrecedence !== "none" && scope.aliases.has(name.toLowerCase());
      if (!isDerived) {
        if (!isAlias) {
          columns.add(name);
        } else if (aliasPrecedence === "source") {
          sourcePreferredColumns.add(name);
        }
      }
      return;
    }
    Object.values(node).forEach((value) => { visit(value, scope, aliasPrecedence); });
  };
  visit(ast, { ctes: new Map(), derivedTables: new Map(), aliases: new Set(), hasBaseTable: false });
  return {
    sourceColumns: Array.from(new Set([...columns, ...usingColumns])),
    ...(sourcePreferredColumns.size > 0
      ? { sourcePreferredColumns: Array.from(sourcePreferredColumns) }
      : {}),
  };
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
    const ast = PARSER.astify(sqlQuery, PARSER_OPTIONS);
    let readsEveryColumn = false;
    traverse(ast, (node) => {
      if (isPlainObject(node) && node["type"] === "column_ref" && node["column"] === "*") {
        readsEveryColumn = true;
      }
    });
    if (readsEveryColumn) {
      return { kind: "all" };
    }
    if (_hasNaturalJoin(ast)) {
      return { kind: "unknown" };
    }
    const referencedColumns = new Set(_getColumnRefNames(ast));
    const usingColumns = _getUsingColumns(ast);
    const columns = PARSER.columnList(sqlQuery, PARSER_OPTIONS)
      .map((entry) => {
        // An entry is `select::table::column`, and a name can hold `::`.
        return entry.split("::").slice(2).join("::");
      })
      .filter((columnName) => {
        return referencedColumns.has(columnName);
      });
    const aliases = _getAliases(ast);
    const hasReferencedAlias = [...columns, ...usingColumns].some((name) => {
      return aliases.some((alias) => alias.toLowerCase() === name.toLowerCase());
    });
    return {
      kind: "columns",
      columns: Array.from(new Set([...columns, ...usingColumns])),
      aliases,
      ...(hasReferencedAlias
        ? _getSourceColumns(ast, usingColumns)
        : {}),
    };
  } catch {
    return { kind: "unknown" };
  }
}
