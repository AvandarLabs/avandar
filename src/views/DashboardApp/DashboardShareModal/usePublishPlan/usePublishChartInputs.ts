import { useQuery } from "@avandar/query-hooks";
import { useMemo } from "react";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { analyzeDashboardCharts } from "@/clients/dashboards/analyzeDashboardCharts/analyzeDashboardCharts";
import { loadPublishDatasetInputs } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReads";
import {
  DashboardSliceBuilder,
  getPublishChartsFromAnalysis,
} from "@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { PublishChart } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { AnalyzedDashboardChart } from "@/clients/dashboards/analyzeDashboardCharts/analyzeDashboardCharts";
import type { PublishDatasetInputs } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReads";
import type { PreviewChart } from "./usePublishChartMetadata";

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

/** Options for loading chart-side derived dataset inputs. */
export type UsePublishChartInputsOptions = {
  dashboard: Dashboard.T;
  chartDatasetIds: readonly string[];
  unsafeCharts: readonly PreviewChart[];
  settings: PublishSettings.T | undefined;
  savedSettings: PublishSettings.T | undefined;
};

/** State returned by `usePublishChartInputs`. */
export type PublishChartInputsState = {
  needsChartInputs: boolean;
  chartInputs: PublishDatasetInputs | undefined;
  chartInputsQuery: { isError: boolean; refetch: () => Promise<unknown> };
  isCheckingChartInputs: boolean;
  chartInputsReady: boolean;
};

/**
 * Loads chart-side derived dataset inputs when custom publish limits are
 * active.
 */
export function usePublishChartInputs({
  dashboard,
  chartDatasetIds,
  unsafeCharts,
  settings,
  savedSettings,
}: Readonly<UsePublishChartInputsOptions>): PublishChartInputsState {
  const needsChartInputs =
    chartDatasetIds.length > 0 &&
    unsafeCharts.length === 0 &&
    ((settings !== undefined && PublishSettings.hasLimits(settings)) ||
      (savedSettings !== undefined &&
        PublishSettings.hasLimits(savedSettings)));
  const [chartInputs, , chartInputsQuery] = useQuery({
    queryKey: ["publish-chart-inputs", dashboard],
    queryFn: async () => {
      return loadPublishDatasetInputs({ dashboard, visibility: "workspace" });
    },
    enabled: needsChartInputs,
    refetchOnMount: "always",
    staleTime: 0,
    gcTime: 0,
    meta: { persist: false },
  });
  const isCheckingChartInputs =
    needsChartInputs && chartInputsQuery.fetchStatus !== "idle";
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
