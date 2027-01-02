import { useQuery } from "@avandar/query-hooks";
import { notifyManager, useQueryClient } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";
import { DatasetQueryClient } from "@/clients/datasets/DatasetQueryClient";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScopeError } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import { getDatasetFoundEpoch } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotState";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { useDatasetGeocodingBinding } from "@/hooks/datasets/useDatasetGeocodingBinding/useDatasetGeocodingBinding";
import { useLocationScopeToken } from "@/hooks/datasets/useLocationScopeToken/useLocationScopeToken";
import { useCurrentLocationColumns } from "@/hooks/datasets/useMissingLocationCount/useCurrentLocationColumns";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { isLocationAccessRefusal } from "@/lib/datasetLocations/isLocationAccessRefusal/isLocationAccessRefusal";
import { LocationReadScopeGuard } from "@/lib/datasetLocations/LocationReadScopeGuard/LocationReadScopeGuard";
import { Logger } from "@/utils/Logger";
import { LOCATION_COUNTS_QUERY_KEY } from "@/views/DataManagerApp/DatasetMetaView/invalidateDatasetRowQueries/invalidateDatasetRowQueries";
import { getCountryNameFromCodeAndLanguage } from "@/views/DataManagerApp/FindLocationsModal/countryOptions/countryOptionHelpers";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { LocationSnapshotConsumptionProof } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { CollectAddressChainsOptions } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { Query, QueryClient } from "@tanstack/react-query";

/** How many of a located dataset's addresses have no found location yet. */
export type MissingLocationCount = {
  /**
   * 0 whenever there is no current count: before the first one, while
   * counting again, after a failed one, for a dataset with no location
   * settings, and while a column the settings name is missing. So 0 is a
   * reason to offer nothing, and never proof that every address was located.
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
type CountInputs = Readonly<{
  /** Undefined while there is nothing to count, or not all of it is known. */
  addresses: CountedAddresses | undefined;
  bindingRevision: string | null;
  /**
   * Which verification of the settings this is. It moves on whenever they
   * have to be read again, such as on a reconnect, even if they come back the
   * same. Undefined while no settings are verified.
   */
  settingsEpoch: number | undefined;
  isLoading: boolean;
}>;

/**
 * What the cache keeps of a count. The number is undefined for a dataset that
 * could not be counted, such as one whose address column has a new header.
 */
type CachedCount = Readonly<{
  missingAddressCount: number | undefined;
  foundEpoch?: number;
}>;

/** What to count, and the means to check that it is still current. */
type CountMissingAddressesOptions = {
  inputs: CountInputs;
  isScopeCurrent: () => boolean;
  queryClient: QueryClient;
  signal: AbortSignal;
};

/** What the cache can vouch for about a dataset's settings at this moment. */
function _getBindingProof(
  options: Readonly<{ datasetId: Dataset.Id; queryClient: QueryClient }>,
): LocationSnapshotConsumptionProof | undefined {
  const { datasetId, queryClient } = options;
  const { queryKey, select } = CatalogReads.getGeocodingBindingQuery(datasetId);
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

/**
 * Counts through the query engine, which fails with an ordinary error when the
 * settings or found locations it read are replaced meanwhile. That failure is
 * told apart from a dataset that cannot be counted by whether either moved.
 *
 * For a dataset that cannot be counted this returns no number rather than
 * failing, because a query on screen that fails during `refreshLocatedDataset`
 * would keep that refresh from finishing.
 */
async function _collectMissingAddressCount(
  options: Readonly<{
    addresses: CountedAddresses;
    bindingProof: LocationSnapshotConsumptionProof;
  }>,
): Promise<CachedCount> {
  const { addresses, bindingProof } = options;
  const foundEpoch = getDatasetFoundEpoch(addresses.datasetId);
  try {
    const { missingAddressCount, foundEpoch: usedEpoch } =
      await WorkspaceQuerySession.collectAddressChains({
        ...addresses,
        onlyMissing: true,
        limit: 0,
      });
    return { missingAddressCount, foundEpoch: usedEpoch };
  } catch (error) {
    const didLocationsChange =
      !LocationSnapshots.isConsumptionProofCurrent(bindingProof) ||
      getDatasetFoundEpoch(addresses.datasetId) !== foundEpoch;
    const isRefused = isLocationAccessRefusal(error);
    if (didLocationsChange && !isRefused) {
      throw new LocationReadScopeError("dataset-epoch-mismatch");
    }
    if (isRefused || error instanceof LocationReadScopeError) {
      throw error;
    }
    // The error's text can name an address, so only its class is logged.
    Logger.warn("Counting missing addresses failed", {
      errorName: error instanceof Error ? error.name : typeof error,
    });
    return { missingAddressCount: undefined };
  }
}

async function _countMissingAddresses(
  options: Readonly<CountMissingAddressesOptions>,
): Promise<CachedCount> {
  const { inputs, isScopeCurrent, queryClient, signal } = options;
  const { addresses, bindingRevision } = inputs;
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
  const count = await _collectMissingAddressCount({
    addresses,
    bindingProof,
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
  return count;
}

/**
 * Whether to count again at once. Found locations that change, or are
 * invalidated, while a count is under way end that count, and nothing else
 * would start another one. Once the settings have to be read again, the next
 * try ends before it reads any address, and the newly verified settings start
 * a count of their own.
 */
function _shouldCountAgain(failureCount: number, error: Error): boolean {
  return _didReadsChange(error) && failureCount < 3;
}

/** Whether a count ended because what it read was replaced meanwhile. */
function _didReadsChange(error: unknown): boolean {
  return (
    error instanceof LocationReadScopeError &&
    error.code === "dataset-epoch-mismatch"
  );
}

/**
 * Whether to count as the page opens. A dataset that could not be counted is
 * always tried again, since what kept it from being counted can be gone.
 */
function _shouldCountOnMount(
  query: Readonly<Pick<Query<CachedCount>, "state">>,
): boolean | "always" {
  const { data } = query.state;
  return data?.missingAddressCount === undefined ? "always" : true;
}

function useCountInputs(
  options: Readonly<{ datasetId: Dataset.Id; workspaceId: Workspace.Id }>,
): CountInputs {
  const { datasetId, workspaceId } = options;
  const queryClient = useQueryClient();
  const { binding, isLoading: isBindingLoading } =
    useDatasetGeocodingBinding(datasetId);
  const settingsEpoch =
    binding === undefined
      ? undefined
      : _getBindingProof({ datasetId, queryClient })?.snapshotEpoch;
  const { locationColumns, isLoading: areColumnsLoading } =
    useCurrentLocationColumns({ binding, datasetId, settingsEpoch });
  return {
    addresses:
      binding === undefined || locationColumns === undefined
        ? undefined
        : {
            workspaceId,
            datasetId,
            addressColumnOriginalNames:
              locationColumns.addressColumnOriginalNames,
            countryName: getCountryNameFromCodeAndLanguage(binding),
          },
    bindingRevision: LocationSnapshots.getBindingRevision(binding),
    settingsEpoch,
    isLoading: isBindingLoading || (binding !== undefined && areColumnsLoading),
  };
}

/** The count, in a cache entry of its own for everything it is made from. */
function _getCountQuery(
  options: Readonly<
    Omit<CountMissingAddressesOptions, "signal"> & {
      datasetId: Dataset.Id;
      scopeToken: string | undefined;
      workspaceId: Workspace.Id;
    }
  >,
) {
  const {
    datasetId,
    inputs,
    isScopeCurrent,
    queryClient,
    scopeToken,
    workspaceId,
  } = options;
  return {
    /* oxlint-disable-next-line @tanstack/query/exhaustive-deps --
       Keyed by what `inputs` is made from. The scope check and the client only
       confirm that the key still describes the present. */
    queryKey: [
      DatasetQueryClient.getClientName(),
      LOCATION_COUNTS_QUERY_KEY,
      "missing",
      workspaceId,
      datasetId,
      scopeToken,
      inputs.bindingRevision,
      inputs.addresses?.addressColumnOriginalNames,
      inputs.settingsEpoch,
    ],
    queryFn: ({ signal }: Readonly<{ signal: AbortSignal }>) => {
      return _countMissingAddresses({
        inputs,
        isScopeCurrent,
        queryClient,
        signal,
      });
    },
    retry: _shouldCountAgain,
    retryDelay: 0,
    refetchOnMount: _shouldCountOnMount,
    meta: { persist: false },
  };
}

/** The version of the found locations the cache vouches for. Never reads. */
function useFoundEpoch(datasetId: Dataset.Id): number | undefined {
  const cache = useQueryClient().getQueryCache();
  return useSyncExternalStore(
    // Batched, so that it changes in the same render as what shows the rows.
    (onChange) => {
      return cache.subscribe(notifyManager.batchCalls(onChange));
    },
    () => {
      const query = cache.find(CatalogReads.getFoundLocationsQuery(datasetId));
      const proof = query && LocationSnapshots.getProof(query);
      return proof && LocationSnapshots.isConsumptionProofCurrent(proof)
        ? proof.foundEpoch
        : undefined;
    },
  );
}

/**
 * Counts a located dataset's addresses that have no found location, such as
 * ones a refresh just brought in, so a prompt can offer to find just those.
 *
 * Reads the dataset on this device through the query engine, and sends no
 * address anywhere. Refreshing the dataset's rows counts again, and so does
 * verifying its settings again, such as on a reconnect, or reading changed
 * found locations. The count goes back to 0 as soon as the settings, the
 * columns, the found locations or the person's access change.
 */
export function useMissingLocationCount(
  datasetId: Dataset.Id,
): MissingLocationCount {
  const { missingAddressCount, isLoading } = useLocationCount(datasetId);
  return { missingAddressCount, isLoading };
}

/** A dataset's count query, and what tells whether its count is current. */
function useCountQuery(datasetId: Dataset.Id) {
  const workspaceId = useCurrentWorkspace().id;
  const queryClient = useQueryClient();
  const inputs = useCountInputs({ datasetId, workspaceId });
  const scopeToken = useLocationScopeToken({ datasetId, workspaceId });
  const canCount = scopeToken !== undefined && inputs.addresses !== undefined;
  const foundEpoch = useFoundEpoch(datasetId);
  const [counted, , { fetchStatus, isError, error, refetch }] = useQuery({
    ..._getCountQuery({
      datasetId,
      inputs,
      isScopeCurrent: () => {
        return (
          LocationReadScopeGuard.getToken({ datasetId, workspaceId }) ===
          scopeToken
        );
      },
      queryClient,
      scopeToken,
      workspaceId,
    }),
    enabled: canCount,
  });
  return {
    areInputsLoading: inputs.isLoading,
    canCount,
    counted,
    error,
    fetchStatus,
    foundEpoch,
    isError,
    refetch,
  };
}

/**
 * `useMissingLocationCount` for the Locations section, which also says when
 * the count failed and offers to count again.
 */
export function useLocationCount(datasetId: Dataset.Id): MissingLocationCount &
  Readonly<{
    /** Whether the last count of what is current ended without a number. */
    hasFailed: boolean;
    countAgain: () => void;
  }> {
  const {
    areInputsLoading,
    canCount,
    counted,
    error,
    fetchStatus,
    foundEpoch,
    isError,
    refetch,
  } = useCountQuery(datasetId);
  // Counting again pauses while the device is offline or the page is hidden.
  const isCounting = canCount && fetchStatus !== "idle";
  // A failed count has no version, so a change never restarts one.
  const isOutdated =
    canCount &&
    !isCounting &&
    !isError &&
    foundEpoch !== undefined &&
    (counted?.foundEpoch ?? foundEpoch) !== foundEpoch;
  useEffect(
    function recountOutdatedLocations() {
      if (isOutdated) {
        void refetch({ cancelRefetch: false });
      }
    },
    [isOutdated, refetch],
  );
  const isCountShown = canCount && !isCounting && !isError && !isOutdated;
  const isUncounted =
    counted !== undefined && counted.missingAddressCount === undefined;
  return {
    hasFailed:
      canCount &&
      !isCounting &&
      (isError ? _didReadsChange(error) : isUncounted),
    countAgain: () => {
      void refetch();
    },
    missingAddressCount: isCountShown ? (counted?.missingAddressCount ?? 0) : 0,
    isLoading: areInputsLoading || isCounting || isOutdated,
  };
}
