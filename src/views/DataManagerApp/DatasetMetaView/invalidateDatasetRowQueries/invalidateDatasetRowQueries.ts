import { DatasetQueryClient } from "@/clients/datasets/DatasetQueryClient";
import { ConceptRecordValuesClient } from "@/clients/ontology/ConceptRecordValuesClient/ConceptRecordValuesClient";
import {
  COLUMN_CARDINALITIES_QUERY_KEY,
  COLUMN_DISTINCT_VALUES_QUERY_KEY,
} from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.constants";
import { COLUMN_DETAILS_QUERY_KEY } from "@/lib/agent/dataAgent/browser/readCachedColumnDetails/readCachedColumnDetails.constants";
import { isDataQueryKey } from "@/views/DataExplorerApp/useDataQuery/isDataQueryKey";
import type { QueryClient } from "@tanstack/react-query";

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
 * Marks every query that shows a dataset's rows stale, so the ones on screen
 * re-run against the rows a refresh just acquired: the dataset page's
 * preview, metadata and column summaries, every data query, every column
 * distinct-values and cardinality query, the column details the chat agent
 * read, and every case type record's field values. A data query's key names
 * its SQL, and a record value's key names its case type, not the datasets
 * either reads, so all of them are marked.
 */
export async function invalidateDatasetRowQueries(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({
      queryKey: [DatasetQueryClient.getClientName()],
    }),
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
    _restartColumnValueQueries({
      queryClient,
      queryKeyPrefix: COLUMN_DETAILS_QUERY_KEY,
    }),
    queryClient.invalidateQueries({
      queryKey: [ConceptRecordValuesClient.getClientName()],
    }),
  ]);
}
