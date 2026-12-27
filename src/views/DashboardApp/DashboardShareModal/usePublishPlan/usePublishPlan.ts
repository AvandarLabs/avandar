import { useMemo } from "react";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { DashboardMapBlocks } from "@/clients/dashboards/DashboardMapBlocks/DashboardMapBlocks";
import { useComputePublishPlanResult } from "@/views/DashboardApp/DashboardShareModal/usePublishPlan/useComputePublishPlanResult";
import { usePublishChartAnalysis } from "@/views/DashboardApp/DashboardShareModal/usePublishPlan/usePublishChartAnalysis";
import { usePublishChartInputs } from "@/views/DashboardApp/DashboardShareModal/usePublishPlan/usePublishChartInputs";
import { usePublishChartMetadata } from "@/views/DashboardApp/DashboardShareModal/usePublishPlan/usePublishChartMetadata";
import { usePublishMapInputs } from "@/views/DashboardApp/DashboardShareModal/usePublishPlan/usePublishMapInputs";
import { usePublishWorkspaceMetadata } from "@/views/DashboardApp/DashboardShareModal/usePublishPlan/usePublishWorkspaceMetadata";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type {
  PublishDatasetsPlan,
  PublishDerivedDataset,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { PublishSliceDataset } from "@/views/DashboardApp/DashboardShareModal/PublishSliceSection/PublishSliceSection.types";
import type { PreviewChart } from "@/views/DashboardApp/DashboardShareModal/usePublishPlan/usePublishChartMetadata";

/** Identifies inputs needing attention before a dashboard can be published. */
export type PublishPreviewIssue =
  | { kind: "unsafe_chart_queries"; charts: PreviewChart[] }
  | { kind: "chart_data" }
  | { kind: "missing_chart_datasets"; charts: PreviewChart[] }
  | { kind: "map_data"; error: unknown };

type PublishPlanPreview = {
  /** Validated plan used by the publish action. */
  plan: PublishDatasetsPlan | undefined;
  /** Chart messages available while required map inputs are unverified. */
  chartPlan: PublishDatasetsPlan | undefined;
  sliceDatasets: PublishSliceDataset[];
  hasConfiguredDatasets: boolean;
  isLoading: boolean;
  issue: PublishPreviewIssue | undefined;
  retry: () => void;
  mapEditorColumnsStatus: "loading" | "failed" | "ready";
  retryMapEditorColumns: () => void;
};

const EMPTY_DERIVED: readonly PublishDerivedDataset[] = [];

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
    return {
      kind: "unsafe_chart_queries",
      charts: [...options.unsafeCharts],
    };
  }
  if (options.chartsWithMissingDatasets.length > 0) {
    return {
      kind: "missing_chart_datasets",
      charts: [...options.chartsWithMissingDatasets],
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
  if (mapInputs.mapsQuery.isError) {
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
          (chartInputState.chartInputsQuery.isError ||
            options.workspaceMetadataQuery.isError)),
      failedChartColumns: chartMeta.failedChartColumns,
      failedMaps: mapInputs.failedMaps,
      mapsError:
        mapInputs.mapsQuery.error ?? options.workspaceMetadataQuery.error,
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

type UsePublishPlanFlagsOptions = {
  dashboard: Dashboard.T;
  settings: PublishSettings.T | undefined;
  savedSettings: PublishSettings.T | undefined;
  targetVisibility: Dashboard.Visibility;
  chartAnalysis: ReturnType<typeof usePublishChartAnalysis>;
};

function usePublishPlanFlags({
  dashboard,
  settings,
  savedSettings,
  targetVisibility,
  chartAnalysis,
}: Readonly<UsePublishPlanFlagsOptions>): {
  needsChartInputs: boolean;
  areMapsNeeded: boolean;
} {
  const hasMaps = useMemo(() => {
    return DashboardMapBlocks.getMapIds(dashboard.config).length > 0;
  }, [dashboard.config]);
  const hasLimits =
    (settings !== undefined && PublishSettings.hasLimits(settings)) ||
    (savedSettings !== undefined && PublishSettings.hasLimits(savedSettings));
  const hasSafeCharts = chartAnalysis.unsafeCharts.length === 0;
  return {
    needsChartInputs:
      chartAnalysis.chartDatasetIds.length > 0 && hasSafeCharts && hasLimits,
    areMapsNeeded:
      targetVisibility === "public" && hasMaps && hasSafeCharts && hasLimits,
  };
}

type UsePublishPlanOptions = {
  dashboard: Dashboard.T;
  settings: PublishSettings.T | undefined;
  savedSettings: PublishSettings.T | undefined;
  targetVisibility: Dashboard.Visibility;
};

function usePublishPlanInputsData(
  options: Readonly<
    UsePublishPlanOptions & {
      chartAnalysis: ReturnType<typeof usePublishChartAnalysis>;
    }
  >,
) {
  const { chartDatasetIds, analyzedCharts } = options.chartAnalysis;
  const { needsChartInputs, areMapsNeeded } = usePublishPlanFlags(options);
  const [workspaceMetadata, , workspaceMetadataQuery] =
    usePublishWorkspaceMetadata({
      dashboard: options.dashboard,
      targetVisibility: options.targetVisibility,
      enabled: needsChartInputs || areMapsNeeded,
    });
  const metadata = workspaceMetadata?.metadata;
  const metadataVersion = workspaceMetadata?.version;
  const isCheckingMetadata =
    (needsChartInputs || areMapsNeeded) &&
    workspaceMetadataQuery.fetchStatus !== "idle";
  const chartInputState = usePublishChartInputs({
    dashboard: options.dashboard,
    needsChartInputs,
    metadata,
    metadataVersion,
    isCheckingMetadata,
  });
  const mapInputs = usePublishMapInputs({
    ...options,
    chartDatasetIds,
    areMapsNeeded,
    metadata,
    metadataVersion,
    isCheckingMetadata,
    failedMetadata: workspaceMetadataQuery.isError,
    needsChartInputs,
  });
  const chartMeta = usePublishChartMetadata({
    analyzedCharts,
    workspaceId: options.dashboard.workspaceId,
    chartDatasetIds,
  });
  return { workspaceMetadataQuery, chartInputState, mapInputs, chartMeta };
}

/** Previews publish validation and editable dataset choices. */
export function usePublishPlan(
  options: Readonly<UsePublishPlanOptions>,
): PublishPlanPreview {
  const chartAnalysis = usePublishChartAnalysis(options.dashboard.config);
  const { workspaceMetadataQuery, chartInputState, mapInputs, chartMeta } =
    usePublishPlanInputsData({ ...options, chartAnalysis });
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
