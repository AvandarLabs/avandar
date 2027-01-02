import { useQuery } from "@avandar/query-hooks";
import { where } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import { useDatasetGeocodingBinding } from "@/hooks/datasets/useDatasetGeocodingBinding/useDatasetGeocodingBinding";
import { useCurrentLocationColumns } from "@/hooks/datasets/useMissingLocationCount/useCurrentLocationColumns";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { getLocationAddressColumns } from "@/lib/locations/getLocationAddressColumns/getLocationAddressColumns";
import { createDatasetLocationsSummary } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/createDatasetLocationsSummary/createDatasetLocationsSummary";
import { useStatusWithoutSettings } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/useStatusWithoutSettings";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { LocationSnapshotProof } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { DatasetLocationsSummary } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/createDatasetLocationsSummary/createDatasetLocationsSummary";
import type { QueryClient, QueryKey } from "@tanstack/react-query";

/**
 * What the dataset page knows about a dataset's locations.
 *
 * - `hidden`: nothing to show. The dataset was never set up, the person may
 *   not read it, or the settings are not known, which offline is no reason to
 *   say anything.
 * - `loading`: it was set up, and what else the section shows is being read.
 *   Or the settings are read again after `unavailable`.
 * - `unavailable`: a read failed or waits for a connection. This is never the
 *   same as having no locations.
 * - `repair`: address columns are gone, and the found locations are not known.
 * - `ready`: everything is known. Address columns can still be gone.
 */
export type DatasetLocationsData =
  | { status: "hidden" }
  | { status: "loading" }
  | { status: "unavailable"; readAgain: () => void }
  | { status: "repair"; missingColumnCount: number }
  | { status: "ready"; summary: DatasetLocationsSummary };

type DatasetInWorkspace = {
  datasetId: Dataset.Id;
  workspaceId: Workspace.Id;
};

/** One list for every render, so the summary is not built again for it. */
const NO_MEMBERS: readonly [] = [];

/** What the cache can vouch for about the answer under `queryKey` right now. */
function _getProof(
  options: Readonly<{ queryClient: QueryClient; queryKey: QueryKey }>,
): LocationSnapshotProof | undefined {
  const query = options.queryClient
    .getQueryCache()
    .find({ queryKey: options.queryKey, exact: true });
  return query === undefined ? undefined : LocationSnapshots.getProof(query);
}

/**
 * Reads the found locations again when the cache dropped them for settings
 * that replaced the ones they were found with. Nothing else would: dropping
 * them ends their read, and the settings were known all along. Reads once for
 * each verification of the settings, so a read that is dropped again stops.
 * Returns whether such a read is about to start.
 */
function useRereadForNewSettings(
  options: Readonly<{
    isDropped: boolean;
    reread: () => void;
    settingsEpoch: number | undefined;
  }>,
): boolean {
  const { isDropped, reread, settingsEpoch } = options;
  const [rereadEpoch, setRereadEpoch] = useState<number>();
  const isRereadDue =
    isDropped && settingsEpoch !== undefined && settingsEpoch !== rereadEpoch;
  useEffect(
    function rereadFoundLocationsForNewSettings() {
      if (isRereadDue) {
        setRereadEpoch(settingsEpoch);
        reread();
      }
    },
    [isRereadDue, reread, settingsEpoch],
  );
  return isRereadDue;
}

/**
 * The dataset's found locations, once they are known to be the ones for these
 * settings and this workspace. An empty list means that none were found.
 */
function useVerifiedFoundLocations(
  options: Readonly<
    DatasetInWorkspace & {
      binding: DatasetGeocodingBinding.T | undefined;
      settingsEpoch: number | undefined;
    }
  >,
): { results: GeocodedAddress.T[] | undefined; isLoading: boolean } {
  const { binding, datasetId, settingsEpoch, workspaceId } = options;
  const queryClient = useQueryClient();
  const foundQuery = CatalogReads.getFoundLocationsQuery(datasetId);
  const [data, , { fetchStatus, isPending, refetch }] = useQuery({
    ...foundQuery,
    enabled: binding !== undefined,
  });
  const reread = useCallback(() => {
    void refetch({ cancelRefetch: false });
  }, [refetch]);
  const isRereadDue = useRereadForNewSettings({
    isDropped: binding !== undefined && isPending && fetchStatus === "idle",
    reread,
    settingsEpoch,
  });
  const proof = _getProof({ queryClient, queryKey: foundQuery.queryKey });
  const isForTheseSettings =
    binding !== undefined &&
    proof?.kind === "found" &&
    proof.datasetId === datasetId &&
    proof.workspaceId === workspaceId &&
    proof.bindingRevision === LocationSnapshots.getBindingRevision(binding);
  return {
    results:
      data === undefined || !isForTheseSettings
        ? undefined
        : foundQuery.select(data),
    // Unlike a read under way, one paused offline may not answer for long.
    isLoading: fetchStatus === "fetching" || isRereadDue,
  };
}

/** The workspace's members, or none when they are not known. */
function useKnownMembers(
  options: Readonly<{ workspaceId: Workspace.Id; isEnabled: boolean }>,
) {
  const [members, , { isSuccess }] = WorkspaceClient.useGetUsersForWorkspace({
    workspaceId: options.workspaceId,
    sessionGeneration: LocationReadScope.getSessionGeneration(),
    useQueryOptions: { enabled: options.isEnabled, meta: { persist: false } },
  });
  return isSuccess && members !== undefined ? members : NO_MEMBERS;
}

/** Reads what has no answer again. */
function _readUnansweredAgain(
  options: Readonly<{ datasetId: Dataset.Id; queryClient: QueryClient }>,
): void {
  const { datasetId, queryClient } = options;
  const queryKeys = [
    CatalogReads.getGeocodingBindingQuery(datasetId).queryKey,
    CatalogReads.getFoundLocationsQuery(datasetId).queryKey,
    DatasetColumnClient.QueryKeys.getAll(
      where("dataset_id", "in", [datasetId]),
    ),
  ];
  queryKeys.forEach((queryKey) => {
    void queryClient.refetchQueries({
      queryKey,
      exact: true,
      type: "active",
      predicate: ({ state }) => {
        return state.status !== "success";
      },
    });
  });
}

/** The verified reads behind the section, and which are under way. */
function useLocationReads(options: Readonly<DatasetInWorkspace>) {
  const { datasetId, workspaceId } = options;
  const queryClient = useQueryClient();
  const { binding } = useDatasetGeocodingBinding(datasetId);
  const { queryKey } = CatalogReads.getGeocodingBindingQuery(datasetId);
  const settingsEpoch =
    binding === undefined
      ? undefined
      : _getProof({ queryClient, queryKey })?.snapshotEpoch;
  const currentColumns = useCurrentLocationColumns({
    binding,
    datasetId,
    settingsEpoch,
  });
  const found = useVerifiedFoundLocations({
    ...options,
    binding,
    settingsEpoch,
  });
  return {
    binding,
    statusWithoutSettings: useStatusWithoutSettings({
      datasetId,
      hasSettings: binding !== undefined,
    }),
    columns: currentColumns.columns,
    results: found.results,
    members: useKnownMembers({ workspaceId, isEnabled: binding !== undefined }),
    areColumnsLoading: currentColumns.isLoading && !currentColumns.isPaused,
    areResultsLoading: found.isLoading,
  };
}

/** The summary, once the settings, the columns and the results are known. */
function useSummary(
  reads: ReturnType<typeof useLocationReads>,
): DatasetLocationsSummary | undefined {
  const { i18n } = useLingui();
  const displayLanguage = i18n.locale;
  const { binding, columns, members, results } = reads;
  return useMemo(() => {
    return binding === undefined ||
      columns === undefined ||
      results === undefined
      ? undefined
      : createDatasetLocationsSummary({
          binding,
          results,
          columns,
          members,
          displayLanguage,
        });
  }, [binding, results, columns, members, displayLanguage]);
}

/**
 * Reads what `CurrentDatasetLocations` shows: the dataset's location
 * settings, its found locations, the columns the settings name, and who set
 * them up. Everything comes from this session's own verified reads, so it is
 * withdrawn as soon as the person's access or the settings change.
 */
export function useDatasetLocationsData(
  datasetId: Dataset.Id,
): DatasetLocationsData {
  const workspaceId = useCurrentWorkspace().id;
  const queryClient = useQueryClient();
  const reads = useLocationReads({ datasetId, workspaceId });
  const summary = useSummary(reads);
  const { binding, columns } = reads;
  const waitOrGiveUp = (isLoading: boolean): DatasetLocationsData => {
    return isLoading
      ? { status: "loading" }
      : {
          status: "unavailable",
          readAgain: () => {
            _readUnansweredAgain({ datasetId, queryClient });
          },
        };
  };
  if (binding === undefined) {
    return reads.statusWithoutSettings === "hidden"
      ? { status: "hidden" }
      : waitOrGiveUp(reads.statusWithoutSettings === "loading");
  }
  if (columns === undefined) {
    return waitOrGiveUp(reads.areColumnsLoading);
  }
  if (summary !== undefined) {
    return { status: "ready", summary };
  }
  const { missingColumnCount } = getLocationAddressColumns({
    addressColumnIds: binding.addressColumnIds,
    columns,
  });
  return missingColumnCount > 0
    ? { status: "repair", missingColumnCount }
    : waitOrGiveUp(reads.areResultsLoading);
}
