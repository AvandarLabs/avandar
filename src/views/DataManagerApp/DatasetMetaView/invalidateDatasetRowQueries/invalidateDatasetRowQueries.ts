import { DatasetQueryClient } from "@/clients/datasets/DatasetQueryClient";
import { ConceptRecordValuesClient } from "@/clients/ontology/ConceptRecordValuesClient/ConceptRecordValuesClient";
import {
  COLUMN_CARDINALITIES_QUERY_KEY,
  COLUMN_DISTINCT_VALUES_QUERY_KEY,
} from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.constants";
import { isDataQueryKey } from "@/views/DataExplorerApp/useDataQuery/isDataQueryKey";
import type { QueryClient } from "@tanstack/react-query";

/**
 * The second part of the key of every count of a dataset's locations, after
 * `DatasetQueryClient`'s name. A count kept under it, such as how many
 * addresses are not located yet, is read again when the dataset's rows are,
 * even if its first read has not answered.
 */
export const LOCATION_COUNTS_QUERY_KEY = "locationCounts";

/**
 * Re-runs one family of column value queries. The cancel comes first because
 * invalidating alone lets a first request already in flight finish, and then
 * keeps the rows it read before the refresh as fresh data.
 */
async function _restartColumnValueQueries(
  options: Readonly<{ queryClient: QueryClient; queryKeyPrefix: string }>,
): Promise<void> {
  const { queryClient, queryKeyPrefix } = options;
  await queryClient.cancelQueries({ queryKey: [queryKeyPrefix] });
  await queryClient.invalidateQueries({ queryKey: [queryKeyPrefix] });
}

/**
 * Re-runs the dataset page's own queries. Location counts are canceled first,
 * for the reason `_restartColumnValueQueries` gives: a first count would keep
 * counting the addresses from before the refresh.
 */
async function _restartDatasetQueries(queryClient: QueryClient): Promise<void> {
  const clientName = DatasetQueryClient.getClientName();
  await queryClient.cancelQueries({
    queryKey: [clientName, LOCATION_COUNTS_QUERY_KEY],
  });
  await queryClient.invalidateQueries({ queryKey: [clientName] });
}

/**
 * Marks every query that shows a dataset's rows stale, so the ones on screen
 * re-run against the rows a refresh just acquired: the dataset page's
 * preview, metadata, column summaries and location counts, every data query,
 * every column distinct-values and cardinality query, and every case type
 * record's field values. A data query's key names its SQL, and a record
 * value's key names its case type, not the datasets either reads, so all of
 * them are marked.
 */
export async function invalidateDatasetRowQueries(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    _restartDatasetQueries(queryClient),
    queryClient.invalidateQueries({
      predicate: (query) => {
        return isDataQueryKey(query.queryKey);
      },
    }),
    _restartColumnValueQueries({
      queryClient,
      queryKeyPrefix: COLUMN_DISTINCT_VALUES_QUERY_KEY,
    }),
    _restartColumnValueQueries({
      queryClient,
      queryKeyPrefix: COLUMN_CARDINALITIES_QUERY_KEY,
    }),
    queryClient.invalidateQueries({
      queryKey: [ConceptRecordValuesClient.getClientName()],
    }),
  ]);
}
