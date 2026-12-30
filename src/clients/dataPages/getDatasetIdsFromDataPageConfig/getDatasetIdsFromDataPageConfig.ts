import { analyzeDataPageCharts } from "@/clients/dataPages/analyzeDataPageCharts/analyzeDataPageCharts";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

/** Gets dataset IDs referenced by chart queries, rejecting unsafe queries. */
export function getDatasetIdsFromDataPageConfig(
  config: unknown,
): Dataset.Id[] {
  return Array.from(
    new Set(
      analyzeDataPageCharts(config).flatMap((chart) => {
        if (chart.analysis.status === "error") {
          throw chart.analysis.error;
        }
        return chart.analysis.datasetIds;
      }),
    ),
  );
}
