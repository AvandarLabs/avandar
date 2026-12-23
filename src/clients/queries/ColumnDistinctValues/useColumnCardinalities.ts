import { QueryClientContext, useQuery } from "@tanstack/react-query";
import { useContext, useMemo } from "react";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { COLUMN_CARDINALITIES_QUERY_KEY } from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.constants";
import { makeFilterKeyFromFilters } from "@/clients/queries/ColumnDistinctValues/makeFilterKeyFromFilters";
import {
  runColumnCardinalityQuery,
  sortUniqueCardinalityColumns,
} from "@/clients/queries/ColumnDistinctValues/runColumnCardinalityQuery/runColumnCardinalityQuery";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { QueryDataSource } from "$/models/queries/QueryDataSource/QueryDataSource";
import type { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import type { UseQueryResult } from "@tanstack/react-query";

export { COLUMN_CARDINALITIES_QUERY_KEY };

/** Options for {@link useColumnCardinalities}. */
export type UseColumnCardinalitiesOptions = Readonly<{
  dataSource: QueryDataSource.T | undefined;
  columns: readonly QueryColumn.T[];
  filters?: StructuredQuery.FilterGroup;
  sourceColumns?: readonly QueryColumn.T[];
  hasPendingFilters?: boolean;
  enabled?: boolean;
}>;

/**
 * Reads a column's count from its own key only. JSON hydration restores plain
 * objects with the default prototype, so an inherited member such as
 * `constructor` would otherwise read as a count.
 */
function _readOwnCount(
  options: Readonly<{
    countsBySourceName: Record<string, number>;
    sourceName: string;
  }>,
): number | undefined {
  const { countsBySourceName, sourceName } = options;
  if (!Object.hasOwn(countsBySourceName, sourceName)) {
    return undefined;
  }
  const count = countsBySourceName[sourceName];
  return typeof count === "number" ? count : undefined;
}

function _mapCountsByColumnId(
  options: Readonly<{
    countsBySourceName: Record<string, number>;
    columnIdNamePairs: ReadonlyArray<readonly [QueryColumn.Id, string]>;
  }>,
): ReadonlyMap<QueryColumn.Id, number> {
  const countsById = new Map<QueryColumn.Id, number>();
  options.columnIdNamePairs.forEach(([columnId, sourceName]) => {
    const count = _readOwnCount({
      countsBySourceName: options.countsBySourceName,
      sourceName,
    });
    if (count !== undefined) {
      countsById.set(columnId, count);
    }
  });
  return countsById;
}

/** Builds the `select` function that maps source counts to column ids. */
function _makeSelectCountsByColumnId(
  columnIdNamePairs: ReadonlyArray<readonly [QueryColumn.Id, string]>,
): (
  countsBySourceName: Record<string, number>,
) => ReadonlyMap<QueryColumn.Id, number> {
  return (countsBySourceName) => {
    return _mapCountsByColumnId({ countsBySourceName, columnIdNamePairs });
  };
}

function _toColumnIdNamePairs(
  columns: readonly QueryColumn.T[],
): ReadonlyArray<readonly [QueryColumn.Id, string]> {
  return columns.map((column) => {
    return [column.id, QueryColumn.getSourceColumnName(column)] as const;
  });
}

/**
 * Queries non-blank distinct counts for up to `MAX_CARDINALITY_COLUMNS`
 * columns on a `QueryDataSource` in one DuckDB round-trip.
 *
 * The cached payload is a JSON-safe `Record<string, number>` keyed by sorted
 * source column name so cache hydration and cross-layer reuse remain safe.
 * Observers receive a `ReadonlyMap<QueryColumn.Id, number>` via `select`.
 */
export function useColumnCardinalities(
  options: UseColumnCardinalitiesOptions,
): UseQueryResult<ReadonlyMap<QueryColumn.Id, number>> {
  const { dataSource, columns, filters, sourceColumns, hasPendingFilters } =
    options;
  const queryClient = useContext(QueryClientContext) ?? AvaQueryClient;
  const sortedColumns = useMemo(() => {
    return sortUniqueCardinalityColumns(columns);
  }, [columns]);
  const columnIdNamePairs = useMemo(() => {
    return _toColumnIdNamePairs(columns);
  }, [columns]);
  const selectCountsByColumnId = useMemo(() => {
    return _makeSelectCountsByColumnId(columnIdNamePairs);
  }, [columnIdNamePairs]);
  return useQuery(
    {
      /* oxlint-disable-next-line @tanstack/query/exhaustive-deps --
         Keyed by primitive source/sorted-column/filter signatures so parent
         re-renders or queryColumns reordering never refetch. */
      queryKey: [
        COLUMN_CARDINALITIES_QUERY_KEY,
        dataSource?.id,
        sortedColumns.map(QueryColumn.getSourceColumnName),
        makeFilterKeyFromFilters({ filters, hasPendingFilters }),
      ],
      enabled:
        options.enabled !== false &&
        !hasPendingFilters &&
        dataSource !== undefined &&
        sortedColumns.length > 0,
      queryFn: ({ signal }) => {
        return runColumnCardinalityQuery({
          dataSource: dataSource!,
          columns: sortedColumns,
          filters,
          sourceColumns,
          signal,
        });
      },
      // Structural sharing copies a changed payload with `copy[key] = value`
      // into a plain object, which drops an own `__proto__` count. Passing the
      // parsed payload through unchanged keeps the count.
      structuralSharing: false,
      select: selectCountsByColumnId,
    },
    queryClient,
  );
}
