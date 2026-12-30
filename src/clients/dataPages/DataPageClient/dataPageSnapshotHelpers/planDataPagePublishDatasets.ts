import { makeBucketRecord } from "@avandar/utils";
import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { PublishBlockedError } from "@/clients/dataPages/DataPageClient/PublishBlockedError";
import { DataPageSliceBuilder } from "@/clients/dataPages/DataPageSliceBuilder/DataPageSliceBuilder";
import type { DataPage } from "$/models/DataPage/DataPage";
import type {
  PublishDatasetsPlan,
  PublishDerivedDataset,
  PublishMap,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

type PlanDataPagePublishDatasetsOptions = {
  dataPage: DataPage.T;
  settings: PublishSettings.T;
  maps: readonly PublishMap[];
  datasets: readonly Dataset.T[];
  datasetIds: readonly Dataset.Id[];
  columns: readonly DatasetColumn.T[];
  derivedDatasets?: readonly PublishDerivedDataset[];
};

/** Computes and validates the publish dataset plan, throwing on blockers. */
export function planDataPagePublishDatasets(
  options: Readonly<PlanDataPagePublishDatasetsOptions>,
): PublishDatasetsPlan {
  const { dataPage, settings, maps, datasets, datasetIds, columns } = options;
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
    charts: DataPageSliceBuilder.getPublishChartsFromDataPageConfig({
      dataPageConfig: dataPage.config,
      allDatasetIds: datasetIds,
    }),
    pageFilterColumns:
      DataPageSliceBuilder.getPageFilterColumnsFromDataPageConfig(
        dataPage.config,
      ),
  });
  if (plan.blockers.length > 0) {
    throw new PublishBlockedError(plan.blockers);
  }
  return plan;
}
