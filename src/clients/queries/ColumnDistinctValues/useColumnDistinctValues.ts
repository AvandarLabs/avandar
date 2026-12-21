import { QueryClientContext, useQuery } from "@tanstack/react-query";
import { useContext } from "react";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { runColumnDistinctValuesQuery } from "@/clients/queries/ColumnDistinctValues/runColumnDistinctValuesQuery/runColumnDistinctValuesQuery";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { QueryDataSource } from "$/models/queries/QueryDataSource/QueryDataSource";
import type { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import type { ColumnDistinctValuesResult } from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.types";
import type { UseQueryResult } from "@tanstack/react-query";

/** Options for {@link useColumnDistinctValues}. */
export type UseColumnDistinctValuesOptions = Readonly<{
  dataSource: QueryDataSource.T | undefined;
  column: QueryColumn.T | undefined;
  limit: number;
  search?: string;
  filters?: StructuredQuery.FilterGroup;
  sourceColumns?: readonly QueryColumn.T[];
  enabled?: boolean;
}>;

/**
 * Queries the top distinct non-null values and counts for one column on a
 * `QueryDataSource`, cancelling stale requests automatically via `signal`.
 *
 * Reusable across any UI that needs distinct column values, such as the GIS
 * categorical color editor or filter value pickers.
 */
export function useColumnDistinctValues(
  options: UseColumnDistinctValuesOptions,
): UseQueryResult<ColumnDistinctValuesResult> {
  const {
    dataSource,
    column,
    limit,
    search,
    filters,
    sourceColumns,
    enabled,
  } = options;
  const queryClient = useContext(QueryClientContext) ?? AvaQueryClient;
  const serializedFilters =
    filters && filters.rules.length > 0 ? JSON.stringify(filters) : "";

  return useQuery(
    {
      /* oxlint-disable-next-line @tanstack/query/exhaustive-deps --
         Keyed by primitive source/column/filter signatures so parent
         re-renders never refetch. */
      queryKey: [
        "columnDistinctValues",
        dataSource?.id,
        column ? QueryColumn.getSourceColumnName(column) : undefined,
        column?.baseColumn.dataType,
        limit,
        search ?? "",
        serializedFilters,
      ],
      enabled:
        enabled !== false && dataSource !== undefined && column !== undefined,
      queryFn: ({ signal }) => {
        return runColumnDistinctValuesQuery({
          dataSource: dataSource!,
          column: column!,
          limit,
          search,
          filters,
          sourceColumns,
          signal,
        });
      },
    },
    queryClient,
  );
}
