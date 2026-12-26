import { makeBucketRecord } from "@avandar/utils";
import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { PublishBlockedError } from "@/clients/dashboards/DashboardClient/PublishBlockedError";
import { DashboardSliceBuilder } from "@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type {
  PublishDatasetsPlan,
  PublishDerivedDataset,
  PublishMap,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

type BuildDashboardPublishPlanOptions = {
  dashboard: Dashboard.T;
  settings: PublishSettings.T;
  maps: readonly PublishMap[];
  datasets: readonly Dataset.T[];
  datasetIds: readonly Dataset.Id[];
  columns: readonly DatasetColumn.T[];
  derivedDatasets?: readonly PublishDerivedDataset[];
};

/** Computes and validates the publish dataset plan, throwing on blockers. */
export function buildDashboardPublishPlan(
  options: Readonly<BuildDashboardPublishPlanOptions>,
): PublishDatasetsPlan {
  const { dashboard, settings, maps, datasets, datasetIds, columns } = options;
  const columnsByDataset = makeBucketRecord(columns, {
    key: "datasetId",
    valueKey: "name",
  });
  const plan = planPublishDatasets({
    settings,
    maps,
    derivedDatasets: options.derivedDatasets,
    datasets: datasets.map((dataset) => {
      return {
        id: dataset.id,
        name: dataset.name,
        availableColumns: columnsByDataset[dataset.id] ?? [],
      };
    }),
    charts: DashboardSliceBuilder.getPublishCharts({
      dashboardConfig: dashboard.config,
      allDatasetIds: datasetIds,
    }),
    pageFilterColumns: DashboardSliceBuilder.getPageFilterColumns(
      dashboard.config,
    ),
  });
  if (plan.blockers.length > 0) {
    throw new PublishBlockedError(plan.blockers);
  }
  return plan;
}
