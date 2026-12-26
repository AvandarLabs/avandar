import { useQuery } from "@avandar/query-hooks";
import { useMemo } from "react";
import { getLimitedDerivedDatasetSources } from "$/models/DataPage/publishing/getLimitedDerivedDatasetSources/getLimitedDerivedDatasetSources";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { DashboardMapBlocks } from "@/clients/dashboards/DashboardMapBlocks/DashboardMapBlocks";
import { loadPublishMapInputs } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReads";
import { useComputePublishPlanResult } from "@/views/DashboardApp/DashboardShareModal/usePublishPlan/computePublishPlanResult";
import {
  usePublishChartMetadata,
  usePublishDatasetColumns,
} from "@/views/DashboardApp/DashboardShareModal/usePublishPlan/usePublishChartMetadata";
import {
  usePublishChartAnalysis,
  usePublishChartInputs,
  usePublishWorkspaceMetadata,
} from "./usePublishChartInputs";
import type { WorkspaceMapQueryMetadata } from "@/clients/maps/MapSnapshot/loadMapQueryInputs/loadMapQueryInputs";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type {
  PublishDatasetsPlan,
  PublishDerivedDataset,
  PublishMap,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { PublishSliceDataset } from "@/views/DashboardApp/DashboardShareModal/PublishSliceSection/PublishSliceSection.types";
import type { PreviewChart } from "@/views/DashboardApp/DashboardShareModal/usePublishPlan/usePublishChartMetadata";

/** Identifies inputs needing attention before a dashboard can be published. */
export type PublishPreviewIssue =
  | { kind: "unsafe_chart_queries"; charts: readonly PreviewChart[] }
  | { kind: "chart_data" }
  | { kind: "missing_chart_datasets"; charts: readonly PreviewChart[] }
  | { kind: "map_data"; error: unknown };

type PublishPlanPreview = {
  /** Validated plan used by the publish action. */
  plan: PublishDatasetsPlan | undefined;
  /** Chart messages available while required map inputs are unverified. */
  chartPlan: PublishDatasetsPlan | undefined;
  sliceDatasets: readonly PublishSliceDataset[];
  hasConfiguredDatasets: boolean;
  isLoading: boolean;
  issue: PublishPreviewIssue | undefined;
  retry: () => void;
  mapEditorColumnsStatus: "loading" | "failed" | "ready";
  retryMapEditorColumns: () => void;
};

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

type GetPublishPreviewIssueOptions = {
  unsafeCharts: readonly PreviewChart[];
  chartsWithMissingDatasets: readonly PreviewChart[];
  failedDatasets: boolean;
  failedChartColumns: boolean;
  failedMaps: boolean;
  mapsError: unknown;
};

function _getPublishPreviewIssue(
  options: Readonly<GetPublishPreviewIssueOptions>,
): PublishPreviewIssue | undefined {
  if (options.unsafeCharts.length > 0) {
    return { kind: "unsafe_chart_queries", charts: options.unsafeCharts };
  }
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
  metadata,
  isCheckingMetadata,
}: Readonly<{
  dashboard: Dashboard.T;
  areMapsNeeded: boolean;
  metadata: WorkspaceMapQueryMetadata | undefined;
  isCheckingMetadata: boolean;
}>) {
  const [inputs, , mapsQuery] = useQuery({
    queryKey: ["publish-map-reads", dashboard],
    queryFn: async () => {
      return loadPublishMapInputs({ dashboard, visibility: "public", metadata });
    },
    enabled: areMapsNeeded && metadata !== undefined,
    refetchOnMount: "always",
    staleTime: 0,
    gcTime: 0,
    meta: { persist: false },
  });
  const isCheckingMaps = areMapsNeeded && (isCheckingMetadata || mapsQuery.fetchStatus !== "idle");
  const verifiedMaps = !areMapsNeeded
    ? EMPTY_MAPS
    : mapsQuery.isSuccess && !isCheckingMaps
      ? inputs?.maps
      : undefined;
  return { inputs, mapsQuery, isCheckingMaps, verifiedMaps };
}

type UsePublishMapInputsOptions = {
  dashboard: Dashboard.T;
  chartDatasetIds: readonly Dataset.Id[];
  settings: PublishSettings.T | undefined;
  savedSettings: PublishSettings.T | undefined;
  areMapsNeeded: boolean;
  metadata: WorkspaceMapQueryMetadata | undefined;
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

function usePublishMapInputs(options: Readonly<UsePublishMapInputsOptions>) {
  const { dashboard, chartDatasetIds, settings, savedSettings } = options;
  const { areMapsNeeded, metadata, isCheckingMetadata } = options;
  const mapReads = usePublishMapReads({ dashboard, areMapsNeeded, metadata, isCheckingMetadata });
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
    mapReads.inputs,
    chartDatasetIds,
    settings,
    savedSettings,
  ]);
  const mapDatasetIds = useMemo(() => {
    return [...mapOnlyDatasets.keys()];
  }, [mapOnlyDatasets]);
  const [mapColumns, , mapColumnsQuery] = usePublishDatasetColumns({
    workspaceId: dashboard.workspaceId,
    datasetIds: mapDatasetIds,
  });
  return {
    ...mapReads,
    failedMaps: areMapsNeeded && (mapReads.mapsQuery.isError || (options.failedMetadata && !options.needsChartInputs)),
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

type BuildPublishPlanPreviewOptions = {
  result: ReturnType<typeof useComputePublishPlanResult>;
  chartAnalysis: ReturnType<typeof usePublishChartAnalysis>;
  chartInputState: ReturnType<typeof usePublishChartInputs>;
  chartMeta: ReturnType<typeof usePublishChartMetadata>;
  mapInputs: ReturnType<typeof usePublishMapInputs>;
  workspaceMetadataQuery: ReturnType<typeof usePublishWorkspaceMetadata>[2];
};

function _retryPublishPlanPreview({
  chartInputState,
  chartMeta,
  mapInputs,
  workspaceMetadataQuery,
}: Readonly<
  Pick<
    BuildPublishPlanPreviewOptions,
    "chartInputState" | "chartMeta" | "mapInputs" | "workspaceMetadataQuery"
  >
>): void {
  if (workspaceMetadataQuery.isError) {
    void workspaceMetadataQuery.refetch();
  }
  if (
    chartInputState.needsChartInputs &&
    chartInputState.chartInputsQuery.isError
  ) {
    void chartInputState.chartInputsQuery.refetch();
  }
  if (chartMeta.failedDatasets) {
    void chartMeta.datasetsQuery.refetch();
  }
  if (chartMeta.failedChartColumns) {
    void chartMeta.chartColumnsQuery.refetch();
  }
  if (mapInputs.failedMaps) {
    void mapInputs.mapsQuery.refetch();
  }
}

function _buildPublishPlanPreview(
  options: Readonly<BuildPublishPlanPreviewOptions>,
): PublishPlanPreview {
  const { result, chartMeta, mapInputs, chartAnalysis, chartInputState } =
    options;
  return {
    ...result,
    hasConfiguredDatasets: chartAnalysis.hasConfiguredDatasets,
    isLoading:
      mapInputs.isCheckingMaps ||
      chartMeta.isCheckingChartMetadata ||
      chartInputState.isCheckingChartInputs,
    issue: _getPublishPreviewIssue({
      unsafeCharts: chartAnalysis.unsafeCharts,
      chartsWithMissingDatasets: chartMeta.chartsWithMissingDatasets,
      failedDatasets:
        chartMeta.failedDatasets ||
        (chartInputState.needsChartInputs &&
          (chartInputState.chartInputsQuery.isError || options.workspaceMetadataQuery.isError)),
      failedChartColumns: chartMeta.failedChartColumns,
      failedMaps: mapInputs.failedMaps,
      mapsError: mapInputs.mapsQuery.error ?? options.workspaceMetadataQuery.error,
    }),
    retry: () => {
      _retryPublishPlanPreview(options);
    },
    mapEditorColumnsStatus: mapInputs.mapEditorColumnsStatus,
    retryMapEditorColumns: () => {
      void mapInputs.mapColumnsQuery.refetch();
    },
  };
}

type ToComputePlanOptionsOptions = {
  chartAnalysis: ReturnType<typeof usePublishChartAnalysis>;
  chartInputState: ReturnType<typeof usePublishChartInputs>;
  chartMeta: ReturnType<typeof usePublishChartMetadata>;
  mapInputs: ReturnType<typeof usePublishMapInputs>;
  targetVisibility: Dashboard.Visibility;
  settings: PublishSettings.T | undefined;
};

function _toComputePlanOptions({
  chartAnalysis,
  chartInputState,
  chartMeta,
  mapInputs,
  targetVisibility,
  settings,
}: Readonly<ToComputePlanOptionsOptions>) {
  return {
    canPlanCharts: chartMeta.canPlanCharts && chartInputState.chartInputsReady,
    chartColumns: chartMeta.chartColumns,
    chartDatasets: chartMeta.chartDatasets,
    parsedCharts: chartAnalysis.parsedCharts,
    chartDerivedDatasets:
      chartInputState.chartInputs?.derivedDatasets ?? EMPTY_DERIVED,
    mapDerivedDatasets:
      targetVisibility === "public" && (mapInputs.verifiedMaps?.length ?? 0) > 0
        ? (mapInputs.inputs?.derivedDatasets ?? EMPTY_DERIVED)
        : EMPTY_DERIVED,
    pageFilterColumns: chartAnalysis.pageFilterColumns,
    hasUnsafeCharts: chartAnalysis.unsafeCharts.length > 0,
    mapColumns: mapInputs.mapColumns,
    mapOnlyDatasets: mapInputs.mapOnlyDatasets,
    verifiedMaps: mapInputs.verifiedMaps,
    settings,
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
  const chartAnalysis = usePublishChartAnalysis(options.dashboard.config);
  const { chartDatasetIds, unsafeCharts, analyzedCharts } = chartAnalysis;
  const hasMaps = useMemo(() => {
    return DashboardMapBlocks.getMapIds(options.dashboard.config).length > 0;
  }, [options.dashboard.config]);
  const hasLimits =
    (options.settings !== undefined && PublishSettings.hasLimits(options.settings)) ||
    (options.savedSettings !== undefined && PublishSettings.hasLimits(options.savedSettings));
  const needsChartInputs = chartDatasetIds.length > 0 && unsafeCharts.length === 0 && hasLimits;
  const areMapsNeeded = options.targetVisibility === "public" && hasMaps && unsafeCharts.length === 0 && hasLimits;
  const [metadata, , workspaceMetadataQuery] = usePublishWorkspaceMetadata({
    dashboard: options.dashboard,
    targetVisibility: options.targetVisibility,
    enabled: needsChartInputs || areMapsNeeded,
  });
  const isCheckingMetadata = (needsChartInputs || areMapsNeeded) && workspaceMetadataQuery.fetchStatus !== "idle";
  const chartInputState = usePublishChartInputs({
    dashboard: options.dashboard, needsChartInputs, metadata, isCheckingMetadata,
  });
  const mapInputs = usePublishMapInputs({
    ...options, chartDatasetIds, areMapsNeeded, metadata, isCheckingMetadata,
    failedMetadata: workspaceMetadataQuery.isError, needsChartInputs,
  });
  const chartMeta = usePublishChartMetadata({
    analyzedCharts,
    workspaceId: options.dashboard.workspaceId,
    chartDatasetIds,
  });
  const result = useComputePublishPlanResult(
    _toComputePlanOptions({
      chartAnalysis,
      chartInputState,
      chartMeta,
      mapInputs,
      targetVisibility: options.targetVisibility,
      settings: options.settings,
    }),
  );
  return _buildPublishPlanPreview({
    result,
    chartMeta,
    mapInputs,
    chartAnalysis,
    chartInputState,
    workspaceMetadataQuery,
  });
}
