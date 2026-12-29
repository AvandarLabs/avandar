import { makeBucketMap, prop, propEq } from "@avandar/utils";
import type {
  OfflineChatSchema,
  OfflineChatSchemaColumn,
  OfflineChatSchemaDataset,
} from "$/types/offlineChat.types";

const MAX_DATASETS = 12;
const MAX_COLUMNS_TOTAL = 80;
const MAX_COLUMNS_PER_DATASET = 24;

function _selectTruncatedColumns(
  options: Readonly<{
    datasets: readonly OfflineChatSchemaDataset[];
    schemaColumns: readonly OfflineChatSchemaColumn[];
    preferredDatasetId?: string;
  }>,
): OfflineChatSchemaColumn[] {
  const { datasets, schemaColumns, preferredDatasetId } = options;
  const columnsByDataset = makeBucketMap(schemaColumns, { key: "dataset_id" });
  const hasPreferred =
    preferredDatasetId !== undefined &&
    datasets.some(propEq("id", preferredDatasetId));
  const orderedDatasetIds = hasPreferred
    ? [
        preferredDatasetId,
        ...datasets.map(prop("id")).filter((id) => {
          return id !== preferredDatasetId;
        }),
      ]
    : datasets.map(prop("id"));

  return orderedDatasetIds
    .flatMap((datasetId) => {
      return (columnsByDataset.get(datasetId) ?? []).slice(
        0,
        MAX_COLUMNS_PER_DATASET,
      );
    })
    .slice(0, MAX_COLUMNS_TOTAL);
}

function _truncateConceptMetadata(schema: OfflineChatSchema) {
  const concepts = (schema.concepts ?? []).slice(0, MAX_DATASETS);
  const keptConceptIds = new Set(concepts.map(prop("id")));
  const conceptAttributes = (schema.conceptAttributes ?? []).filter(
    (attribute) => {
      return keptConceptIds.has(attribute.concept_id);
    },
  );
  // Statuses are kept whole for every kept case type: they are what tells the
  // model which values `status` can hold.
  const conceptStatuses = (schema.conceptStatuses ?? []).filter((status) => {
    return keptConceptIds.has(status.concept_id);
  });
  return { concepts, conceptAttributes, conceptStatuses };
}

/**
 * Caps schema size so offline prefill stays within WebLLM context on 8 GB
 * machines. Prefers columns from `preferredDatasetId` when set.
 */
export function truncateSchemaForOffline(
  schema: OfflineChatSchema,
  preferredDatasetId?: string,
): OfflineChatSchema {
  const datasets = schema.datasets.slice(0, MAX_DATASETS);
  const columns = _selectTruncatedColumns({
    datasets,
    schemaColumns: schema.columns,
    preferredDatasetId,
  });
  const datasetIdSet = new Set(
    columns.map((column) => {
      return column.dataset_id;
    }),
  );
  // Keep dataset labels for table resolution when column metadata is empty.
  const trimmedDatasets: OfflineChatSchemaDataset[] =
    datasetIdSet.size > 0
      ? datasets.filter((dataset) => {
          return datasetIdSet.has(dataset.id);
        })
      : datasets;

  return {
    datasets: trimmedDatasets,
    columns,
    ..._truncateConceptMetadata(schema),
  };
}
