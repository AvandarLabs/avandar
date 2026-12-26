import { makeBucketRecord } from "@avandar/utils";
import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { getDatasetReadsFromSql } from "@/clients/dashboards/getDerivedDatasetReads/getDatasetReadsFromSql";
import type {
  PublishDatasetRead,
  PublishDerivedDataset,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumnMapping } from "$/models/ontology/AttributeMapping/DatasetColumnMapping/DatasetColumnMapping";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { DatasetSqlRead } from "@/clients/dashboards/getDerivedDatasetReads/getDatasetReadsFromSql";
import type { WorkspaceMapQueryMetadata } from "@/clients/maps/MapSnapshot/loadMapQueryInputs/loadMapQueryInputs";

type DerivedReadContext = {
  metadata: WorkspaceMapQueryMetadata;
  datasets: ReadonlyMap<Dataset.Id, Dataset.T>;
  columnsByDataset: Readonly<Record<Dataset.Id, readonly string[] | undefined>>;
  availableColumnsByDatasetId: ReadonlyMap<Dataset.Id, readonly string[]>;
  concepts: ReadonlyMap<Concept.Id, readonly Dataset.Id[]>;
};

function _mergeSourceRead({
  read,
  earlier,
  context,
}: Readonly<{
  read: DatasetSqlRead;
  earlier: PublishDatasetRead | undefined;
  context: DerivedReadContext;
}>): PublishDatasetRead {
  const source = context.datasets.get(read.datasetId);
  return {
    ...read,
    datasetName: source?.name ?? i18n._(msg`a dataset hidden from you`),
    availableColumns: source
      ? (context.columnsByDataset[source.id] ?? [])
      : undefined,
    columnNames:
      earlier?.columnNames === "unknown" || read.columnNames === "unknown"
        ? "unknown"
        : [...new Set([...(earlier?.columnNames ?? []), ...read.columnNames])],
  };
}

type CollectDerivedSourceReadsOptions = {
  rootDatasetId: Dataset.Id;
  id: Dataset.Id;
  visited: ReadonlySet<Dataset.Id>;
  sourceReads: Map<Dataset.Id, PublishDatasetRead>;
  context: DerivedReadContext;
};

function _collectDerivedSourceReads({
  rootDatasetId,
  id,
  visited,
  sourceReads,
  context,
}: Readonly<CollectDerivedSourceReadsOptions>): void {
  const rawSql = context.metadata.virtualSqlByDatasetId.get(id);
  if (rawSql === undefined) {
    if (context.datasets.get(id)?.sourceType === "virtual") {
      throw new Error("Cannot determine dataset query dependencies.");
    }
    return;
  }
  getDatasetReadsFromSql({
    rawSql,
    conceptDatasetIds: context.concepts,
    availableColumnsByDatasetId: context.availableColumnsByDatasetId,
  }).forEach((read: DatasetSqlRead) => {
    if (read.datasetId === rootDatasetId) {
      return;
    }
    sourceReads.set(
      read.datasetId,
      _mergeSourceRead({
        read,
        earlier: sourceReads.get(read.datasetId),
        context,
      }),
    );
    if (!visited.has(read.datasetId)) {
      _collectDerivedSourceReads({
        rootDatasetId,
        id: read.datasetId,
        visited: new Set([...visited, read.datasetId]),
        sourceReads,
        context,
      });
    }
  });
}

function _buildDerivedReadContext({
  metadata,
  datasetColumnMappings,
}: Readonly<{
  metadata: WorkspaceMapQueryMetadata;
  datasetColumnMappings: readonly DatasetColumnMapping.T[];
}>): DerivedReadContext {
  const columnsByDataset = makeBucketRecord(metadata.datasetColumns, {
    key: "datasetId",
    valueKey: "name",
  });
  const availableColumnsByDatasetId = new Map(
    metadata.datasets.map((entry) => {
      return [entry.id, columnsByDataset[entry.id] ?? []];
    }),
  );
  const datasets = new Map(
    metadata.datasets.map((dataset) => {
      return [dataset.id, dataset];
    }),
  );
  const concepts = new Map<Concept.Id, Dataset.Id[]>();
  metadata.conceptAttributes.forEach((attribute) => {
    const ids = datasetColumnMappings
      .filter((mapping) => {
        return mapping.conceptAttributeId === attribute.id;
      })
      .map((mapping) => {
        return mapping.datasetId;
      });
    concepts.set(attribute.conceptId, [
      ...new Set([...(concepts.get(attribute.conceptId) ?? []), ...ids]),
    ]);
  });
  return {
    metadata,
    datasets,
    columnsByDataset,
    availableColumnsByDatasetId,
    concepts,
  };
}

/**
 * Resolves each derived dataset's source tree for chart and map publication.
 * Every level keeps its own source columns and repeated paths merge by id.
 */
export function getDerivedDatasetReads({
  datasetIds,
  metadata,
  datasetColumnMappings,
}: Readonly<{
  datasetIds: readonly Dataset.Id[];
  metadata: WorkspaceMapQueryMetadata;
  datasetColumnMappings: readonly DatasetColumnMapping.T[];
}>): PublishDerivedDataset[] {
  const context = _buildDerivedReadContext({ metadata, datasetColumnMappings });
  return [...new Set(datasetIds)].flatMap((datasetId) => {
    const dataset = context.datasets.get(datasetId);
    if (
      !metadata.virtualSqlByDatasetId.has(datasetId) &&
      dataset?.sourceType !== "virtual"
    ) {
      return [];
    }
    const sourceReads = new Map<Dataset.Id, PublishDatasetRead>();
    _collectDerivedSourceReads({
      rootDatasetId: datasetId,
      id: datasetId,
      visited: new Set([datasetId]),
      sourceReads,
      context,
    });
    return [
      {
        datasetId,
        datasetName: dataset?.name ?? i18n._(msg`a dataset hidden from you`),
        sourceReads: [...sourceReads.values()],
      },
    ];
  });
}
