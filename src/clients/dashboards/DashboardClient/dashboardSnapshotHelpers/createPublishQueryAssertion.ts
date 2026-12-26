import { makeBucketRecord } from "@avandar/utils";
import { getLimitedDerivedDatasetSources } from "$/models/DataPage/publishing/getLimitedDerivedDatasetSources/getLimitedDerivedDatasetSources";
import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { PublishBlockedError } from "@/clients/dashboards/DashboardClient/PublishBlockedError";
import { getDatasetReadsFromSql } from "@/clients/dashboards/getDerivedDatasetReads/getDatasetReadsFromSql";
import { MapPublishInputError } from "@/clients/maps/MapSnapshot/MapPublishInputError";
import type { PublishDatasetRead, PublishMap } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { QueryRelationAssertion } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";

type PublishQueryAssertionOptions = {
  settings: PublishSettings.T;
  workspaceId: Workspace.Id;
  datasets: readonly Dataset.T[];
  datasetColumns: readonly DatasetColumn.T[];
  map: Pick<PublishMap, "mapId" | "name">;
};

/** Validates live dataset sources while compiling public map queries. */
export function createPublishQueryAssertion(options: Readonly<PublishQueryAssertionOptions>): QueryRelationAssertion {
  const datasets = new Map(options.datasets.map((dataset) => [dataset.id, dataset]));
  const columnsByDataset = makeBucketRecord(options.datasetColumns, { key: "datasetId", valueKey: "name" });
  const availableColumnsByDatasetId = new Map(options.datasets.map((dataset) => [dataset.id, columnsByDataset[dataset.id] ?? []]));
  const requireDataset = (datasetId: Dataset.Id): Dataset.T => {
    const dataset = datasets.get(datasetId);
    if (!dataset || dataset.workspaceId !== options.workspaceId) {
      throw new MapPublishInputError({ mapId: options.map.mapId, mapName: options.map.name });
    }
    return dataset;
  };
  return (check) => {
    const conceptDatasetIds = new Map(check.conceptRelations.map((plan) => [plan.ref.id, plan.contributingDatasetIds]));
    const sourceReads = check.derivedDatasetId !== undefined
      ? getDatasetReadsFromSql({ rawSql: check.rawSql, conceptDatasetIds, availableColumnsByDatasetId })
      : check.conceptRelations.flatMap((plan) => plan.contributingDatasetIds.map((datasetId) => ({ datasetId, columnNames: "unknown" as const })));
    const reads: PublishDatasetRead[] = sourceReads.map((read) => {
      const dataset = requireDataset(read.datasetId);
      return { ...read, datasetName: dataset.name, availableColumns: columnsByDataset[dataset.id] ?? [] };
    });
    const derivedDatasetId = check.derivedDatasetId;
    if (derivedDatasetId !== undefined) {
      const dataset = requireDataset(derivedDatasetId);
      const derivedDataset = { datasetId: dataset.id, datasetName: dataset.name, sourceReads: reads };
      const limitedSources = getLimitedDerivedDatasetSources({ derivedDataset, settings: options.settings });
      const mode = options.settings.slices[dataset.id]?.mode;
      if ((mode === undefined || mode === "queried") && limitedSources.length > 0) {
        throw new PublishBlockedError([{ kind: "derived_dataset_needs_choice", datasetId: dataset.id, datasetName: dataset.name, limitedSources }]);
      }
      return;
    }
    const { blockers } = planPublishDatasets({ settings: options.settings, datasets: [], charts: [], pageFilterColumns: [], maps: [{ ...options.map, reads }] });
    if (blockers.length > 0) {
      throw new PublishBlockedError(blockers);
    }
  };
}
