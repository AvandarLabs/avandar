import { useQuery } from "@avandar/query-hooks";
import { useMemo } from "react";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { loadPublishMaps } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReads";
import { getDatasetIdsFromDashboardConfig } from "@/clients/dashboards/getDatasetIdsFromDashboardConfig/getDatasetIdsFromDashboardConfig";
import { computePublishPlanResult } from "@/views/DashboardApp/DashboardShareModal/usePublishPlan/computePublishPlanResult";
import {
  usePublishChartMetadata,
  usePublishDatasetColumns,
} from "@/views/DashboardApp/DashboardShareModal/usePublishPlan/usePublishChartMetadata";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type {
  PublishDatasetsPlan,
  PublishMap,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { PublishSliceDataset } from "@/views/DashboardApp/DashboardShareModal/PublishSliceSection/PublishSliceSection.types";
import type { PreviewChart } from "@/views/DashboardApp/DashboardShareModal/usePublishPlan/usePublishChartMetadata";

/** Identifies inputs needing attention before a dashboard can be published. */
export type PublishPreviewIssue =
  | { kind: "chart_data" }
  | { kind: "missing_chart_datasets"; charts: readonly PreviewChart[] }
  | { kind: "map_data"; error: unknown };

type PublishPlanPreview = {
  /** Validated plan used by the publish action. */
  plan: PublishDatasetsPlan | undefined;
  /** Chart messages available while required map inputs are unverified. */
  chartPlan: PublishDatasetsPlan | undefined;
  sliceDatasets: readonly PublishSliceDataset[];
  isLoading: boolean;
  issue: PublishPreviewIssue | undefined;
  retry: () => void;
  mapEditorColumnsStatus: "loading" | "failed" | "ready";
  retryMapEditorColumns: () => void;
};

const EMPTY_MAPS: readonly PublishMap[] = [];

function _getMapOnlyDatasets({
  maps,
  chartDatasetIds,
  settings,
  savedSettings,
}: Readonly<{
  maps: readonly PublishMap[];
  chartDatasetIds: readonly Dataset.Id[];
  settings: PublishSettings.T | undefined;
  savedSettings: PublishSettings.T | undefined;
}>): ReadonlyMap<Dataset.Id, string> {
  return maps
    .flatMap((map) => {
      return map.reads;
    })
    .reduce((mapOnlyDatasets, { datasetId, datasetName }) => {
      if (
        !chartDatasetIds.includes(datasetId) &&
        (settings?.slices[datasetId]?.mode === "custom" ||
          savedSettings?.slices[datasetId]?.mode === "custom")
      ) {
        mapOnlyDatasets.set(datasetId, datasetName);
      }
      return mapOnlyDatasets;
    }, new Map<Dataset.Id, string>());
}

type GetPublishPreviewIssueOptions = {
  chartsWithMissingDatasets: readonly PreviewChart[];
  failedDatasets: boolean;
  failedChartColumns: boolean;
  failedMaps: boolean;
  mapsError: unknown;
};

function _getPublishPreviewIssue(
  options: Readonly<GetPublishPreviewIssueOptions>,
): PublishPreviewIssue | undefined {
  if (options.chartsWithMissingDatasets.length > 0) {
    return {
      kind: "missing_chart_datasets",
      charts: options.chartsWithMissingDatasets,
    };
  }
  if (options.failedDatasets || options.failedChartColumns) {
    return { kind: "chart_data" };
  }
  if (options.failedMaps) {
    return { kind: "map_data", error: options.mapsError };
  }
  return undefined;
}

function usePublishMapReads({
  dashboard,
  areMapsNeeded,
}: Readonly<{
  dashboard: Dashboard.T;
  areMapsNeeded: boolean;
}>) {
  const [maps, , mapsQuery] = useQuery({
    queryKey: ["publish-map-reads", dashboard],
    queryFn: async () => {
      return await loadPublishMaps({ dashboard, visibility: "public" });
    },
    enabled: areMapsNeeded,
    refetchOnMount: "always",
    staleTime: 0,
    gcTime: 0,
    meta: { persist: false },
  });
  const isCheckingMaps = areMapsNeeded && mapsQuery.fetchStatus !== "idle";
  const verifiedMaps = !areMapsNeeded
    ? EMPTY_MAPS
    : mapsQuery.isSuccess && !isCheckingMaps
      ? maps
      : undefined;
  return { maps, mapsQuery, isCheckingMaps, verifiedMaps };
}

type UsePublishMapInputsOptions = {
  dashboard: Dashboard.T;
  chartDatasetIds: readonly Dataset.Id[];
  settings: PublishSettings.T | undefined;
  savedSettings: PublishSettings.T | undefined;
  targetVisibility: Dashboard.Visibility;
};

function usePublishMapInputs(options: Readonly<UsePublishMapInputsOptions>) {
  const {
    dashboard,
    chartDatasetIds,
    settings,
    savedSettings,
    targetVisibility,
  } = options;
  const areMapsNeeded =
    targetVisibility === "public" &&
    ((settings !== undefined && PublishSettings.hasLimits(settings)) ||
      (savedSettings !== undefined &&
        PublishSettings.hasLimits(savedSettings)));
  const mapReads = usePublishMapReads({ dashboard, areMapsNeeded });
  const mapOnlyDatasets = useMemo(() => {
    return _getMapOnlyDatasets({
      maps: areMapsNeeded ? (mapReads.maps ?? EMPTY_MAPS) : EMPTY_MAPS,
      chartDatasetIds,
      settings,
      savedSettings,
    });
  }, [areMapsNeeded, mapReads.maps, chartDatasetIds, settings, savedSettings]);
  const mapDatasetIds = useMemo(() => {
    return [...mapOnlyDatasets.keys()];
  }, [mapOnlyDatasets]);
  const [mapColumns, , mapColumnsQuery] = usePublishDatasetColumns({
    workspaceId: dashboard.workspaceId,
    datasetIds: mapDatasetIds,
  });
  return {
    ...mapReads,
    failedMaps: areMapsNeeded && mapReads.mapsQuery.isError,
    mapOnlyDatasets,
    mapColumns,
    mapColumnsQuery,
    mapEditorColumnsStatus: (mapDatasetIds.length > 0 && mapColumnsQuery.isError
      ? "failed"
      : mapDatasetIds.length > 0 && mapColumns === undefined
        ? "loading"
        : "ready") as "loading" | "failed" | "ready",
  };
}

function _buildPublishPlanPreview({
  result,
  chartMeta,
  mapInputs,
}: Readonly<{
  result: ReturnType<typeof computePublishPlanResult>;
  chartMeta: ReturnType<typeof usePublishChartMetadata>;
  mapInputs: ReturnType<typeof usePublishMapInputs>;
}>): PublishPlanPreview {
  return {
    ...result,
    isLoading: mapInputs.isCheckingMaps || chartMeta.isCheckingChartMetadata,
    issue: _getPublishPreviewIssue({
      chartsWithMissingDatasets: chartMeta.chartsWithMissingDatasets,
      failedDatasets: chartMeta.failedDatasets,
      failedChartColumns: chartMeta.failedChartColumns,
      failedMaps: mapInputs.failedMaps,
      mapsError: mapInputs.mapsQuery.error,
    }),
    retry: () => {
      if (chartMeta.failedDatasets) {
        void chartMeta.datasetsQuery.refetch();
      }
      if (chartMeta.failedChartColumns) {
        void chartMeta.chartColumnsQuery.refetch();
      }
      if (mapInputs.failedMaps) {
        void mapInputs.mapsQuery.refetch();
      }
    },
    mapEditorColumnsStatus: mapInputs.mapEditorColumnsStatus,
    retryMapEditorColumns: () => {
      void mapInputs.mapColumnsQuery.refetch();
    },
  };
}

/** Previews publish validation and editable dataset choices. */
export function usePublishPlan(
  options: Readonly<{
    dashboard: Dashboard.T;
    settings: PublishSettings.T | undefined;
    savedSettings: PublishSettings.T | undefined;
    targetVisibility: Dashboard.Visibility;
  }>,
): PublishPlanPreview {
  const { dashboard, settings, savedSettings, targetVisibility } = options;
  const { config, workspaceId } = dashboard;
  const chartDatasetIds = useMemo(() => {
    return getDatasetIdsFromDashboardConfig(config) as Dataset.Id[];
  }, [config]);
  const mapInputs = usePublishMapInputs({
    dashboard,
    chartDatasetIds,
    settings,
    savedSettings,
    targetVisibility,
  });
  const chartMeta = usePublishChartMetadata({
    config,
    workspaceId,
    chartDatasetIds,
  });
  const result = useMemo(() => {
    return computePublishPlanResult({
      canPlanCharts: chartMeta.canPlanCharts,
      chartColumns: chartMeta.chartColumns,
      chartDatasets: chartMeta.chartDatasets,
      config,
      mapColumns: mapInputs.mapColumns,
      mapOnlyDatasets: mapInputs.mapOnlyDatasets,
      verifiedMaps: mapInputs.verifiedMaps,
      settings,
    });
  }, [chartMeta, config, mapInputs, settings]);
  return _buildPublishPlanPreview({ result, chartMeta, mapInputs });
}
