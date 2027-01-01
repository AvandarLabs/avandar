import {
  COLUMN_CARDINALITIES_QUERY_KEY,
  COLUMN_DISTINCT_VALUES_QUERY_KEY,
} from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.constants";
import { isDataQueryKey } from "@/views/DataExplorerApp/useDataQuery/isDataQueryKey";
import type { QueryKey } from "@tanstack/react-query";

/**
 * The first part of the keys of every row query but a data query. The clients
 * are named, not imported: the app's entry reads this before any view loads,
 * and importing them would load the whole query engine with it.
 */
const ROW_QUERY_KEY_PREFIXES: readonly unknown[] = [
  "DatasetQueryClient",
  "ConceptRecordValuesClient",
  COLUMN_DISTINCT_VALUES_QUERY_KEY,
  COLUMN_CARDINALITIES_QUERY_KEY,
];

/**
 * Whether `invalidateDatasetRowQueries` marks the query with this key stale.
 * Lets a caller find the same queries first, such as to cancel the ones still
 * reading the rows from before a refresh.
 */
export function isDatasetRowQueryKey(queryKey: QueryKey): boolean {
  return (
    isDataQueryKey(queryKey) || ROW_QUERY_KEY_PREFIXES.includes(queryKey[0])
  );
}
