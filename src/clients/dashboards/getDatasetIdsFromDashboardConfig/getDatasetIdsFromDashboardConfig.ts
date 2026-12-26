import { analyzeDashboardCharts } from "@/clients/dashboards/analyzeDashboardCharts/analyzeDashboardCharts";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

/** Gets dataset IDs referenced by chart queries, rejecting unsafe queries. */
export function getDatasetIdsFromDashboardConfig(
  config: unknown,
): Dataset.Id[] {
  return Array.from(
    new Set(
      analyzeDashboardCharts(config).flatMap((chart) => {
        if (chart.analysis.status === "error") {
          throw chart.analysis.error;
        }
        return chart.analysis.datasetIds;
      }),
    ),
  );
}
