import type { Dataset } from "$/models/datasets/Dataset/Dataset";

/** The filters the publication tests' dataset clients understand. */
export type DatasetFilterShape = {
  where?: {
    id?: { in?: readonly string[] };
    dataset_id?: { in?: readonly string[]; eq?: string };
    linked_source_dataset_id?: { eq?: string };
  };
};

type VirtualDatasetRecord = {
  datasetId: Dataset.Id;
  rawSql: string | undefined;
};

/**
 * Answers `VirtualDatasetClient` reads from SQL kept in a test's memory.
 * Builds `getAll` and `getOne` over `sqlById`. No dataset is a linked one.
 */
export function createVirtualDatasetReads(
  sqlById: ReadonlyMap<Dataset.Id, string>,
): {
  getAll: (filters?: DatasetFilterShape) => Promise<VirtualDatasetRecord[]>;
  getOne: (filters: DatasetFilterShape) => Promise<VirtualDatasetRecord>;
} {
  return {
    getAll: async (filters) => {
      if (filters?.where?.linked_source_dataset_id) {
        return [];
      }
      const datasetIds = filters?.where?.dataset_id?.in;
      return [...sqlById]
        .filter(([id]) => {
          return !datasetIds || datasetIds.includes(id);
        })
        .map(([datasetId, rawSql]) => {
          return { datasetId, rawSql };
        });
    },
    getOne: async (filters) => {
      const datasetId = filters.where?.dataset_id?.eq as Dataset.Id;
      return { datasetId, rawSql: sqlById.get(datasetId) };
    },
  };
}
