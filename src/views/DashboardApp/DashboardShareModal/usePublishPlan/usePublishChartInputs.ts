import { useQuery } from "@avandar/query-hooks";
import { useMemo } from "react";
import { analyzeDashboardCharts } from "@/clients/dashboards/analyzeDashboardCharts/analyzeDashboardCharts";
import {
  loadPublishDatasetInputs,
  loadPublishWorkspaceMetadata,
} from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReads";
import {
  DashboardSliceBuilder,
  getPublishChartsFromAnalysis,
} from "@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { PublishChart } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { PreviewChart } from "./usePublishChartMetadata";
import type { AnalyzedDashboardChart } from "@/clients/dashboards/analyzeDashboardCharts/analyzeDashboardCharts";
import type { PublishDatasetInputs } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReads";
import type { WorkspaceMapQueryMetadata } from "@/clients/maps/MapSnapshot/loadMapQueryInputs/loadMapQueryInputs";

/** Result of analyzing dashboard charts for publish planning. */
export type PublishChartAnalysis = {
  analyzedCharts: AnalyzedDashboardChart[];
  unsafeCharts: PreviewChart[];
  chartDatasetIds: Dataset.Id[];
  hasConfiguredDatasets: boolean;
  parsedCharts: PublishChart[];
  pageFilterColumns: string[];
};

/**
 * Analyzes dashboard charts and extracts dataset IDs, charts, and page
 * filters.
 */
export function usePublishChartAnalysis(
  config: Dashboard.T["config"],
): PublishChartAnalysis {
  const analyzedCharts = useMemo(() => {
    return analyzeDashboardCharts(config);
  }, [config]);
  const unsafeCharts: PreviewChart[] = useMemo(() => {
    return analyzedCharts.flatMap((chart) => {
      return chart.analysis.status === "error"
        ? [{ blockId: chart.blockId, name: chart.name }]
        : [];
    });
  }, [analyzedCharts]);
  const chartDatasetIds = useMemo(() => {
    return Array.from(
      new Set(
        analyzedCharts.flatMap((chart) => {
          return chart.analysis.status === "ok"
            ? chart.analysis.datasetIds
            : [];
        }),
      ),
    );
  }, [analyzedCharts]);
  const parsedCharts = useMemo(() => {
    return unsafeCharts.length > 0
      ? []
      : getPublishChartsFromAnalysis({
          analyzedCharts,
          allDatasetIds: chartDatasetIds,
        });
  }, [analyzedCharts, chartDatasetIds, unsafeCharts]);
  const pageFilterColumns = useMemo(() => {
    return DashboardSliceBuilder.getPageFilterColumns(config);
  }, [config]);
  return {
    analyzedCharts,
    unsafeCharts,
    chartDatasetIds,
    hasConfiguredDatasets:
      chartDatasetIds.length > 0 || unsafeCharts.length > 0,
    parsedCharts,
    pageFilterColumns,
  };
}

let nextWorkspaceMetadataVersion = 0;

/** Workspace map query metadata paired with a monotonic version. */
export type VersionedWorkspaceMetadata = {
  metadata: WorkspaceMapQueryMetadata;
  version: number;
};

/** Options for loading chart-side derived dataset inputs. */
export type UsePublishChartInputsOptions = {
  dashboard: Dashboard.T;
  needsChartInputs: boolean;
  metadata: WorkspaceMapQueryMetadata | undefined;
  metadataVersion: number | undefined;
  isCheckingMetadata: boolean;
};

/** State returned by `usePublishChartInputs`. */
export type PublishChartInputsState = {
  needsChartInputs: boolean;
  chartInputs: PublishDatasetInputs | undefined;
  chartInputsQuery: { isError: boolean; refetch: () => Promise<unknown> };
  isCheckingChartInputs: boolean;
  chartInputsReady: boolean;
};

function _makeChartInputsQueryFn({
  dashboard,
  metadata,
}: Readonly<{
  dashboard: Dashboard.T;
  metadata: WorkspaceMapQueryMetadata | undefined;
}>) {
  return async () => {
    return loadPublishDatasetInputs({
      dashboard,
      visibility: "workspace",
      metadata,
    });
  };
}

/**
 * Loads chart-side derived dataset inputs when custom publish limits are
 * active.
 */
export function usePublishChartInputs({
  dashboard,
  needsChartInputs,
  metadata,
  metadataVersion,
  isCheckingMetadata,
}: Readonly<UsePublishChartInputsOptions>): PublishChartInputsState {
  const queryFn = _makeChartInputsQueryFn({ dashboard, metadata });
  const [chartInputs, , chartInputsQuery] = useQuery({
    queryKey: ["publish-chart-inputs", dashboard, metadataVersion],
    queryFn,
    enabled: needsChartInputs && metadata !== undefined,
    refetchOnMount: "always",
    staleTime: 0,
    gcTime: 0,
    meta: { persist: false },
  });
  const isCheckingChartInputs =
    needsChartInputs &&
    (isCheckingMetadata || chartInputsQuery.fetchStatus !== "idle");
  const chartInputsReady =
    !needsChartInputs || (chartInputsQuery.isSuccess && !isCheckingChartInputs);
  return {
    needsChartInputs,
    chartInputs,
    chartInputsQuery,
    isCheckingChartInputs,
    chartInputsReady,
  };
}

/** Loads shared workspace metadata for dashboard publication previews. */
export function usePublishWorkspaceMetadata({
  dashboard,
  targetVisibility,
  enabled,
}: Readonly<{
  dashboard: Dashboard.T;
  targetVisibility: Dashboard.Visibility;
  enabled: boolean;
}>): ReturnType<typeof useQuery<VersionedWorkspaceMetadata>> {
  return useQuery({
    queryKey: ["publish-workspace-metadata", dashboard, targetVisibility],
    queryFn: async () => {
      const metadata = await loadPublishWorkspaceMetadata(
        dashboard.workspaceId,
      );
      nextWorkspaceMetadataVersion += 1;
      return { metadata, version: nextWorkspaceMetadataVersion };
    },
    enabled,
    refetchOnMount: "always",
    staleTime: 0,
    gcTime: 0,
    meta: { persist: false },
  });
}
