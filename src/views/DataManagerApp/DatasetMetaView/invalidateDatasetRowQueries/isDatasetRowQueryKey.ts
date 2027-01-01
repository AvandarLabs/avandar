import { DatasetQueryClient } from "@/clients/datasets/DatasetQueryClient";
import { ConceptRecordValuesClient } from "@/clients/ontology/ConceptRecordValuesClient/ConceptRecordValuesClient";
import {
  COLUMN_CARDINALITIES_QUERY_KEY,
  COLUMN_DISTINCT_VALUES_QUERY_KEY,
} from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.constants";
import { isDataQueryKey } from "@/views/DataExplorerApp/useDataQuery/isDataQueryKey";
import type { QueryKey } from "@tanstack/react-query";

/**
 * Whether `invalidateDatasetRowQueries` marks the query with this key stale.
 * Lets a caller find the same queries first, such as to cancel the ones still
 * reading the rows from before a refresh.
 */
export function isDatasetRowQueryKey(queryKey: QueryKey): boolean {
  const prefixes: readonly unknown[] = [
    DatasetQueryClient.getClientName(),
    ConceptRecordValuesClient.getClientName(),
    COLUMN_DISTINCT_VALUES_QUERY_KEY,
    COLUMN_CARDINALITIES_QUERY_KEY,
  ];
  return isDataQueryKey(queryKey) || prefixes.includes(queryKey[0]);
}
