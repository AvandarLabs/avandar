import { QueryClientContext, useQuery } from "@tanstack/react-query";
import { useContext } from "react";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { COLUMN_DISTINCT_VALUES_QUERY_KEY } from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.constants";
import { runColumnDistinctValuesQuery } from "@/clients/queries/ColumnDistinctValues/runColumnDistinctValuesQuery/runColumnDistinctValuesQuery";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { QueryDataSource } from "$/models/queries/QueryDataSource/QueryDataSource";
import type { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import type { ColumnDistinctValuesResult } from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.types";
import type { UseQueryResult } from "@tanstack/react-query";

export { COLUMN_DISTINCT_VALUES_QUERY_KEY };

/** Options for {@link useColumnDistinctValues}. */
export type UseColumnDistinctValuesOptions = Readonly<{
  dataSource: QueryDataSource.T | undefined;
  column: QueryColumn.T | undefined;
  limit: number;
  search?: string;

  /** Keeps only these values, for example ones outside the top `limit`. */
  values?: readonly string[];
  filters?: StructuredQuery.FilterGroup;
  sourceColumns?: readonly QueryColumn.T[];
  hasPendingFilters?: boolean;
  enabled?: boolean;
}>;

function _serializeFilterKey(
  options: Readonly<{
    filters: StructuredQuery.FilterGroup | undefined;
    hasPendingFilters: boolean | undefined;
  }>,
): string {
  if (options.hasPendingFilters) {
    return "pending-filters";
  }
  return options.filters && options.filters.rules.length > 0
    ? JSON.stringify(options.filters)
    : "";
}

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
  const { dataSource, column, limit, search, values, filters, sourceColumns } =
    options;
  const queryClient = useContext(QueryClientContext) ?? AvaQueryClient;
  const serializedFilters = _serializeFilterKey({
    filters,
    hasPendingFilters: options.hasPendingFilters,
  });
  const isEnabled =
    options.enabled !== false &&
    !options.hasPendingFilters &&
    dataSource !== undefined &&
    column !== undefined;

  return useQuery(
    {
      /* oxlint-disable-next-line @tanstack/query/exhaustive-deps --
         Keyed by primitive source/column/filter signatures so parent
         re-renders never refetch. */
      queryKey: [
        COLUMN_DISTINCT_VALUES_QUERY_KEY,
        dataSource?.id,
        column ? QueryColumn.getSourceColumnName(column) : undefined,
        column?.baseColumn.dataType,
        limit,
        search ?? "",
        serializedFilters,
        ...(values ? [values] : []),
      ],
      enabled: isEnabled,
      queryFn: ({ signal }) => {
        return runColumnDistinctValuesQuery({
          dataSource: dataSource!,
          column: column!,
          limit,
          search,
          values,
          filters,
          sourceColumns,
          signal,
        });
      },
    },
    queryClient,
  );
}
