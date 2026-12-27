import { useMemo } from "react";
import { analyzeDashboardCharts } from "@/clients/dashboards/analyzeDashboardCharts/analyzeDashboardCharts";
import { DashboardSliceBuilder } from "@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { PublishChart } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { PreviewChart } from "./usePublishChartMetadata";
import type { AnalyzedDashboardChart } from "@/clients/dashboards/analyzeDashboardCharts/analyzeDashboardCharts";

/** Result of analyzing dashboard charts for publish planning. */
export type PublishChartAnalysis = {
  analyzedCharts: AnalyzedDashboardChart[];
  unsafeCharts: PreviewChart[];
  chartDatasetIds: Dataset.Id[];
  hasConfiguredDatasets: boolean;
  parsedCharts: PublishChart[];
  pageFilterColumns: string[];
};

function _getUnsafeCharts(
  analyzedCharts: readonly AnalyzedDashboardChart[],
): PreviewChart[] {
  return analyzedCharts.flatMap((chart) => {
    return chart.analysis.status === "error"
      ? [{ blockId: chart.blockId, name: chart.name }]
      : [];
  });
}

function _getChartDatasetIds(
  analyzedCharts: readonly AnalyzedDashboardChart[],
): Dataset.Id[] {
  return Array.from(
    new Set(
      analyzedCharts.flatMap((chart) => {
        return chart.analysis.status === "ok" ? chart.analysis.datasetIds : [];
      }),
    ),
  );
}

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
  const unsafeCharts = useMemo(() => {
    return _getUnsafeCharts(analyzedCharts);
  }, [analyzedCharts]);
  const chartDatasetIds = useMemo(() => {
    return _getChartDatasetIds(analyzedCharts);
  }, [analyzedCharts]);
  const parsedCharts = useMemo(() => {
    return unsafeCharts.length > 0
      ? []
      : DashboardSliceBuilder.getPublishChartsFromAnalysis({
          analyzedCharts,
          allDatasetIds: chartDatasetIds,
        });
  }, [analyzedCharts, chartDatasetIds, unsafeCharts]);
  const pageFilterColumns = useMemo(() => {
    return DashboardSliceBuilder.getPageFilterColumnsFromDashboardConfig(
      config,
    );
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
