import { useQuery } from "@avandar/query-hooks";
import { prop, where } from "@avandar/utils";
import { useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { DatasetQueryClient } from "@/clients/datasets/DatasetQueryClient";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { useDatasetGeocodingBinding } from "@/hooks/datasets/useDatasetGeocodingBinding/useDatasetGeocodingBinding";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { LocationReadScopeGuard } from "@/lib/datasetLocations/LocationReadScopeGuard/LocationReadScopeGuard";
import { getLocationAddressColumns } from "@/lib/locations/getLocationAddressColumns/getLocationAddressColumns";
import { LOCATION_COUNTS_QUERY_KEY } from "@/views/DataManagerApp/DatasetMetaView/invalidateDatasetRowQueries/invalidateDatasetRowQueries";
import { getCountryNameFromCodeAndLanguage } from "@/views/DataManagerApp/FindLocationsModal/countryOptions/countryOptionHelpers";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { LocationSnapshotConsumptionProof } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { CollectAddressChainsOptions } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { QueryClient } from "@tanstack/react-query";

/** How many of a located dataset's addresses have no found location yet. */
export type MissingLocationCount = {
  /**
   * 0 whenever there is no current count: before the first one, while
   * counting again, after a failed one, for a dataset with no location
   * settings, and while an address column is missing. So 0 is a reason to
   * offer nothing, and never proof that every address was located.
   */
  missingAddressCount: number;
  /** Whether a count, or something it needs, is still being read. */
  isLoading: boolean;
};

/** The addresses to look through: which dataset and columns, and where. */
type CountedAddresses = Omit<
  CollectAddressChainsOptions,
  "onlyMissing" | "limit"
> & {
  workspaceId: Workspace.Id;
};

/** What a count is made from, as far as it is known. */
type CountInputs = {
  /** Undefined while there is nothing to count, or not all of it is known. */
  addresses: CountedAddresses | undefined;
  bindingRevision: string | null;
  isLoading: boolean;
};

/** What to count, and the verified settings it is counted for. */
type CountMissingAddressesOptions = Readonly<{
  addresses: CountedAddresses | undefined;
  bindingRevision: string | null;
  isScopeCurrent: () => boolean;
  queryClient: QueryClient;
  signal: AbortSignal;
}>;

/** What the cache can vouch for about a dataset's settings at this moment. */
function _getBindingProof(
  options: Readonly<{ datasetId: Dataset.Id; queryClient: QueryClient }>,
): LocationSnapshotConsumptionProof | undefined {
  const { datasetId, queryClient } = options;
  const { queryKey, select } =
    CatalogReads.getGeocodingBindingQuery(datasetId);
  const query = queryClient.getQueryCache().find({ queryKey, exact: true });
  const binding = queryClient.getQueryData<DatasetGeocodingBinding.T | null>(
    queryKey,
  );
  if (query === undefined || binding === undefined || !select(binding)) {
    return undefined;
  }
  const proof = LocationSnapshots.getProof(query);
  return proof === undefined
    ? undefined
    : LocationSnapshots.makeConsumptionProofFromSnapshotProof(proof);
}

async function _countMissingAddresses(
  options: CountMissingAddressesOptions,
): Promise<{ missingAddressCount: number }> {
  const { addresses, bindingRevision, isScopeCurrent, queryClient, signal } =
    options;
  signal.throwIfAborted();
  const bindingProof =
    addresses === undefined
      ? undefined
      : _getBindingProof({ datasetId: addresses.datasetId, queryClient });
  if (
    addresses === undefined ||
    bindingProof === undefined ||
    bindingProof.bindingRevision !== bindingRevision
  ) {
    throw new LocationReadScopeError("dataset-epoch-mismatch");
  }
  const { missingAddressCount } =
    await WorkspaceQuerySession.collectAddressChains({
      ...addresses,
      onlyMissing: true,
      limit: 0,
    });
  signal.throwIfAborted();
  // The settings or the access can be withdrawn before the page renders it.
  if (
    !isScopeCurrent() ||
    !LocationSnapshots.isConsumptionProofCurrent(bindingProof)
  ) {
    throw new LocationReadScopeError("dataset-epoch-mismatch");
  }
  // Only the count is kept. A run reads the addresses again when it starts.
  return { missingAddressCount };
}

/**
 * Whether to count again at once. Settings read again while a count was under
 * way, such as on a reconnect, end that count even when they did not change,
 * and then nothing else would start another one. Without the settings, the
 * next try ends before it reads any address.
 */
function _shouldCountAgain(failureCount: number, error: Error): boolean {
  return (
    error instanceof LocationReadScopeError &&
    error.code === "dataset-epoch-mismatch" &&
    failureCount < 3
  );
}

/**
 * The stored names of the settings' address columns, most specific first.
 * Undefined until the dataset's current columns are known to hold all of them,
 * so nothing is ever counted from only some of an address's columns.
 */
function useStoredAddressColumnNames(
  options: Readonly<{
    binding: DatasetGeocodingBinding.T | undefined;
    datasetId: Dataset.Id;
  }>,
): { storedNames: string[] | undefined; isFetching: boolean } {
  const { binding, datasetId } = options;
  const [columns, , { isError, isFetching }] = DatasetColumnClient.useGetAll(
    where("dataset_id", "eq", datasetId),
  );
  const areColumnsCurrent =
    !isError &&
    !isFetching &&
    columns?.every((column) => {
      return column.datasetId === datasetId;
    });
  if (binding === undefined || columns === undefined || !areColumnsCurrent) {
    return { storedNames: undefined, isFetching };
  }
  const { addressColumns, missingColumnCount } = getLocationAddressColumns({
    addressColumnIds: binding.addressColumnIds,
    columns,
  });
  const hasEveryColumn = missingColumnCount === 0 && addressColumns.length > 0;
  return {
    storedNames: hasEveryColumn
      ? addressColumns.map(prop("originalName"))
      : undefined,
    isFetching,
  };
}

/** The access the person has now, and a check of whether it still holds. */
function useAccessScope(
  options: Readonly<{ datasetId: Dataset.Id; workspaceId: Workspace.Id }>,
): { scopeToken: string | undefined; isScopeCurrent: () => boolean } {
  const getScopeToken = () => {
    return LocationReadScopeGuard.getToken(options);
  };
  const scopeToken = useSyncExternalStore(
    LocationReadScope.subscribe,
    getScopeToken,
    getScopeToken,
  );
  return {
    scopeToken,
    isScopeCurrent: () => {
      return getScopeToken() === scopeToken;
    },
  };
}

function useCountInputs(
  options: Readonly<{ datasetId: Dataset.Id; workspaceId: Workspace.Id }>,
): CountInputs {
  const { datasetId, workspaceId } = options;
  const { binding, isLoading: isBindingLoading } =
    useDatasetGeocodingBinding(datasetId);
  const { storedNames, isFetching: isFetchingColumns } =
    useStoredAddressColumnNames({ binding, datasetId });
  return {
    addresses:
      binding === undefined || storedNames === undefined
        ? undefined
        : {
            workspaceId,
            datasetId,
            addressColumnOriginalNames: storedNames,
            countryName: getCountryNameFromCodeAndLanguage(binding),
          },
    bindingRevision: LocationSnapshots.getBindingRevision(binding),
    isLoading: isBindingLoading || (binding !== undefined && isFetchingColumns),
  };
}

/**
 * Counts a located dataset's addresses that have no found location, such as
 * ones a refresh just brought in, so a prompt can offer to find just those.
 *
 * Reads the dataset on this device through the query engine, and sends no
 * address anywhere. Refreshing the dataset's rows counts again. The count goes
 * back to 0 as soon as the settings, the columns or the person's access change.
 */
export function useMissingLocationCount(
  datasetId: Dataset.Id,
): MissingLocationCount {
  const workspaceId = useCurrentWorkspace().id;
  const queryClient = useQueryClient();
  const inputs = useCountInputs({ datasetId, workspaceId });
  const { addresses, bindingRevision } = inputs;
  const { scopeToken, isScopeCurrent } = useAccessScope({
    datasetId,
    workspaceId,
  });
  const canCount = scopeToken !== undefined && addresses !== undefined;
  const [counted, , { isError, isFetching }] = useQuery({
    queryKey: [
      DatasetQueryClient.getClientName(),
      LOCATION_COUNTS_QUERY_KEY,
      "missing",
      workspaceId,
      datasetId,
      scopeToken,
      bindingRevision,
      addresses?.addressColumnOriginalNames,
    ],
    queryFn: ({ signal }) => {
      return _countMissingAddresses({
        addresses,
        bindingRevision,
        isScopeCurrent,
        queryClient,
        signal,
      });
    },
    enabled: canCount,
    retry: _shouldCountAgain,
    retryDelay: 0,
    meta: { persist: false },
  });
  const isCountShown = canCount && !isError && !isFetching;
  return {
    missingAddressCount: isCountShown ? (counted?.missingAddressCount ?? 0) : 0,
    isLoading: inputs.isLoading || (canCount && isFetching),
  };
}
