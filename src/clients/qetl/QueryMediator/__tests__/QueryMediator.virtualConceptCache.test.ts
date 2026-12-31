/** Tests guarded virtual acquisition through both relation cache tiers. */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import {
  CONCEPT_PLAN,
  DATASET_ID,
  datasetGetAllMock,
  datasetColumnGetAllMock,
  createConceptQetlClient,
  loadCsvMock,
  loadParquetMock,
  PRINCIPAL_KEY,
  resetConceptMediatorMocks,
  runRawQueryMock,
  VIRTUAL_DATASET_ID,
  virtualSourceDatasetGetAllMock,
} from "./QueryMediator.concepts.fixtures";
import {
  CONCEPT_SQL,
  MATERIALIZED_BYTES,
  configureCachedDatasetMocks,
  createCachedQuery,
  createSharedRootQuery,
  CURRENT_BYTES,
  OUTER_SQL,
} from "./QueryMediator.virtualConceptCacheTestHelpers";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { QueryRelationCheck } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";

beforeEach(() => {
  resetConceptMediatorMocks();
  QueryableRelationColumns.clear();
});

it("resolves a cold guarded physical source once without concept locks", async () => {
  const { createQetlQueryRunner } =
    await import("@/clients/qetl/QueryMediator/queryRunner");
  configureCachedDatasetMocks();
  const getDuckDbLeaseConceptIds = vi.fn(async () => {
    return [];
  });
  const lease = vi.spyOn(
    DatasetDuckDbCoordinator,
    "runCoordinatedDatasetDuckDbOperation",
  );
  const runQuery = createQetlQueryRunner({
    relationCache: createInMemoryRelationCache(),
    principalKey: PRINCIPAL_KEY,
    datasetColumnSource: "stored",
    getQueryDependencies: async () => {
      return [DATASET_ID];
    },
    planConceptRelations: async () => {
      return [];
    },
    getDuckDbLeaseConceptIds,
  });
  await runQuery({
    rawSql: `SELECT * FROM "${DATASET_ID}"`,
    assertQueryRelations: vi.fn(),
  });
  expect(datasetGetAllMock).toHaveBeenCalledTimes(1);
  expect(getDuckDbLeaseConceptIds).toHaveBeenCalledExactlyOnceWith([
    DATASET_ID,
  ]);
  expect(lease.mock.calls[0]?.[0].datasetIds).toEqual([DATASET_ID]);
  lease.mockRestore();
});

it("finishes needed-column reads before ordinary catalog reads", async () => {
  let releaseColumns = (_columns: never[]): void => {};
  let enterColumns = (): void => {};
  const entered = new Promise<void>((resolve) => {
    enterColumns = resolve;
  });
  const pendingColumns = new Promise<never[]>((resolve) => {
    releaseColumns = resolve;
  });
  datasetColumnGetAllMock.mockImplementationOnce(async () => {
    enterColumns();
    return pendingColumns;
  });
  const client = await createConceptQetlClient({
    getQueryDependencies: async () => {
      return [DATASET_ID];
    },
    planConceptRelations: async () => {
      return [];
    },
  });
  const running = client.runQuery({
    rawSql: `SELECT person_id FROM "${DATASET_ID}"`,
  });
  await entered;
  await Promise.resolve();
  const pendingReadCount = datasetColumnGetAllMock.mock.calls.length;
  releaseColumns([]);
  await running;
  expect(pendingReadCount).toBe(1);
});

describe.each(["queryable", "storage"] as const)(
  "virtual concept validation with a warm %s tier",
  (tier) => {
    it("validates nested contributors before reading or writing virtual bytes", async () => {
      const query = await createCachedQuery(tier);
      const assertQueryRelations = vi.fn(
        ({ conceptRelations: plans }: Readonly<QueryRelationCheck>) => {
          if (
            plans.some((plan) => {
              return plan.contributingDatasetIds.includes(DATASET_ID);
            })
          ) {
            throw new Error("Contributor is limited");
          }
        },
      );
      await expect(
        query.runQuery({ rawSql: OUTER_SQL, assertQueryRelations }),
      ).rejects.toThrow("Contributor is limited");
      expect(
        assertQueryRelations.mock.calls.map(([{ conceptRelations: plans }]) => {
          return plans;
        }),
      ).toEqual([[], [CONCEPT_PLAN]]);
      expect(runRawQueryMock).not.toHaveBeenCalled();
      expect(loadParquetMock).not.toHaveBeenCalled();
      expect(loadCsvMock).not.toHaveBeenCalled();
      expect(query.readPayload).not.toHaveBeenCalled();
      expect(query.write).not.toHaveBeenCalled();
      expect(query.loaded.get(VIRTUAL_DATASET_ID)).toBe(
        tier === "queryable" ? MATERIALIZED_BYTES : undefined,
      );
      expect(QueryableRelationColumns.getColumns(VIRTUAL_DATASET_ID)).toBe(
        tier === "queryable" ? "all" : undefined,
      );

      // The rejected op releases its lease and retains ordinary cache use.
      const ordinary = await query.runQuery({ rawSql: OUTER_SQL });
      expect(ordinary.data).toEqual([{ value: "materialized collection" }]);
      expect(assertQueryRelations).toHaveBeenCalledTimes(2);
      expect(query.write).not.toHaveBeenCalled();
    });

    it("materializes the allowed plan and uses its exact bytes on a warm connection", async () => {
      const query = await createCachedQuery(tier);
      const assertQueryRelations = vi.fn();
      const result = await query.runQuery({
        rawSql: OUTER_SQL,
        assertQueryRelations,
      });
      expect(result.data).toEqual([{ value: "current collection" }]);
      expect(
        assertQueryRelations.mock.calls.map(([{ conceptRelations: plans }]) => {
          return plans;
        }),
      ).toEqual([[], [CONCEPT_PLAN]]);
      expect(query.getDuckDbLeaseConceptIds).toHaveBeenCalledOnce();
      expect(
        query.readPayload.mock.calls.map(([entry]) => {
          return entry.tableName;
        }),
      ).toEqual([DATASET_ID]);
      expect(query.write).toHaveBeenCalledExactlyOnceWith({
        identity: {
          principal: PRINCIPAL_KEY,
          relation: { kind: "dataset", id: VIRTUAL_DATASET_ID },
          definition: { kind: "virtual_sql", text: CONCEPT_SQL },
          sourceVersion: undefined,
        },
        columns: "all",
        payload: CURRENT_BYTES,
        staleAt: undefined,
      });
      expect(query.loaded.get(VIRTUAL_DATASET_ID)).toBe(CURRENT_BYTES);
      expect(QueryableRelationColumns.getColumns(VIRTUAL_DATASET_ID)).toBe(
        "all",
      );
      expect(
        loadParquetMock.mock.calls.map(([options]) => {
          return options.tableName;
        }),
      ).toEqual([DATASET_ID, VIRTUAL_DATASET_ID]);
      expect(runRawQueryMock.mock.calls.at(-1)?.[0]).toBe(OUTER_SQL);
    });

    it("serves ordinary queries from the existing cache without nested planning", async () => {
      const query = await createCachedQuery(tier);
      const result = await query.runQuery({ rawSql: OUTER_SQL });
      expect(result.data).toEqual([{ value: "materialized collection" }]);
      expect(query.planConceptRelations).toHaveBeenCalledExactlyOnceWith({
        rawSql: OUTER_SQL,
        conceptSpineRestrictions: [],
      });
      expect(query.getDuckDbLeaseConceptIds).not.toHaveBeenCalled();
      expect(datasetGetAllMock).not.toHaveBeenCalled();
      expect(query.write).not.toHaveBeenCalled();
      expect(loadCsvMock).not.toHaveBeenCalled();
      expect(runRawQueryMock).toHaveBeenCalledOnce();
    });

    it("retains virtual cache state when nested execution rejects", async () => {
      const query = await createCachedQuery(tier);
      const execute = runRawQueryMock.getMockImplementation()!;
      runRawQueryMock.mockImplementation(
        async (
          rawSql: string,
          options: { datasetDuckDbLease: DatasetDuckDbLease },
        ) => {
          if (rawSql === CONCEPT_SQL) {
            throw new Error("Concept query is unavailable");
          }
          return await execute(rawSql, options);
        },
      );
      await expect(
        query.runQuery({ rawSql: OUTER_SQL, assertQueryRelations: vi.fn() }),
      ).rejects.toThrow("Concept query is unavailable");
      expect(query.write).not.toHaveBeenCalled();
      expect(query.loaded.get(VIRTUAL_DATASET_ID)).toBe(
        tier === "queryable" ? MATERIALIZED_BYTES : undefined,
      );
      expect(QueryableRelationColumns.getColumns(VIRTUAL_DATASET_ID)).toBe(
        tier === "queryable" ? "all" : undefined,
      );
      expect((await query.runQuery({ rawSql: OUTER_SQL })).data).toEqual([
        { value: "materialized collection" },
      ]);
    });

    it("propagates source lookup failures before a guarded cache read", async () => {
      const query = await createCachedQuery(tier);
      datasetGetAllMock.mockRejectedValueOnce(
        new Error("Dataset catalog is unavailable"),
      );
      await expect(
        query.runQuery({ rawSql: OUTER_SQL, assertQueryRelations: vi.fn() }),
      ).rejects.toThrow("Dataset catalog is unavailable");
      expect(runRawQueryMock).not.toHaveBeenCalled();
      expect(query.readPayload).not.toHaveBeenCalled();
      expect(query.write).not.toHaveBeenCalled();
    });

    it("requires a readable virtual source before a guarded cache read", async () => {
      const query = await createCachedQuery(tier);
      virtualSourceDatasetGetAllMock.mockResolvedValue([]);
      await expect(
        query.runQuery({ rawSql: OUTER_SQL, assertQueryRelations: vi.fn() }),
      ).rejects.toThrow("Cannot validate sources for every query dataset");
      expect(runRawQueryMock).not.toHaveBeenCalled();
      expect(query.readPayload).not.toHaveBeenCalled();
      expect(query.write).not.toHaveBeenCalled();
    });
  },
);

it("holds the virtual relation lease while its asynchronous concept assertion settles", async () => {
  const query = await createCachedQuery("queryable");
  const assertionGate = Promise.withResolvers<void>();
  const assertionEntered = Promise.withResolvers<void>();
  const guarded = query.runQuery({
    rawSql: OUTER_SQL,
    assertQueryRelations: async ({ conceptRelations: plans }) => {
      if (plans.length > 0) {
        assertionEntered.resolve();
        await assertionGate.promise;
      }
    },
  });
  await Promise.race([
    assertionEntered.promise,
    guarded.then(() => {
      throw new Error("Query completed before nested validation");
    }),
  ]);
  const competing = vi.fn(async () => {});
  const waiting = DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation(
    { datasetIds: [VIRTUAL_DATASET_ID], operation: competing },
  );
  await Promise.resolve();
  expect(competing).not.toHaveBeenCalled();
  expect(runRawQueryMock).not.toHaveBeenCalled();
  assertionGate.resolve();
  await Promise.all([guarded, waiting]);
  expect(competing).toHaveBeenCalledOnce();
});

it("acquires concept spine leases on a cold ordinary virtual query", async () => {
  const query = await createCachedQuery("storage");
  await query.relationCache.evict(
    [{ kind: "dataset", id: VIRTUAL_DATASET_ID }],
    PRINCIPAL_KEY,
  );
  const lease = vi.spyOn(
    DatasetDuckDbCoordinator,
    "runCoordinatedDatasetDuckDbOperation",
  );
  try {
    expect((await query.runQuery({ rawSql: OUTER_SQL })).data).toEqual([
      { value: await CURRENT_BYTES.text() },
    ]);
    expect(query.getDuckDbLeaseConceptIds).toHaveBeenCalledOnce();
    expect(
      lease.mock.calls.filter(([options]) => {
        return !options.lease;
      }),
    ).toHaveLength(2);
    expect(
      lease.mock.calls.filter(([options]) => {
        return options.lease;
      }),
    ).toHaveLength(1);
  } finally {
    lease.mockRestore();
  }
});

it("runs assertions for each root dataset sharing a nested virtual source", async () => {
  const query = await createSharedRootQuery();
  const checkedRoots: unknown[] = [];
  await expect(
    query.runQuery({
      rawSql: query.outerSql,
      assertQueryRelations: ({ rawSql, derivedDatasetId }) => {
        if (rawSql === query.sharedSql) {
          checkedRoots.push(derivedDatasetId);
          if (derivedDatasetId === query.rightId) {
            throw new Error("Shared source is limited");
          }
        }
      },
    }),
  ).rejects.toThrow("Shared source is limited");
  expect(checkedRoots).toEqual([query.leftId, query.rightId]);
});
