import { buildColumnDistinctValuesSql } from "@/clients/queries/ColumnDistinctValues/buildColumnDistinctValuesSql/buildColumnDistinctValuesSql";
import { makeColumnQueryRelation } from "@/clients/queries/ColumnDistinctValues/makeColumnQueryRelation";
import { parseColumnDistinctValuesRows } from "@/clients/queries/ColumnDistinctValues/parseColumnDistinctValuesRows/parseColumnDistinctValuesRows";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { QueryDataSource } from "$/models/queries/QueryDataSource/QueryDataSource";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type { NeededColumnsByDatasetId } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { ColumnDistinctValuesResult } from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.types";

type RunDistinctValuesQueryFn = (
  params: Readonly<{
    rawSql: string;
    workspaceId: Workspace.Id;
    signal?: AbortSignal;
    neededColumnsByDatasetId?: NeededColumnsByDatasetId;
  }>,
) => Promise<QueryResult.T<UnknownRow>>;

/** Options for {@link runColumnDistinctValuesQuery}. */
export type RunColumnDistinctValuesOptions = Readonly<{
  dataSource: QueryDataSource.T;
  column: QueryColumn.T;
  limit: number;
  search?: string;

  /** Keeps only these values, for example ones outside the top `limit`. */
  values?: readonly string[];
  filters?: StructuredQuery.FilterGroup;
  sourceColumns?: readonly QueryColumn.T[];
  signal?: AbortSignal;
  runQuery?: RunDistinctValuesQueryFn;
}>;

async function _defaultRunQuery(
  params: Parameters<RunDistinctValuesQueryFn>[0],
): Promise<QueryResult.T<UnknownRow>> {
  const { WorkspaceQuerySession } =
    await import("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession");
  return WorkspaceQuerySession.runQuery(params);
}

/**
 * Executes a DuckDB query returning the top distinct non-null values and row
 * counts for one column on a `QueryDataSource`.
 *
 * Reusable across any query consumer, such as categorical map classification
 * or filter value pickers.
 */
export async function runColumnDistinctValuesQuery(
  options: RunColumnDistinctValuesOptions,
): Promise<ColumnDistinctValuesResult> {
  const {
    dataSource,
    column,
    limit,
    search,
    values,
    filters,
    sourceColumns,
    signal,
    runQuery = _defaultRunQuery,
  } = options;
  const plan = makeColumnQueryRelation({
    dataSource,
    columns: [column],
    filters,
    sourceColumns,
  });
  const columnName = plan.columnNames[0]!;
  const relation =
    plan.type === "table"
      ? { type: "table" as const, tableName: plan.tableName, columnName }
      : { type: "subquery" as const, sourceSql: plan.sourceSql, columnName };
  const rawSql = buildColumnDistinctValuesSql({
    relation,
    dataType: column.baseColumn.dataType,
    limit,
    search,
    values,
  });
  const result = await runQuery({
    rawSql,
    workspaceId: dataSource.workspaceId,
    signal,
    neededColumnsByDatasetId: plan.neededColumnsByDatasetId,
  });
  return parseColumnDistinctValuesRows(result.data);
}
