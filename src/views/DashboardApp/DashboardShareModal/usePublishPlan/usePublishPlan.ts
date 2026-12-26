import { useQuery } from "@avandar/query-hooks";
import { useMemo } from "react";
import { getLimitedDerivedDatasetSources } from "$/models/DataPage/publishing/getLimitedDerivedDatasetSources/getLimitedDerivedDatasetSources";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { loadPublishDatasetInputs } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReads";
import { analyzeDashboardCharts } from "@/clients/dashboards/analyzeDashboardCharts/analyzeDashboardCharts";
import { DashboardSliceBuilder, getPublishChartsFromAnalysis } from "@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder";
import { useComputePublishPlanResult } from "@/views/DashboardApp/DashboardShareModal/usePublishPlan/computePublishPlanResult";
import {
  usePublishChartMetadata,
  usePublishDatasetColumns,
} from "@/views/DashboardApp/DashboardShareModal/usePublishPlan/usePublishChartMetadata";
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

function _getMapOnlyDatasets({
  maps,
  chartDatasetIds,
  settings,
  savedSettings,
  derivedDatasets,
}: Readonly<{
  maps: readonly PublishMap[];
  derivedDatasets: readonly PublishDerivedDataset[];
  chartDatasetIds: readonly Dataset.Id[];
  settings: PublishSettings.T | undefined;
  savedSettings: PublishSettings.T | undefined;
}>): ReadonlyMap<Dataset.Id, string> {
  return maps
    .flatMap((map) => {
      return map.reads;
    })
    .reduce((mapOnlyDatasets, { datasetId, datasetName }) => {
      const derived = derivedDatasets.find((item) => item.datasetId === datasetId);
      const needsChoice = derived !== undefined && [settings, savedSettings].some((current) => {
        return current !== undefined && getLimitedDerivedDatasetSources({ derivedDataset: derived, settings: current }).length > 0;
      });
      if (
        !chartDatasetIds.includes(datasetId) &&
        (needsChoice || settings?.slices[datasetId]?.mode === "custom" ||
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
}: Readonly<{
  dashboard: Dashboard.T;
  areMapsNeeded: boolean;
}>) {
  const [inputs, , mapsQuery] = useQuery({
    queryKey: ["publish-map-reads", dashboard],
    queryFn: async () => loadPublishDatasetInputs({ dashboard, visibility: "public" }),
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
      ? inputs?.maps
      : undefined;
  return { inputs, mapsQuery, isCheckingMaps, verifiedMaps };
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
      maps: areMapsNeeded ? (mapReads.inputs?.maps ?? EMPTY_MAPS) : EMPTY_MAPS,
      derivedDatasets: mapReads.inputs?.derivedDatasets ?? EMPTY_DERIVED,
      chartDatasetIds,
      settings,
      savedSettings,
    });
  }, [areMapsNeeded, mapReads.inputs, chartDatasetIds, settings, savedSettings]);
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
  unsafeCharts,
  hasConfiguredDatasets,
  chartInputsQuery,
  isCheckingChartInputs,
  needsChartInputs,
}: Readonly<{
  result: ReturnType<typeof useComputePublishPlanResult>;
  unsafeCharts: readonly PreviewChart[];
  hasConfiguredDatasets: boolean;
  chartInputsQuery: { isError: boolean; refetch: () => Promise<unknown> };
  isCheckingChartInputs: boolean;
  needsChartInputs: boolean;
  chartMeta: ReturnType<typeof usePublishChartMetadata>;
  mapInputs: ReturnType<typeof usePublishMapInputs>;
}>): PublishPlanPreview {
  return {
    ...result,
    hasConfiguredDatasets,
    isLoading: mapInputs.isCheckingMaps || chartMeta.isCheckingChartMetadata || isCheckingChartInputs,
    issue: _getPublishPreviewIssue({
      unsafeCharts,
      chartsWithMissingDatasets: chartMeta.chartsWithMissingDatasets,
      failedDatasets: chartMeta.failedDatasets || (needsChartInputs && chartInputsQuery.isError),
      failedChartColumns: chartMeta.failedChartColumns,
      failedMaps: mapInputs.failedMaps,
      mapsError: mapInputs.mapsQuery.error,
    }),
    retry: () => {
      if (needsChartInputs && chartInputsQuery.isError) {
        void chartInputsQuery.refetch();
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
  const analyzedCharts = useMemo(() => analyzeDashboardCharts(config), [config]);
  const unsafeCharts = useMemo(() => analyzedCharts.flatMap((chart) => {
    return chart.analysis.status === "error" ? [{ blockId: chart.blockId, name: chart.name }] : [];
  }), [analyzedCharts]);
  const chartDatasetIds = useMemo(() => Array.from(new Set(analyzedCharts.flatMap((chart) => {
    return chart.analysis.status === "ok" ? chart.analysis.datasetIds : [];
  }))), [analyzedCharts]);
  const hasConfiguredDatasets = chartDatasetIds.length > 0 || unsafeCharts.length > 0;
  const parsedCharts = useMemo(() => unsafeCharts.length > 0 ? [] : getPublishChartsFromAnalysis({ analyzedCharts, allDatasetIds: chartDatasetIds }), [analyzedCharts, chartDatasetIds, unsafeCharts]);
  const pageFilterColumns = useMemo(() => DashboardSliceBuilder.getPageFilterColumns(config), [config]);
  const needsChartInputs = chartDatasetIds.length > 0 && unsafeCharts.length === 0 &&
    ((settings !== undefined && PublishSettings.hasLimits(settings)) ||
      (savedSettings !== undefined && PublishSettings.hasLimits(savedSettings)));
  const [chartInputs, , chartInputsQuery] = useQuery({
    queryKey: ["publish-chart-inputs", dashboard],
    queryFn: async () => loadPublishDatasetInputs({ dashboard, visibility: "workspace" }),
    enabled: needsChartInputs,
    refetchOnMount: "always", staleTime: 0, gcTime: 0, meta: { persist: false },
  });
  const isCheckingChartInputs = needsChartInputs && chartInputsQuery.fetchStatus !== "idle";
  const chartInputsReady = !needsChartInputs || (chartInputsQuery.isSuccess && !isCheckingChartInputs);
  const mapInputs = usePublishMapInputs({
    dashboard,
    chartDatasetIds,
    settings,
    savedSettings,
    targetVisibility,
  });
  const chartMeta = usePublishChartMetadata({
    analyzedCharts,
    workspaceId,
    chartDatasetIds,
  });
  const result = useComputePublishPlanResult({
    canPlanCharts: chartMeta.canPlanCharts && chartInputsReady,
    chartColumns: chartMeta.chartColumns,
    chartDatasets: chartMeta.chartDatasets,
    parsedCharts,
    chartDerivedDatasets: chartInputs?.derivedDatasets ?? EMPTY_DERIVED,
    mapDerivedDatasets: targetVisibility === "public" && (mapInputs.verifiedMaps?.length ?? 0) > 0
      ? (mapInputs.inputs?.derivedDatasets ?? EMPTY_DERIVED)
      : EMPTY_DERIVED,
    pageFilterColumns,
    hasUnsafeCharts: unsafeCharts.length > 0,
    mapColumns: mapInputs.mapColumns,
    mapOnlyDatasets: mapInputs.mapOnlyDatasets,
    verifiedMaps: mapInputs.verifiedMaps,
    settings,
  });
  return _buildPublishPlanPreview({ result, chartMeta, mapInputs, unsafeCharts, hasConfiguredDatasets, chartInputsQuery, isCheckingChartInputs, needsChartInputs });
}
