import { Parser } from "node-sql-parser";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn.ts";
import { normalizeQueryFilters } from "$/models/queries/StructuredQuery/normalizeQueryFilters/normalizeQueryFilters.ts";
import {
  parseHavingNode,
  parseWhereNode,
} from "$/models/queries/StructuredQuery/sqlToStructuredQuery/parseFilterClauses.ts";
import { columnRefName } from "$/models/queries/StructuredQuery/sqlToStructuredQuery/sqlAstReaders.ts";
import type {
  ColumnNameQueryFilterGroup,
  ColumnNameQueryFilterRule,
  QueryFilterGroup,
} from "$/models/queries/StructuredQuery/QueryFilter.types.ts";
import type { SqlFailedMappingReason } from "$/models/queries/StructuredQuery/sqlToStructuredQuery/SqlFailedMappingReason.types.ts";

/** Parses SQL into a single SELECT AST or returns failure reasons. */
export function parseSingleSelectAst(
  sql: string,
  unmappedReasons: SqlFailedMappingReason[],
):
  | { ast: Record<string, unknown>; fatalReasons?: undefined }
  | { ast?: undefined; fatalReasons: SqlFailedMappingReason[] } {
  const trimmed = sql.trim();
  if (trimmed.length === 0) {
    return { fatalReasons: [{ code: "sqlEmpty" }] };
  }
  let parsedAst: unknown;
  try {
    parsedAst = new Parser().astify(trimmed, { database: "postgresql" });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { fatalReasons: [{ code: "sqlUnparseable", message }] };
  }
  if (Array.isArray(parsedAst)) {
    if (parsedAst.length !== 1) {
      unmappedReasons.push({ code: "multipleStatements" });
    }
    parsedAst = parsedAst[0];
  }
  const ast = parsedAst as Record<string, unknown> | null;
  if (!ast || ast.type !== "select") {
    return { fatalReasons: [{ code: "onlySelectSupported" }] };
  }
  return { ast };
}

/** Records unmapped reasons for unsupported SELECT-level clauses. */
export function collectUnsupportedSelectFlags(
  ast: Record<string, unknown>,
  unmappedReasons: SqlFailedMappingReason[],
): void {
  if (ast.with) {
    unmappedReasons.push({ code: "ctesUnsupported" });
  }
  const distinctType =
    ast.distinct &&
    typeof ast.distinct === "object" &&
    "type" in (ast.distinct as Record<string, unknown>)
      ? (ast.distinct as { type: unknown }).type
      : ast.distinct;
  if (distinctType) {
    unmappedReasons.push({ code: "distinctUnsupported" });
  }
  if (ast._next || ast.set_op) {
    unmappedReasons.push({ code: "setOperationUnsupported" });
  }
}

function _findOrderByColumn({
  colName,
  queryColumns,
}: {
  colName: string;
  queryColumns: readonly QueryColumn.T[];
}): QueryColumn.T | undefined {
  const outputMatches = queryColumns.filter((column) => {
    return QueryColumn.getDerivedColumnName(column) === colName;
  });
  const candidates =
    outputMatches.length > 0
      ? outputMatches
      : queryColumns.filter((column) => {
          return (
            column.baseColumn.name === colName &&
            (column.aggregation === undefined ||
              column.aggregation === "none" ||
              column.aggregation === "group_by")
          );
        });
  return candidates.length === 1 ? candidates[0] : undefined;
}

/** Maps a single-column ORDER BY clause to a selected column and direction. */
export function parseOrderByClause(options: {
  orderbyClause: unknown;
  queryColumns: readonly QueryColumn.T[];
  unmappedReasons: SqlFailedMappingReason[];
}): {
  orderByColumn: QueryColumn.Id | undefined;
  orderByDirection: "asc" | "desc" | undefined;
} {
  const { orderbyClause, queryColumns, unmappedReasons } = options;
  if (!Array.isArray(orderbyClause) || orderbyClause.length === 0) {
    return { orderByColumn: undefined, orderByDirection: undefined };
  }
  if (orderbyClause.length > 1) {
    unmappedReasons.push({ code: "orderByMultipleColumns" });
  }
  const first = orderbyClause[0] as { type?: string; expr?: unknown };
  const colName = columnRefName(first.expr);
  if (!colName) {
    return { orderByColumn: undefined, orderByDirection: undefined };
  }
  const matchCol = _findOrderByColumn({ colName, queryColumns });
  if (!matchCol) {
    unmappedReasons.push({
      code: "orderByColumnNotSelected",
      columnName: colName,
    });
    return { orderByColumn: undefined, orderByDirection: undefined };
  }
  const dir = String(first.type ?? "").toLowerCase();
  return {
    orderByColumn: matchCol.id,
    orderByDirection: dir === "desc" ? "desc" : "asc",
  };
}

/**
 * Extracts LIMIT and OFFSET numbers from node-sql-parser's limit clause.
 * Handles both Postgres (`LIMIT n OFFSET m`) and MySQL (`LIMIT m, n`) forms.
 */
export function parseLimitAndOffset(rawLimitClause: unknown): {
  limit: number | undefined;
  offset: number | undefined;
} {
  const limitClause = rawLimitClause as {
    value?: unknown[];
    seperator?: string;
  } | null;
  if (!limitClause || !Array.isArray(limitClause.value)) {
    return { limit: undefined, offset: undefined };
  }
  const limitValues = limitClause.value;
  if (limitValues.length === 1) {
    const limitValue = Number((limitValues[0] as { value?: unknown }).value);
    return {
      limit: Number.isNaN(limitValue) ? undefined : limitValue,
      offset: undefined,
    };
  }
  if (limitValues.length !== 2) {
    return { limit: undefined, offset: undefined };
  }
  const firstNum = Number((limitValues[0] as { value?: unknown }).value);
  const secondNum = Number((limitValues[1] as { value?: unknown }).value);
  const validFirst = Number.isNaN(firstNum) ? undefined : firstNum;
  const validSecond = Number.isNaN(secondNum) ? undefined : secondNum;
  return (limitClause.seperator ?? "") === ","
    ? { offset: validFirst, limit: validSecond }
    : { limit: validFirst, offset: validSecond };
}

function _toFilterGroup(
  parsed: ColumnNameQueryFilterGroup | ColumnNameQueryFilterRule | undefined,
): ColumnNameQueryFilterGroup {
  if (!parsed) {
    return { type: "group", combinator: "AND", rules: [] };
  }
  return parsed.type === "group"
    ? parsed
    : { type: "group", combinator: "AND", rules: [parsed] };
}

type ParseNormalizedFilterClausesOptions = {
  whereNode: unknown;
  havingNode: unknown;
  sourceColumns: readonly QueryColumn.T[];
  queryColumns: readonly QueryColumn.T[];
  unmappedReasons: SqlFailedMappingReason[];
};

/** Parses WHERE and HAVING AST nodes against query columns. */
export function parseNormalizedFilterClauses(
  options: ParseNormalizedFilterClausesOptions,
): { filters: QueryFilterGroup; having: QueryFilterGroup } {
  const { unmappedReasons } = options;
  const filters = _toFilterGroup(
    options.whereNode
      ? parseWhereNode(options.whereNode, unmappedReasons)
      : undefined,
  );
  const having = _toFilterGroup(
    options.havingNode
      ? parseHavingNode(options.havingNode, unmappedReasons)
      : undefined,
  );
  const columnIdFilters = normalizeQueryFilters({
    filter: filters,
    columns: options.sourceColumns,
    clause: "where",
  });
  const columnIdHaving = normalizeQueryFilters({
    filter: having,
    columns: options.queryColumns.filter((column) => {
      return column.aggregation !== "none" && column.aggregation !== undefined;
    }),
    clause: "having",
  });
  columnIdFilters.issues.forEach(() => {
    unmappedReasons.push({
      code: "whereUnsupportedNode",
      nodeType: "unresolved column",
    });
  });
  columnIdHaving.issues.forEach(() => {
    unmappedReasons.push({
      code: "havingUnsupportedNode",
      nodeType: "unresolved projection",
    });
  });
  return { filters: columnIdFilters.filter, having: columnIdHaving.filter };
}
