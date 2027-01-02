import { useQuery } from "@avandar/query-hooks";
import { prop, where } from "@avandar/utils";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { DatasetQueryClient } from "@/clients/datasets/DatasetQueryClient";
import { getRefusedReadStatusFromError } from "@/clients/datasets/GeocodedAddressClient/LocationAuthDeniedError";
import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import { getDatasetFoundEpoch } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotState";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { useDatasetGeocodingBinding } from "@/hooks/datasets/useDatasetGeocodingBinding/useDatasetGeocodingBinding";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { LocationReadScopeGuard } from "@/lib/datasetLocations/LocationReadScopeGuard/LocationReadScopeGuard";
import { getLocationAddressColumns } from "@/lib/locations/getLocationAddressColumns/getLocationAddressColumns";
import { LOCATION_COUNTS_QUERY_KEY } from "@/views/DataManagerApp/DatasetMetaView/invalidateDatasetRowQueries/invalidateDatasetRowQueries";
import { getCountryNameFromCodeAndLanguage } from "@/views/DataManagerApp/FindLocationsModal/countryOptions/countryOptionHelpers";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { LocationSnapshotConsumptionProof } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { CollectAddressChainsOptions } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { QueryClient, QueryKey } from "@tanstack/react-query";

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

/** What to count, and the means to check that it is still current. */
type CountMissingAddressesOptions = Readonly<{
  inputs: CountInputs;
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

/** Whether the person was told no, which asking again does not change. */
function _isAccessRefusal(error: unknown): boolean {
  return (
    error instanceof WorkspaceMembershipDeniedError ||
    error instanceof WorkspaceRelationsDeniedError ||
    getRefusedReadStatusFromError(error) !== undefined
  );
}

/**
 * Counts through the query engine, which fails with an ordinary error when the
 * settings or found locations it read are replaced meanwhile. That failure is
 * told apart from a dataset that cannot be counted by whether either moved.
 */
async function _collectMissingAddressCount(
  options: Readonly<{
    addresses: CountedAddresses;
    bindingProof: LocationSnapshotConsumptionProof;
  }>,
): Promise<number> {
  const { addresses, bindingProof } = options;
  const foundEpoch = getDatasetFoundEpoch(addresses.datasetId);
  try {
    const { missingAddressCount } =
      await WorkspaceQuerySession.collectAddressChains({
        ...addresses,
        onlyMissing: true,
        limit: 0,
      });
    return missingAddressCount;
  } catch (error) {
    const didLocationsChange =
      !LocationSnapshots.isConsumptionProofCurrent(bindingProof) ||
      getDatasetFoundEpoch(addresses.datasetId) !== foundEpoch;
    if (didLocationsChange && !_isAccessRefusal(error)) {
      throw new LocationReadScopeError("dataset-epoch-mismatch");
    }
    throw error;
  }
}

async function _countMissingAddresses(
  options: CountMissingAddressesOptions,
): Promise<{ missingAddressCount: number }> {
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
  const missingAddressCount = await _collectMissingAddressCount({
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
  return { missingAddressCount };
}

/**
 * Whether to count again at once. Found locations read again while a count was
 * under way end that count, and nothing else would start another one. Once the
 * settings have to be read again, the next try ends before it reads any
 * address, and the newly verified settings start a count of their own.
 */
function _shouldCountAgain(failureCount: number, error: Error): boolean {
  return (
    error instanceof LocationReadScopeError &&
    error.code === "dataset-epoch-mismatch" &&
    failureCount < 3
  );
}

/** Whether a cached answer was marked outdated and not read again since. */
function useIsQueryOutdated(queryKey: QueryKey): boolean {
  const queryClient = useQueryClient();
  const getIsOutdated = () => {
    return queryClient.getQueryState(queryKey)?.isInvalidated ?? false;
  };
  return useSyncExternalStore(
    queryClient.getQueryCache().subscribe,
    getIsOutdated,
    getIsOutdated,
  );
}

/**
 * The dataset's columns, once they are known to be its current ones.
 *
 * A reconnect or a new session only marks cached columns outdated. This reads
 * them again, but not before the settings are verified, since that shows the
 * person can still read the dataset. A failed read is not repeated.
 */
function useCurrentDatasetColumns(
  options: Readonly<{ datasetId: Dataset.Id; areSettingsVerified: boolean }>,
): { columns: DatasetColumn.T[] | undefined; isLoading: boolean } {
  const { datasetId, areSettingsVerified } = options;
  const columnsOfDataset = where("dataset_id", "eq", datasetId);
  const [columns, , { fetchStatus, isError, refetch }] =
    DatasetColumnClient.useGetAll(columnsOfDataset);
  const isOutdated = useIsQueryOutdated(
    DatasetColumnClient.QueryKeys.getAll(columnsOfDataset),
  );
  const isReadDue = isOutdated && !isError;
  const shouldReadAgain = areSettingsVerified && isReadDue;
  useEffect(() => {
    if (shouldReadAgain) {
      void refetch({ cancelRefetch: false });
    }
  }, [shouldReadAgain, refetch]);
  // A paused read has not answered yet either, and goes on by itself.
  const isLoading = fetchStatus !== "idle" || isReadDue;
  const areColumnsCurrent =
    !isLoading &&
    !isError &&
    columns?.every((column) => {
      return column.datasetId === datasetId;
    });
  return { columns: areColumnsCurrent ? columns : undefined, isLoading };
}

/**
 * The stored names of the settings' address columns, most specific first.
 * Undefined unless the dataset's current columns hold all of them, so nothing
 * is ever counted from only some of an address's columns.
 */
function _getStoredAddressColumnNames(
  options: Readonly<{
    binding: DatasetGeocodingBinding.T;
    columns: readonly DatasetColumn.T[];
  }>,
): string[] | undefined {
  const { binding, columns } = options;
  const { addressColumns, missingColumnCount } = getLocationAddressColumns({
    addressColumnIds: binding.addressColumnIds,
    columns,
  });
  return missingColumnCount === 0 && addressColumns.length > 0
    ? addressColumns.map(prop("originalName"))
    : undefined;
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
  const queryClient = useQueryClient();
  const { binding, isLoading: isBindingLoading } =
    useDatasetGeocodingBinding(datasetId);
  const { columns, isLoading: areColumnsLoading } = useCurrentDatasetColumns({
    datasetId,
    areSettingsVerified: binding !== undefined,
  });
  const storedNames =
    binding === undefined || columns === undefined
      ? undefined
      : _getStoredAddressColumnNames({ binding, columns });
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
    settingsEpoch:
      binding === undefined
        ? undefined
        : _getBindingProof({ datasetId, queryClient })?.snapshotEpoch,
    isLoading: isBindingLoading || (binding !== undefined && areColumnsLoading),
  };
}

/** The count, in a cache entry of its own for everything it is made from. */
function _getCountQuery(
  options: Omit<CountMissingAddressesOptions, "signal"> &
    Readonly<{
      datasetId: Dataset.Id;
      scopeToken: string | undefined;
      workspaceId: Workspace.Id;
    }>,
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
    meta: { persist: false },
  };
}

/**
 * Counts a located dataset's addresses that have no found location, such as
 * ones a refresh just brought in, so a prompt can offer to find just those.
 *
 * Reads the dataset on this device through the query engine, and sends no
 * address anywhere. Refreshing the dataset's rows counts again, and so does
 * verifying its settings again, such as on a reconnect. The count goes back to
 * 0 as soon as the settings, the columns or the person's access change.
 */
export function useMissingLocationCount(
  datasetId: Dataset.Id,
): MissingLocationCount {
  const workspaceId = useCurrentWorkspace().id;
  const queryClient = useQueryClient();
  const inputs = useCountInputs({ datasetId, workspaceId });
  const { scopeToken, isScopeCurrent } = useAccessScope({
    datasetId,
    workspaceId,
  });
  const canCount = scopeToken !== undefined && inputs.addresses !== undefined;
  const [counted, , { fetchStatus, isError }] = useQuery({
    ..._getCountQuery({
      datasetId,
      inputs,
      isScopeCurrent,
      queryClient,
      scopeToken,
      workspaceId,
    }),
    enabled: canCount,
  });
  // Counting again pauses while the device is offline or the page is hidden.
  const isCounting = canCount && fetchStatus !== "idle";
  const isCountShown = canCount && !isCounting && !isError;
  return {
    missingAddressCount: isCountShown ? (counted?.missingAddressCount ?? 0) : 0,
    isLoading: inputs.isLoading || isCounting,
  };
}
