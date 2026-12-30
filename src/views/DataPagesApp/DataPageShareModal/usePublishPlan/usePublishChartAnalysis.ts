import { useMemo } from "react";
import { analyzeDataPageCharts } from "@/clients/dataPages/analyzeDataPageCharts/analyzeDataPageCharts";
import { DataPageSliceBuilder } from "@/clients/dataPages/DataPageSliceBuilder/DataPageSliceBuilder";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { PublishChart } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { PreviewChart } from "./usePublishChartMetadata";
import type { AnalyzedDataPageChart } from "@/clients/dataPages/analyzeDataPageCharts/analyzeDataPageCharts";

/** Result of analyzing data page charts for publish planning. */
export type PublishChartAnalysis = {
  analyzedCharts: AnalyzedDataPageChart[];
  unsafeCharts: PreviewChart[];
  chartDatasetIds: Dataset.Id[];
  hasConfiguredDatasets: boolean;
  parsedCharts: PublishChart[];
  pageFilterColumns: string[];
};

function _getUnsafeCharts(
  analyzedCharts: readonly AnalyzedDataPageChart[],
): PreviewChart[] {
  return analyzedCharts.flatMap((chart) => {
    return chart.analysis.status === "error"
      ? [{ blockId: chart.blockId, name: chart.name }]
      : [];
  });
}

function _getChartDatasetIds(
  analyzedCharts: readonly AnalyzedDataPageChart[],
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
 * Analyzes data page charts and extracts dataset IDs, charts, and page
 * filters.
 */
export function usePublishChartAnalysis(
  config: DataPage.T["config"],
): PublishChartAnalysis {
  const analyzedCharts = useMemo(() => {
    return analyzeDataPageCharts(config);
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
      : DataPageSliceBuilder.getPublishChartsFromAnalysis({
          analyzedCharts,
          allDatasetIds: chartDatasetIds,
        });
  }, [analyzedCharts, chartDatasetIds, unsafeCharts]);
  const pageFilterColumns = useMemo(() => {
    return DataPageSliceBuilder.getPageFilterColumnsFromDataPageConfig(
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
