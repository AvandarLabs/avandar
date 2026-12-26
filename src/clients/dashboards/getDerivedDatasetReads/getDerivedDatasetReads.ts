import { makeBucketRecord } from "@avandar/utils";
import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { getDatasetReadsFromSql } from "@/clients/dashboards/getDerivedDatasetReads/getDatasetReadsFromSql";
import type { DatasetSqlRead } from "@/clients/dashboards/getDerivedDatasetReads/getDatasetReadsFromSql";
import type { PublishDatasetRead, PublishDerivedDataset } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { DatasetColumnMapping } from "$/models/ontology/AttributeMapping/DatasetColumnMapping/DatasetColumnMapping";
import type { WorkspaceMapQueryMetadata } from "@/clients/maps/MapSnapshot/loadMapQueryInputs/loadMapQueryInputs";

/**
 * Resolves each derived dataset's source tree for chart and map publication.
 * Every level keeps its own source columns and repeated paths merge by id.
 */
export function getDerivedDatasetReads({ datasetIds, metadata, datasetColumnMappings }: Readonly<{
  datasetIds: readonly Dataset.Id[];
  metadata: WorkspaceMapQueryMetadata;
  datasetColumnMappings: readonly DatasetColumnMapping.T[];
}>): PublishDerivedDataset[] {
  const columnsByDataset = makeBucketRecord(metadata.datasetColumns, { key: "datasetId", valueKey: "name" });
  const availableColumnsByDatasetId = new Map(metadata.datasets.map((entry) => [entry.id, columnsByDataset[entry.id] ?? []]));
  const datasets = new Map(metadata.datasets.map((dataset) => [dataset.id, dataset]));
  const concepts = new Map<Concept.Id, Dataset.Id[]>();
  metadata.conceptAttributes.forEach((attribute) => {
    const ids = datasetColumnMappings.filter((mapping) => mapping.conceptAttributeId === attribute.id).map((mapping) => mapping.datasetId);
    concepts.set(attribute.conceptId, [...new Set([...(concepts.get(attribute.conceptId) ?? []), ...ids])]);
  });
  return [...new Set(datasetIds)].flatMap((datasetId) => {
    const dataset = datasets.get(datasetId);
    if (!metadata.virtualSqlByDatasetId.has(datasetId) && dataset?.sourceType !== "virtual") {
      return [];
    }
    const sourceReads = new Map<Dataset.Id, PublishDatasetRead>();
    const visit = (id: Dataset.Id, visited: ReadonlySet<Dataset.Id>): void => {
      const rawSql = metadata.virtualSqlByDatasetId.get(id);
      if (rawSql === undefined) {
        if (datasets.get(id)?.sourceType === "virtual") {
          throw new Error("Cannot determine dataset query dependencies.");
        }
        return;
      }
      getDatasetReadsFromSql({ rawSql, conceptDatasetIds: concepts, availableColumnsByDatasetId }).forEach((read: DatasetSqlRead) => {
        if (read.datasetId === datasetId) {
          return;
        }
        const source = datasets.get(read.datasetId);
        const earlier = sourceReads.get(read.datasetId);
        sourceReads.set(read.datasetId, {
          ...read,
          datasetName: source?.name ?? i18n._(msg`a dataset hidden from you`),
          availableColumns: source ? (columnsByDataset[source.id] ?? []) : undefined,
          columnNames: earlier?.columnNames === "unknown" || read.columnNames === "unknown" ? "unknown" : [...new Set([...(earlier?.columnNames ?? []), ...read.columnNames])],
        });
        if (!visited.has(read.datasetId)) {
          visit(read.datasetId, new Set([...visited, read.datasetId]));
        }
      });
    };
    visit(datasetId, new Set([datasetId]));
    return [{ datasetId, datasetName: dataset?.name ?? i18n._(msg`a dataset hidden from you`), sourceReads: [...sourceReads.values()] }];
  });
}
