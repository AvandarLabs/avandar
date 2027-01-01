import { isPlainObject } from "@avandar/utils";
import { isDataQueryKey } from "@/views/DataExplorerApp/useDataQuery/isDataQueryKey";
import { isDatasetRowQueryKey } from "@/views/DataManagerApp/DatasetMetaView/invalidateDatasetRowQueries/isDatasetRowQueryKey";
import type { QueryClient, QueryKey } from "@tanstack/react-query";

/**
 * Whether a data query reads a published copy. Its key names the revision it
 * reads, and finding locations never changes a published revision.
 */
function _isPublishedDataQueryKey(queryKey: QueryKey): boolean {
  const [queryAuth] = queryKey;
  return (
    isDataQueryKey(queryKey) &&
    isPlainObject(queryAuth) &&
    queryAuth.auth !== "workspace"
  );
}

/** Whether finding a dataset's locations can change the query's answer. */
function _isLocatableQueryKey(queryKey: QueryKey): boolean {
  return (
    queryKey[1] === "mapLayerData" ||
    (isDatasetRowQueryKey(queryKey) && !_isPublishedDataQueryKey(queryKey))
  );
}

/**
 * Forgets how old the rows, row summaries and map layers in the cache are,
 * and keeps their data. Call it when a cache saved by an earlier page is
 * restored: a run may have found locations since those rows were read, in the
 * moment before the page closed or while no page was open, and nothing saved
 * says so. Online, each is then read again when a view shows it. Offline, it
 * is shown as it is.
 */
export function expireRestoredRows(queryClient: QueryClient): void {
  // Not invalidated: an invalidated query is read again offline too, where
  // the read fails and its error can hide the saved answer.
  queryClient.setQueriesData(
    {
      predicate: ({ queryKey }) => {
        return _isLocatableQueryKey(queryKey);
      },
    },
    (data: unknown) => {
      return data;
    },
    { updatedAt: 0 },
  );
}
