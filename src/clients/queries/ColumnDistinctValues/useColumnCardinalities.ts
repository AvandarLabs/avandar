import { QueryClientContext, useQuery } from "@tanstack/react-query";
import { useContext } from "react";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { MAX_CARDINALITY_COLUMNS } from "@/clients/queries/ColumnDistinctValues/buildColumnCardinalitySql/buildColumnCardinalitySql";
import { runColumnCardinalityQuery } from "@/clients/queries/ColumnDistinctValues/runColumnCardinalityQuery/runColumnCardinalityQuery";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { QueryDataSource } from "$/models/queries/QueryDataSource/QueryDataSource";
import type { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import type { UseQueryResult } from "@tanstack/react-query";

/** Options for {@link useColumnCardinalities}. */
export type UseColumnCardinalitiesOptions = Readonly<{
  dataSource: QueryDataSource.T | undefined;
  columns: readonly QueryColumn.T[];
  filters?: StructuredQuery.FilterGroup;
  sourceColumns?: readonly QueryColumn.T[];
  enabled?: boolean;
}>;

/**
 * Queries non-blank distinct counts for up to `MAX_CARDINALITY_COLUMNS`
 * columns on a `QueryDataSource` in one DuckDB round-trip.
 *
 * Use to prefetch column cardinalities, for example so switching a map layer
 * to categorical color defaults immediately to the lowest-cardinality column.
 */
export function useColumnCardinalities(
  options: UseColumnCardinalitiesOptions,
): UseQueryResult<Map<QueryColumn.Id, number>> {
  const { dataSource, columns, filters, sourceColumns, enabled } = options;
  const queryClient = useContext(QueryClientContext) ?? AvaQueryClient;
  const cappedColumns = columns.slice(0, MAX_CARDINALITY_COLUMNS);
  const serializedFilters =
    filters && filters.rules.length > 0 ? JSON.stringify(filters) : "";

  return useQuery(
    {
      /* oxlint-disable-next-line @tanstack/query/exhaustive-deps --
         Keyed by primitive source/column/filter signatures so parent
         re-renders never refetch. */
      queryKey: [
        "columnCardinalities",
        dataSource?.id,
        cappedColumns.map(QueryColumn.getSourceColumnName),
        serializedFilters,
      ],
      enabled:
        enabled !== false &&
        dataSource !== undefined &&
        cappedColumns.length > 0,
      queryFn: ({ signal }) => {
        return runColumnCardinalityQuery({
          dataSource: dataSource!,
          columns: cappedColumns,
          filters,
          sourceColumns,
          signal,
        });
      },
    },
    queryClient,
  );
}
