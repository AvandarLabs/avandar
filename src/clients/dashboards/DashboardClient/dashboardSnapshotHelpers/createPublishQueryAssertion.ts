import { makeBucketRecord } from "@avandar/utils";
import { getLimitedDerivedDatasetSources } from "$/models/DataPage/publishing/getLimitedDerivedDatasetSources/getLimitedDerivedDatasetSources";
import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { PublishBlockedError } from "@/clients/dashboards/DashboardClient/PublishBlockedError";
import { getDatasetReadsFromSql } from "@/clients/dashboards/getDerivedDatasetReads/getDatasetReadsFromSql";
import { MapPublishInputError } from "@/clients/maps/MapSnapshot/MapPublishInputError";
import type {
  PublishDatasetRead,
  PublishMap,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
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

function _assertDerivedDatasetQuery({
  dataset,
  reads,
  settings,
}: Readonly<{
  dataset: Dataset.T;
  reads: readonly PublishDatasetRead[];
  settings: PublishSettings.T;
}>): void {
  const limitedSources = getLimitedDerivedDatasetSources({
    derivedDataset: {
      datasetId: dataset.id,
      datasetName: dataset.name,
      sourceReads: reads,
    },
    settings,
  });
  const mode = settings.slices[dataset.id]?.mode;
  if ((mode === undefined || mode === "queried") && limitedSources.length > 0) {
    throw new PublishBlockedError([
      {
        kind: "derived_dataset_needs_choice",
        datasetId: dataset.id,
        datasetName: dataset.name,
        limitedSources,
      },
    ]);
  }
}

function _getAssertionSourceReads({
  check,
  availableColumnsByDatasetId,
}: Readonly<{
  check: Parameters<QueryRelationAssertion>[0];
  availableColumnsByDatasetId: ReadonlyMap<Dataset.Id, readonly string[]>;
}>): Array<{
  datasetId: Dataset.Id;
  columnNames: readonly string[] | "unknown";
}> {
  const conceptDatasetIds = new Map(
    check.conceptRelations.map((plan) => {
      return [plan.ref.id, plan.contributingDatasetIds];
    }),
  );
  if (check.derivedDatasetId !== undefined) {
    return getDatasetReadsFromSql({
      rawSql: check.rawSql,
      conceptDatasetIds,
      availableColumnsByDatasetId,
    });
  }
  return check.conceptRelations.flatMap((plan) => {
    return plan.contributingDatasetIds.map((datasetId) => {
      return { datasetId, columnNames: "unknown" as const };
    });
  });
}

function _buildAssertionLookup(
  options: Readonly<PublishQueryAssertionOptions>,
) {
  const datasets = new Map(
    options.datasets.map((dataset) => {
      return [dataset.id, dataset];
    }),
  );
  const columnsByDataset = makeBucketRecord(options.datasetColumns, {
    key: "datasetId",
    valueKey: "name",
  });
  const availableColumnsByDatasetId = new Map(
    options.datasets.map((dataset) => {
      return [dataset.id, columnsByDataset[dataset.id] ?? []];
    }),
  );
  const requireDataset = (datasetId: Dataset.Id): Dataset.T => {
    const dataset = datasets.get(datasetId);
    if (!dataset || dataset.workspaceId !== options.workspaceId) {
      throw new MapPublishInputError({
        mapId: options.map.mapId,
        mapName: options.map.name,
      });
    }
    return dataset;
  };
  return { columnsByDataset, availableColumnsByDatasetId, requireDataset };
}

/** Validates live dataset sources while compiling public map queries. */
export function createPublishQueryAssertion(
  options: Readonly<PublishQueryAssertionOptions>,
): QueryRelationAssertion {
  const { columnsByDataset, availableColumnsByDatasetId, requireDataset } =
    _buildAssertionLookup(options);
  return (check) => {
    const reads: PublishDatasetRead[] = _getAssertionSourceReads({
      check,
      availableColumnsByDatasetId,
    }).map((read) => {
      const dataset = requireDataset(read.datasetId);
      return {
        ...read,
        datasetName: dataset.name,
        availableColumns: columnsByDataset[dataset.id] ?? [],
      };
    });
    if (check.derivedDatasetId !== undefined) {
      _assertDerivedDatasetQuery({
        dataset: requireDataset(check.derivedDatasetId),
        reads,
        settings: options.settings,
      });
      return;
    }
    const { blockers } = planPublishDatasets({
      settings: options.settings,
      datasets: [],
      charts: [],
      pageFilterColumns: [],
      maps: [{ ...options.map, reads }],
    });
    if (blockers.length > 0) {
      throw new PublishBlockedError(blockers);
    }
  };
}
