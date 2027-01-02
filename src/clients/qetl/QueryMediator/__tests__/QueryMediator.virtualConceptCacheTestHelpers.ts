import { expect, vi } from "vitest";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import {
  CONCEPT_ID,
  CONCEPT_PLAN,
  DATASET_ID,
  datasetGetAllMock,
  getTableOrViewNamesMock,
  loadParquetMock,
  PRINCIPAL_KEY,
  runRawQueryMock,
  SPINE_TABLE,
  VIRTUAL_DATASET_ID,
  virtualSourceDatasetGetAllMock,
} from "./QueryMediator.concepts.fixtures";
import type { VirtualLocationSource } from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DatasetIdFilter } from "./QueryMediator.concepts.fixtures";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  QetlRunnerOptions,
  QetlRunQuery,
  WorkspaceRunnerAuthorization,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import type { Mock, MockInstance } from "vitest";

/** SQL selecting from the concept backed by the virtual dataset. */
export const CONCEPT_SQL = `SELECT * FROM "concept_${CONCEPT_ID}"`;

/** Cached Parquet bytes representing a materialized virtual collection. */
export const MATERIALIZED_BYTES = new Blob(["materialized collection"]);

/** The verified sources behind {@link MATERIALIZED_BYTES}. */
export const MATERIALIZED_SOURCES: readonly VirtualLocationSource[] = [
  { datasetId: DATASET_ID, state: "unbound" },
];

const USER_ID = "77777777-7777-4777-8777-777777777777" as User.Id;
/** The workspace every cached query runs in. */
export const WORKSPACE_ID =
  "eeeeeeee-5555-4555-8555-eeeeeeeeeeee" as Workspace.Id;

/** Signs in and returns the authorization a workspace query runs with. */
function _signIn(): WorkspaceRunnerAuthorization {
  CatalogReads.resetForTest();
  LocationReadScope.resetForTest();
  LocationReadScope.onAuthChange("SIGNED_IN", USER_ID);
  return {
    userId: USER_ID,
    workspaceId: WORKSPACE_ID,
    sessionGeneration: LocationReadScope.getSessionGeneration(),
    workspaceEpoch: LocationReadScope.getWorkspaceEpoch(WORKSPACE_ID),
  };
}

/** Seeds an in-memory relation cache with virtual and source entries. */
async function _seedRelationCache(
  virtualSources: readonly VirtualLocationSource[] | undefined,
): Promise<InMemoryRelationCache> {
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
    locationSources: virtualSources,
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

/** SQL reading every row of the virtual dataset. */
export const OUTER_SQL = `SELECT * FROM "${VIRTUAL_DATASET_ID}"`;

/** Bytes the concept query returns when it runs. */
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

/** Loads the tables a warm tier already holds. */
function _loadWarmViews(
  options: Readonly<{
    tier: "queryable" | "storage";
    virtualSources: readonly VirtualLocationSource[] | undefined;
  }>,
): Map<string, Blob> {
  const loaded = new Map<string, Blob>();
  if (options.tier === "queryable") {
    loaded.set(VIRTUAL_DATASET_ID, MATERIALIZED_BYTES);
    QueryableRelationColumns.remember({
      datasetId: VIRTUAL_DATASET_ID,
      columns: "all",
      staleAt: undefined,
      virtualSources: options.virtualSources ?? "unverified",
    });
  }
  return loaded;
}

type CreateCachedQueryOptions = Readonly<{
  tier: "queryable" | "storage";
  virtualSources?: readonly VirtualLocationSource[];
  assertQueryDependencies?: QetlRunnerOptions["assertQueryDependencies"];
  getDuckDbLeaseDatasetIds?: QetlRunnerOptions["getDuckDbLeaseDatasetIds"];
}>;

/** A runner over a warm virtual dataset, with spies on what it reads. */
export type CachedQuery = Readonly<{
  loaded: Map<string, Blob>;
  relationCache: InMemoryRelationCache;
  runQuery: QetlRunQuery;
  planConceptRelations: Mock<
    NonNullable<QetlRunnerOptions["planConceptRelations"]>
  >;
  getDuckDbLeaseConceptIds: Mock<
    NonNullable<QetlRunnerOptions["getDuckDbLeaseConceptIds"]>
  >;
  readPayload: MockInstance<InMemoryRelationCache["readPayload"]>;
  write: MockInstance<InMemoryRelationCache["write"]>;
}>;

/**
 * Creates a runner whose virtual dataset is warm in one tier. Its rows name
 * `virtualSources`, or nothing when that is `undefined`.
 */
export async function createCachedQuery(
  options: CreateCachedQueryOptions,
): Promise<CachedQuery> {
  const { tier, virtualSources } = options;
  const workspaceAuthorization = _signIn();
  const { createQetlQueryRunner } =
    await import("@/clients/qetl/QueryMediator/queryRunner");
  const relationCache = await _seedRelationCache(virtualSources);
  const loaded = _loadWarmViews({ tier, virtualSources });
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
    workspaceAuthorization,
    assertQueryDependencies: options.assertQueryDependencies,
    getQueryDependencies: async (rawSql) => {
      return rawSql === OUTER_SQL ? [VIRTUAL_DATASET_ID] : [];
    },
    planConceptRelations,
    getDuckDbLeaseDatasetIds:
      options.getDuckDbLeaseDatasetIds ??
      (async () => {
        return [VIRTUAL_DATASET_ID, DATASET_ID];
      }),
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
