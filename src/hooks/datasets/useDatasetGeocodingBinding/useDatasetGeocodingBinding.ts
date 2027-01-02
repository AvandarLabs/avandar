import { useQuery } from "@avandar/query-hooks";
import { useQueryClient } from "@tanstack/react-query";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import { useLocationScopeToken } from "@/hooks/datasets/useLocationScopeToken/useLocationScopeToken";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";

/**
 * A dataset's location settings, as `useDatasetGeocodingBinding` reads them.
 */
export type DatasetGeocodingBindingState = {
  /**
   * Undefined for a dataset that was never set up, and whenever the settings
   * are not known: while loading, after a failed read, and once the person
   * can no longer read the dataset.
   */
  binding: DatasetGeocodingBinding.T | undefined;
  /** Whether a read that can still answer is under way. */
  isLoading: boolean;
};

/**
 * Reads the settings a dataset's addresses are located with: the address
 * columns, the country, and who agreed to it. For example, a dataset's page
 * shows them, and a count of addresses not located yet reads the same columns.
 *
 * Shares its cache entry with the query engine. Settings are returned only
 * while this session's access to them holds, so a caller that stays mounted
 * loses them the moment the person signs out or loses the dataset.
 */
export function useDatasetGeocodingBinding(
  datasetId: Dataset.Id,
): DatasetGeocodingBindingState {
  const workspaceId = useCurrentWorkspace().id;
  const queryClient = useQueryClient();
  // Renders again as soon as access changes, before the query reports it.
  const scopeToken = useLocationScopeToken({ datasetId, workspaceId });
  const settingsQuery = CatalogReads.getGeocodingBindingQuery(datasetId);
  const [data, , { fetchStatus, isError }] = useQuery({
    ...settingsQuery,
    // Signing in again turns a reader that stayed mounted back on.
    enabled: scopeToken !== undefined,
  });
  const liveQuery = queryClient
    .getQueryCache()
    .find({ queryKey: settingsQuery.queryKey, exact: true });
  const proof =
    liveQuery === undefined ? undefined : LocationSnapshots.getProof(liveQuery);
  // `null` says the dataset was never set up. `undefined` says nothing.
  const verifiedSettings =
    data === undefined ||
    isError ||
    scopeToken === undefined ||
    proof?.workspaceId !== workspaceId
      ? undefined
      : settingsQuery.select(data);
  return {
    binding: verifiedSettings ?? undefined,
    // A read paused offline or while the page is hidden goes on by itself.
    isLoading: fetchStatus !== "idle" && verifiedSettings === undefined,
  };
}
