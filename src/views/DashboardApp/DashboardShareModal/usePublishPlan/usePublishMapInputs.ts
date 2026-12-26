import { useQuery } from "@avandar/query-hooks";
import { useMemo } from "react";
import { getLimitedDerivedDatasetSources } from "$/models/DataPage/publishing/getLimitedDerivedDatasetSources/getLimitedDerivedDatasetSources";
import { loadPublishMapInputs } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReads";
import { usePublishDatasetColumns } from "@/views/DashboardApp/DashboardShareModal/usePublishPlan/usePublishChartMetadata";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type {
  PublishDerivedDataset,
  PublishMap,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { WorkspaceMapQueryMetadata } from "@/clients/maps/MapSnapshot/loadMapQueryInputs/loadMapQueryInputs";

const EMPTY_MAPS: readonly PublishMap[] = [];
const EMPTY_DERIVED: readonly PublishDerivedDataset[] = [];

type GetMapOnlyDatasetsOptions = {
  maps: readonly PublishMap[];
  derivedDatasets: readonly PublishDerivedDataset[];
  chartDatasetIds: readonly Dataset.Id[];
  settings: PublishSettings.T | undefined;
  savedSettings: PublishSettings.T | undefined;
};

function _getMapOnlyDatasets({
  maps,
  chartDatasetIds,
  settings,
  savedSettings,
  derivedDatasets,
}: Readonly<GetMapOnlyDatasetsOptions>): ReadonlyMap<Dataset.Id, string> {
  return maps
    .flatMap((map) => {
      return map.reads;
    })
    .reduce((mapOnlyDatasets, { datasetId, datasetName }) => {
      const derived = derivedDatasets.find((item) => {
        return item.datasetId === datasetId;
      });
      const needsChoice =
        derived !== undefined &&
        [settings, savedSettings].some((current) => {
          return (
            current !== undefined &&
            getLimitedDerivedDatasetSources({
              derivedDataset: derived,
              settings: current,
            }).length > 0
          );
        });
      if (
        !chartDatasetIds.includes(datasetId) &&
        (needsChoice ||
          settings?.slices[datasetId]?.mode === "custom" ||
          savedSettings?.slices[datasetId]?.mode === "custom")
      ) {
        mapOnlyDatasets.set(datasetId, datasetName);
      }
      return mapOnlyDatasets;
    }, new Map<Dataset.Id, string>());
}

type UsePublishMapReadsOptions = {
  dashboard: Dashboard.T;
  areMapsNeeded: boolean;
  metadata: WorkspaceMapQueryMetadata | undefined;
  metadataVersion: number | undefined;
  isCheckingMetadata: boolean;
};

function _makeMapReadsQueryFn({
  dashboard,
  metadata,
}: Readonly<{
  dashboard: Dashboard.T;
  metadata: WorkspaceMapQueryMetadata | undefined;
}>) {
  return async () => {
    return loadPublishMapInputs({
      dashboard,
      visibility: "public",
      metadata,
    });
  };
}

function usePublishMapReads({
  dashboard,
  areMapsNeeded,
  metadata,
  metadataVersion,
  isCheckingMetadata,
}: Readonly<UsePublishMapReadsOptions>) {
  const queryFn = _makeMapReadsQueryFn({ dashboard, metadata });
  const [inputs, , mapsQuery] = useQuery({
    queryKey: ["publish-map-reads", dashboard, metadataVersion],
    queryFn,
    enabled: areMapsNeeded && metadata !== undefined,
    refetchOnMount: "always",
    staleTime: 0,
    gcTime: 0,
    meta: { persist: false },
  });
  const isCheckingMaps =
    areMapsNeeded && (isCheckingMetadata || mapsQuery.fetchStatus !== "idle");
  const verifiedMaps = !areMapsNeeded
    ? EMPTY_MAPS
    : mapsQuery.isSuccess && !isCheckingMaps
      ? inputs?.maps
      : undefined;
  return { inputs, mapsQuery, isCheckingMaps, verifiedMaps };
}

/** Options for loading map-side publish inputs and editor columns. */
export type UsePublishMapInputsOptions = {
  dashboard: Dashboard.T;
  chartDatasetIds: readonly Dataset.Id[];
  settings: PublishSettings.T | undefined;
  savedSettings: PublishSettings.T | undefined;
  areMapsNeeded: boolean;
  metadata: WorkspaceMapQueryMetadata | undefined;
  metadataVersion: number | undefined;
  isCheckingMetadata: boolean;
  failedMetadata: boolean;
  needsChartInputs: boolean;
};

function _getMapEditorColumnsStatus({
  mapDatasetIds,
  isError,
  mapColumns,
}: Readonly<{
  mapDatasetIds: readonly Dataset.Id[];
  isError: boolean;
  mapColumns: unknown;
}>): "loading" | "failed" | "ready" {
  if (mapDatasetIds.length > 0 && isError) {
    return "failed";
  }
  if (mapDatasetIds.length > 0 && mapColumns === undefined) {
    return "loading";
  }
  return "ready";
}

/** Return value of `usePublishMapInputs`. */
export type PublishMapInputsState = ReturnType<typeof usePublishMapReads> & {
  failedMaps: boolean;
  mapOnlyDatasets: ReadonlyMap<Dataset.Id, string>;
  mapColumns: ReturnType<typeof usePublishDatasetColumns>[0];
  mapColumnsQuery: ReturnType<typeof usePublishDatasetColumns>[2];
  mapEditorColumnsStatus: "loading" | "failed" | "ready";
};

/** Loads public map reads and map-only dataset columns for publish planning. */
export function usePublishMapInputs(
  options: Readonly<UsePublishMapInputsOptions>,
): PublishMapInputsState {
  const mapReads = usePublishMapReads(options);
  const { areMapsNeeded, chartDatasetIds, settings, savedSettings } = options;
  const mapOnlyDatasets = useMemo(() => {
    return _getMapOnlyDatasets({
      maps: areMapsNeeded ? (mapReads.inputs?.maps ?? EMPTY_MAPS) : EMPTY_MAPS,
      derivedDatasets: mapReads.inputs?.derivedDatasets ?? EMPTY_DERIVED,
      chartDatasetIds,
      settings,
      savedSettings,
    });
  }, [
    areMapsNeeded,
    chartDatasetIds,
    settings,
    savedSettings,
    mapReads.inputs,
  ]);
  const mapDatasetIds = useMemo(() => {
    return [...mapOnlyDatasets.keys()];
  }, [mapOnlyDatasets]);
  const [mapColumns, , mapColumnsQuery] = usePublishDatasetColumns({
    workspaceId: options.dashboard.workspaceId,
    datasetIds: mapDatasetIds,
  });
  return {
    ...mapReads,
    failedMaps:
      options.areMapsNeeded &&
      (mapReads.mapsQuery.isError ||
        (options.failedMetadata && !options.needsChartInputs)),
    mapOnlyDatasets,
    mapColumns,
    mapColumnsQuery,
    mapEditorColumnsStatus: _getMapEditorColumnsStatus({
      mapDatasetIds,
      isError: mapColumnsQuery.isError,
      mapColumns,
    }),
  };
}
