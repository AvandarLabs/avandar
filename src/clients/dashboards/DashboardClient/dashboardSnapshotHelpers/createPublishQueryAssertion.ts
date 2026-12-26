import { makeBucketRecord } from "@avandar/utils";
import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { getLimitedDerivedDatasetSources } from "$/models/DataPage/publishing/getLimitedDerivedDatasetSources/getLimitedDerivedDatasetSources";
import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { PublishBlockedError } from "@/clients/dashboards/DashboardClient/PublishBlockedError";
import { getDatasetReadsFromSql } from "@/clients/dashboards/getDerivedDatasetReads/getDatasetReadsFromSql";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { MapPublishInputError } from "@/clients/maps/MapSnapshot/MapPublishInputError";
import { AvaQueryClient } from "@/config/AvaQueryClient";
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

type DerivedDatasetQueryAssertionOptions = Omit<
  PublishQueryAssertionOptions,
  "map"
> & {
  rootDatasetId: Dataset.Id;
  baseSql: string;
};

function _assertDerivedDatasetQuery({
  dataset,
  reads,
  settings,
}: Readonly<{
  dataset: Pick<Dataset.T, "id" | "name">;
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
  options: Readonly<
    Pick<
      PublishQueryAssertionOptions,
      "workspaceId" | "datasets" | "datasetColumns"
    >
  >,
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
  const getDataset = (datasetId: Dataset.Id): Dataset.T | undefined => {
    const dataset = datasets.get(datasetId);
    return dataset?.workspaceId === options.workspaceId ? dataset : undefined;
  };
  return { columnsByDataset, availableColumnsByDatasetId, getDataset };
}

function _requireMapDataset({
  datasetId,
  getDataset,
  map,
}: Readonly<{
  datasetId: Dataset.Id;
  getDataset: (datasetId: Dataset.Id) => Dataset.T | undefined;
  map: PublishQueryAssertionOptions["map"];
}>): Dataset.T {
  const dataset = getDataset(datasetId);
  if (!dataset) {
    throw new MapPublishInputError({
      mapId: map.mapId,
      mapName: map.name,
    });
  }
  return dataset;
}

function _assertMapPublishReads({
  options,
  reads,
}: Readonly<{
  options: Readonly<PublishQueryAssertionOptions>;
  reads: readonly PublishDatasetRead[];
}>): void {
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
}

/** Validates live dataset sources while compiling public map queries. */
export function createPublishQueryAssertion(
  options: Readonly<PublishQueryAssertionOptions>,
): QueryRelationAssertion {
  AvaQueryClient.removeQueries({
    queryKey: [VirtualDatasetClient.getClientName()],
  });
  const { columnsByDataset, availableColumnsByDatasetId, getDataset } =
    _buildAssertionLookup(options);
  return (check) => {
    const reads: PublishDatasetRead[] = _getAssertionSourceReads({
      check,
      availableColumnsByDatasetId,
    }).map((read) => {
      const dataset = _requireMapDataset({
        datasetId: read.datasetId,
        getDataset,
        map: options.map,
      });
      return {
        ...read,
        datasetName: dataset.name,
        availableColumns: columnsByDataset[dataset.id] ?? [],
      };
    });
    if (check.derivedDatasetId !== undefined) {
      _assertDerivedDatasetQuery({
        dataset: _requireMapDataset({
          datasetId: check.derivedDatasetId,
          getDataset,
          map: options.map,
        }),
        reads,
        settings: options.settings,
      });
      return;
    }
    _assertMapPublishReads({ options, reads });
  };
}

/** Validates live sources while publishing a derived chart dataset's rows. */
export function createDerivedDatasetQueryAssertion(
  options: Readonly<DerivedDatasetQueryAssertionOptions>,
): QueryRelationAssertion {
  const { columnsByDataset, availableColumnsByDatasetId, getDataset } =
    _buildAssertionLookup(options);
  return (check) => {
    const reads: PublishDatasetRead[] = _getAssertionSourceReads({
      check: {
        ...check,
        rawSql: check.isNested ? check.rawSql : options.baseSql,
        derivedDatasetId: options.rootDatasetId,
      },
      availableColumnsByDatasetId,
    }).map((read) => {
      const dataset = getDataset(read.datasetId);
      return {
        ...read,
        datasetName: dataset?.name ?? i18n._(msg`a dataset hidden from you`),
        availableColumns: dataset
          ? (columnsByDataset[dataset.id] ?? [])
          : undefined,
        columnNames: dataset ? read.columnNames : "unknown",
      };
    });
    _assertDerivedDatasetQuery({
      dataset: {
        id: options.rootDatasetId,
        name:
          getDataset(options.rootDatasetId)?.name ??
          i18n._(msg`a dataset hidden from you`),
      },
      reads,
      settings: options.settings,
    });
  };
}
