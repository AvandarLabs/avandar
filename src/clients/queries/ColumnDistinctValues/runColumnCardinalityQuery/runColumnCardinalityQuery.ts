import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import {
  buildColumnCardinalitySql,
  MAX_CARDINALITY_COLUMNS,
} from "@/clients/queries/ColumnDistinctValues/buildColumnCardinalitySql/buildColumnCardinalitySql";
import { makeColumnQueryRelation } from "@/clients/queries/ColumnDistinctValues/makeColumnQueryRelation";
import { parseColumnCardinalityRow } from "@/clients/queries/ColumnDistinctValues/parseColumnCardinalityRow/parseColumnCardinalityRow";
import type { QueryDataSource } from "$/models/queries/QueryDataSource/QueryDataSource";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type { NeededColumnsByDatasetId } from "@/clients/qetl/QueryMediator/QueryMediator.types";

type RunCardinalityQueryFn = (
  params: Readonly<{
    rawSql: string;
    workspaceId: Workspace.Id;
    signal?: AbortSignal;
    neededColumnsByDatasetId?: NeededColumnsByDatasetId;
  }>,
) => Promise<QueryResult.T<UnknownRow>>;

/** Options for {@link runColumnCardinalityQuery}. */
export type RunColumnCardinalityOptions = Readonly<{
  dataSource: QueryDataSource.T;
  columns: readonly QueryColumn.T[];
  filters?: StructuredQuery.FilterGroup;
  sourceColumns?: readonly QueryColumn.T[];
  signal?: AbortSignal;
  runQuery?: RunCardinalityQueryFn;
}>;

async function _defaultRunQuery(
  params: Parameters<RunCardinalityQueryFn>[0],
): Promise<QueryResult.T<UnknownRow>> {
  const { WorkspaceQuerySession } = await import(
    "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession"
  );
  return WorkspaceQuerySession.runQuery(params);
}

/** Deduplicates by source column name, sorts alphabetically, and caps at 50. */
export function sortUniqueCardinalityColumns(
  columns: readonly QueryColumn.T[],
): QueryColumn.T[] {
  const bySourceName = new Map<string, QueryColumn.T>();
  columns.forEach((column) => {
    const sourceName = QueryColumn.getSourceColumnName(column);
    if (!bySourceName.has(sourceName)) {
      bySourceName.set(sourceName, column);
    }
  });
  return [...bySourceName.entries()]
    .sort(([nameA], [nameB]) => {
      return nameA.localeCompare(nameB);
    })
    .slice(0, MAX_CARDINALITY_COLUMNS)
    .map(([, column]) => {
      return column;
    });
}

/**
 * Executes a single DuckDB query returning JSON-safe non-blank distinct counts
 * keyed by source column name for up to `MAX_CARDINALITY_COLUMNS` columns on a
 * `QueryDataSource`.
 *
 * Use when ranking candidate columns by cardinality, for example to pick a
 * sensible default categorical column.
 */
export async function runColumnCardinalityQuery(
  options: RunColumnCardinalityOptions,
): Promise<Record<string, number>> {
  const {
    dataSource,
    columns,
    filters,
    sourceColumns,
    signal,
    runQuery = _defaultRunQuery,
  } = options;
  const sortedColumns = sortUniqueCardinalityColumns(columns);
  if (sortedColumns.length === 0) {
    return {};
  }
  const plan = makeColumnQueryRelation({
    dataSource,
    columns: sortedColumns,
    filters,
    sourceColumns,
  });
  const relation =
    plan.type === "table"
      ? { type: "table" as const, tableName: plan.tableName }
      : { type: "subquery" as const, sourceSql: plan.sourceSql };
  const rawSql = buildColumnCardinalitySql({
    relation,
    columns: plan.columnNames.map((columnName, index) => {
      return { index, columnName };
    }),
  });
  const result = await runQuery({
    rawSql,
    workspaceId: dataSource.workspaceId,
    signal,
    neededColumnsByDatasetId: plan.neededColumnsByDatasetId,
  });
  return parseColumnCardinalityRow({
    row: result.data[0],
    columnNames: sortedColumns.map(QueryColumn.getSourceColumnName),
  });
}
