import { expect, vi } from "vitest";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import {
  CONCEPT_ID,
  CONCEPT_PLAN,
  getTableOrViewNamesMock,
  loadParquetMock,
  runRawQueryMock,
  SPINE_TABLE,
  DATASET_ID,
  datasetGetAllMock,
  PRINCIPAL_KEY,
  VIRTUAL_DATASET_ID,
  virtualSourceDatasetGetAllMock,
} from "./QueryMediator.concepts.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetIdFilter } from "./QueryMediator.concepts.fixtures";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { MockInstance } from "vitest";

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

/** Outer SQL query selecting from the cached virtual dataset. */
export const OUTER_SQL = `SELECT * FROM "${VIRTUAL_DATASET_ID}"`;
/** Current Parquet payload returned when the virtual concept query runs. */
export const CURRENT_BYTES = new Blob(["current collection"]);

function _configureCachedQueryMocks(loaded: Map<string, Blob>): void {
  getTableOrViewNamesMock.mockImplementation(async () => {
    return [...loaded.keys()];
  });
  configureCachedDatasetMocks();
  loadParquetMock.mockImplementation(
    async ({
      tableName,
      blob,
      datasetDuckDbLease,
    }: {
      tableName: string;
      blob: Blob;
      datasetDuckDbLease: DatasetDuckDbLease;
    }) => {
      expect(datasetDuckDbLease.datasetIds.has(tableName)).toBe(true);
      loaded.set(tableName, blob);
    },
  );
  runRawQueryMock.mockImplementation(
    async (
      rawSql: string,
      options?: { datasetDuckDbLease: DatasetDuckDbLease },
    ) => {
      if (rawSql === CONCEPT_SQL) {
        expect(options?.datasetDuckDbLease.datasetIds.has(SPINE_TABLE)).toBe(
          true,
        );
        return CURRENT_BYTES;
      }
      return rawSql === OUTER_SQL
        ? { data: [{ value: await loaded.get(VIRTUAL_DATASET_ID)?.text() }] }
        : { data: [] };
    },
  );
}

type CreateCachedQueryResult = {
  loaded: Map<string, Blob>;
  relationCache: Awaited<ReturnType<typeof seedRelationCache>>;
  runQuery: ReturnType<
    typeof import("@/clients/qetl/QueryMediator/queryRunner").createQetlQueryRunner
  >;
  planConceptRelations: ReturnType<typeof vi.fn>;
  getDuckDbLeaseConceptIds: ReturnType<typeof vi.fn>;
  readPayload: MockInstance<
    Awaited<ReturnType<typeof seedRelationCache>>["readPayload"]
  >;
  write: MockInstance<Awaited<ReturnType<typeof seedRelationCache>>["write"]>;
};

/** Creates a query runner with virtual and physical relation cache entries. */
export async function createCachedQuery(
  tier: "queryable" | "storage",
): Promise<CreateCachedQueryResult> {
  const { createQetlQueryRunner } =
    await import("@/clients/qetl/QueryMediator/queryRunner");
  const relationCache = await seedRelationCache();
  const loaded = new Map<string, Blob>();
  if (tier === "queryable") {
    loaded.set(VIRTUAL_DATASET_ID, MATERIALIZED_BYTES);
    QueryableRelationColumns.remember({
      datasetId: VIRTUAL_DATASET_ID,
      columns: "all",
      staleAt: undefined,
    });
  }
  _configureCachedQueryMocks(loaded);
  const planConceptRelations = vi.fn(async ({ rawSql }: { rawSql: string }) => {
    return rawSql === CONCEPT_SQL ? [CONCEPT_PLAN] : [];
  });
  const getDuckDbLeaseConceptIds = vi.fn(async () => {
    return [CONCEPT_ID];
  });
  const runQuery = createQetlQueryRunner({
    relationCache,
    principalKey: PRINCIPAL_KEY,
    getQueryDependencies: async (rawSql) => {
      return rawSql === OUTER_SQL ? [VIRTUAL_DATASET_ID] : [];
    },
    planConceptRelations,
    getDuckDbLeaseDatasetIds: async () => {
      return [VIRTUAL_DATASET_ID, DATASET_ID];
    },
    getDuckDbLeaseConceptIds,
  });
  return {
    loaded,
    relationCache,
    runQuery,
    planConceptRelations,
    getDuckDbLeaseConceptIds,
    readPayload: vi.spyOn(relationCache, "readPayload"),
    write: vi.spyOn(relationCache, "write"),
  };
}

type SharedRootQuery = {
  runQuery: ReturnType<
    typeof import("@/clients/qetl/QueryMediator/queryRunner").createQetlQueryRunner
  >;
  outerSql: string;
  sharedSql: string;
  leftId: Dataset.Id;
  rightId: Dataset.Id;
};

function _configureSharedRootMocks(options: {
  sharedId: Dataset.Id;
  sharedSql: string;
  rootSql: string;
}): void {
  const { sharedId, sharedSql, rootSql } = options;
  configureCachedDatasetMocks();
  datasetGetAllMock.mockImplementation(async (filters?: DatasetIdFilter) => {
    return (filters?.where?.id?.in ?? []).map((id) => {
      return {
        id,
        sourceType: id === DATASET_ID ? "csv_file" : "virtual",
      };
    });
  });
  virtualSourceDatasetGetAllMock.mockImplementation(
    async (filters: { where: { dataset_id: { in: Dataset.Id[] } } }) => {
      return filters.where.dataset_id.in.map((datasetId) => {
        return {
          datasetId,
          rawSql: datasetId === sharedId ? sharedSql : rootSql,
        };
      });
    },
  );
  runRawQueryMock.mockResolvedValue(CURRENT_BYTES);
}

/** Creates two virtual roots sharing the same nested virtual source. */
export async function createSharedRootQuery(): Promise<SharedRootQuery> {
  const { createQetlQueryRunner } =
    await import("@/clients/qetl/QueryMediator/queryRunner");
  const leftId = "dddddddd-4444-4444-8444-dddddddddddd" as Dataset.Id;
  const rightId = "eeeeeeee-5555-4555-8555-eeeeeeeeeeee" as Dataset.Id;
  const sharedId = VIRTUAL_DATASET_ID;
  const outerSql = `SELECT * FROM "${leftId}" JOIN "${rightId}" USING (person_id)`;
  const sharedSql = `SELECT * FROM "${DATASET_ID}"`;
  const rootSql = `SELECT * FROM "${sharedId}"`;
  const ids = [leftId, rightId, sharedId, DATASET_ID];
  _configureSharedRootMocks({ sharedId, sharedSql, rootSql });
  const runQuery = createQetlQueryRunner({
    relationCache: await seedRelationCache(),
    principalKey: PRINCIPAL_KEY,
    getQueryDependencies: async (rawSql) => {
      return rawSql === outerSql
        ? [leftId, rightId]
        : rawSql === sharedSql
          ? [DATASET_ID]
          : [sharedId];
    },
    planConceptRelations: async () => {
      return [];
    },
    getDuckDbLeaseDatasetIds: async () => {
      return ids;
    },
    getDuckDbLeaseConceptIds: async () => {
      return [];
    },
  });
  return { runQuery, outerSql, sharedSql, leftId, rightId };
}
