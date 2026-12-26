import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import {
  CONCEPT_ID,
  DATASET_ID,
  datasetGetAllMock,
  PRINCIPAL_KEY,
  VIRTUAL_DATASET_ID,
  virtualSourceDatasetGetAllMock,
} from "./QueryMediator.concepts.fixtures";
import type { DatasetIdFilter } from "./QueryMediator.concepts.fixtures";

/** SQL selecting from the concept backed by the virtual dataset. */
export const CONCEPT_SQL = `SELECT * FROM "concept_${CONCEPT_ID}"`;

/** Cached Parquet bytes representing a materialized virtual collection. */
export const MATERIALIZED_BYTES = new Blob(["materialized collection"]);

/** Seeds an in-memory relation cache with virtual and source entries. */
export async function seedRelationCache(): Promise<
  ReturnType<typeof createInMemoryRelationCache>
> {
  const relationCache = createInMemoryRelationCache();
  await relationCache.write({
    identity: {
      principal: PRINCIPAL_KEY,
      relation: { kind: "dataset", id: VIRTUAL_DATASET_ID },
      definition: { kind: "virtual_sql", text: CONCEPT_SQL },
      sourceVersion: undefined,
    },
    columns: "all",
    payload: MATERIALIZED_BYTES,
    staleAt: undefined,
  });
  await relationCache.write({
    identity: {
      principal: PRINCIPAL_KEY,
      relation: { kind: "dataset", id: DATASET_ID },
      definition: undefined,
      sourceVersion: undefined,
    },
    columns: "all",
    payload: new Blob(["source collection"]),
    staleAt: undefined,
  });
  return relationCache;
}

/** Configures dataset and virtual-dataset lookup mocks for cached queries. */
export function configureCachedDatasetMocks(): void {
  datasetGetAllMock.mockImplementation(async (filters?: DatasetIdFilter) => {
    return (filters?.where?.id?.in ?? []).map((id) => {
      return {
        id,
        name: "Collection",
        workspaceId: "eeeeeeee-5555-4555-8555-eeeeeeeeeeee",
        sourceType: id === VIRTUAL_DATASET_ID ? "virtual" : "csv_file",
      };
    });
  });
  virtualSourceDatasetGetAllMock.mockResolvedValue([
    { datasetId: VIRTUAL_DATASET_ID, rawSql: CONCEPT_SQL },
  ]);
}
