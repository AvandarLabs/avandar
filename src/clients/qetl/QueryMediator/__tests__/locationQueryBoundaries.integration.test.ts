/**
 * A scope change at each asynchronous step of a query over a located source,
 * including a warmed virtual relation over it, must publish no result.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import {
  LOCATED_DATASET_ID,
  LOCATED_PRINCIPAL_KEY,
  LOCATED_WORKSPACE_ID,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  ACQUIRED_PARQUET_BLOB,
  acquireMock,
  createLocatedWorkspaceMediator,
  csvSourceGetAllMock,
  datasetGetAllMock,
  loadParquetMock,
  resetLocatedCoverageTestState,
  runRawQueryMock,
  VIRTUAL_LOCATED_DATASET_ID,
  virtualSourceGetAllMock,
} from "@/clients/qetl/QueryMediator/__tests__/locationColumnsOnLoad.coverage.fixtures";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import type { User } from "$/models/User/User";
import type {
  QetlRunnerOptions,
  RunQetlQueryOptions as QetlRunQueryOptions,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";

const OTHER_USER_ID = "00000000-0000-4000-8000-000000000002" as User.Id;
const INNER_SQL = `SELECT "latitude" FROM "${LOCATED_DATASET_ID}"`;
const OUTER_SQL = `SELECT * FROM "${VIRTUAL_LOCATED_DATASET_ID}"`;
const WARMED_BYTES = new Blob(["warmed virtual rows"]);

let relationCache: InMemoryRelationCache;

function _createDeferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function _changeAccount(): void {
  LocationReadScope.onAuthChange("SIGNED_IN", OTHER_USER_ID);
}

function _getQueriedSql(): string[] {
  return runRawQueryMock.mock.calls.map((call) => {
    return call[0] as string;
  });
}

async function _createMediator(
  overrides: Partial<Omit<QetlRunnerOptions, "relationCache">> = {},
): ReturnType<typeof createLocatedWorkspaceMediator> {
  return await createLocatedWorkspaceMediator({
    relationCache,
    getQueryDependencies: async (rawSql) => {
      return rawSql.includes(VIRTUAL_LOCATED_DATASET_ID)
        ? [VIRTUAL_LOCATED_DATASET_ID]
        : [LOCATED_DATASET_ID];
    },
    getDuckDbLeaseDatasetIds: async () => {
      return [VIRTUAL_LOCATED_DATASET_ID, LOCATED_DATASET_ID];
    },
    planConceptRelations: async () => {
      return [];
    },
    ...overrides,
  });
}

/** Each branch names one `returnType`, which picks a `runQuery` overload. */
async function _runOuterQuery({
  mediator,
  returnType,
  assertQueryRelations,
}: Readonly<{
  mediator: Awaited<ReturnType<typeof createLocatedWorkspaceMediator>>;
  returnType: "js" | "parquet";
  assertQueryRelations: QetlRunQueryOptions["assertQueryRelations"];
}>): Promise<unknown> {
  const query = { rawSql: OUTER_SQL, assertQueryRelations };
  return returnType === "parquet"
    ? await mediator.runQuery({ ...query, returnType })
    : await mediator.runQuery({ ...query, returnType });
}

async function _warmVirtualRelation(
  tier: "queryable" | "storage",
): Promise<void> {
  await relationCache.write({
    identity: {
      principal: LOCATED_PRINCIPAL_KEY,
      relation: { kind: "dataset", id: VIRTUAL_LOCATED_DATASET_ID },
      definition: { kind: "virtual_sql", text: INNER_SQL },
      sourceVersion: undefined,
    },
    columns: "all",
    payload: WARMED_BYTES,
    staleAt: undefined,
  });
  if (tier === "queryable") {
    QueryableRelationColumns.remember({
      datasetId: VIRTUAL_LOCATED_DATASET_ID,
      columns: "all",
      staleAt: undefined,
    });
  }
}

beforeEach(() => {
  vi.restoreAllMocks();
  relationCache = resetLocatedCoverageTestState();
  const datasets = [
    { id: LOCATED_DATASET_ID, name: "located", sourceType: "csv_file" },
    { id: VIRTUAL_LOCATED_DATASET_ID, name: "virtual", sourceType: "virtual" },
  ];
  datasetGetAllMock.mockImplementation(
    async (filters?: { where?: { id?: { in?: readonly string[] } } }) => {
      const requestedIds = filters?.where?.id?.in ?? [];
      return datasets
        .filter(({ id }) => {
          return requestedIds.includes(id);
        })
        .map((dataset) => {
          return { ...dataset, workspaceId: LOCATED_WORKSPACE_ID };
        });
    },
  );
  csvSourceGetAllMock.mockResolvedValue([{ datasetId: LOCATED_DATASET_ID }]);
  virtualSourceGetAllMock.mockResolvedValue([
    { datasetId: VIRTUAL_LOCATED_DATASET_ID, rawSql: INNER_SQL },
  ]);
  runRawQueryMock.mockImplementation(
    async (_rawSql: string, options?: { returnType?: string }) => {
      return options?.returnType === "parquet"
        ? ACQUIRED_PARQUET_BLOB
        : { data: [] };
    },
  );
});

describe.each(["queryable", "storage"] as const)(
  "a warmed virtual relation over a located source (%s tier)",
  (tier) => {
    it.each(["js", "parquet"] as const)(
      "runs no final SQL and stores nothing when the nested check rejects (%s)",
      async (returnType) => {
        await _warmVirtualRelation(tier);
        const mediator = await _createMediator();
        const write = vi.spyOn(relationCache, "write");

        await expect(
          _runOuterQuery({
            mediator,
            returnType,
            assertQueryRelations: async ({ isNested }) => {
              if (isNested) {
                throw new Error("nested relation refused");
              }
            },
          }),
        ).rejects.toThrow("nested relation refused");

        expect(_getQueriedSql()).not.toContain(OUTER_SQL);
        expect(acquireMock).not.toHaveBeenCalled();
        expect(write).not.toHaveBeenCalled();
      },
    );

    it.each(["js", "parquet"] as const)(
      "runs no final SQL and stores nothing when access ends mid-fetch (%s)",
      async (returnType) => {
        await _warmVirtualRelation(tier);
        const mediator = await _createMediator();
        const write = vi.spyOn(relationCache, "write");
        const started = _createDeferred();
        const finish = _createDeferred();
        acquireMock.mockImplementationOnce(async () => {
          started.resolve();
          await finish.promise;
          return {
            ref: { kind: "dataset", id: LOCATED_DATASET_ID },
            parquetBlob: ACQUIRED_PARQUET_BLOB,
            sourceVersion: undefined,
            maxAgeMs: undefined,
          };
        });

        const pending = _runOuterQuery({
          mediator,
          returnType,
          assertQueryRelations: vi.fn(),
        }).catch((error: unknown) => {
          return error;
        });
        await started.promise;
        _changeAccount();
        finish.resolve();

        expect(await pending).toBeInstanceOf(LocationReadScopeError);
        expect(_getQueriedSql()).toEqual([]);
        expect(loadParquetMock).not.toHaveBeenCalled();
        expect(write).not.toHaveBeenCalled();
        expect(
          QueryableRelationColumns.getColumns(VIRTUAL_LOCATED_DATASET_ID),
        ).toBeUndefined();
      },
    );
  },
);

it("gives the nested read the same lease and check but no outer restrictions", async () => {
  await _warmVirtualRelation("storage");
  const planConceptRelations = vi.fn(async () => {
    return [];
  });
  const mediator = await _createMediator({ planConceptRelations });
  const coordinate = vi.spyOn(
    DatasetDuckDbCoordinator,
    "runCoordinatedDatasetDuckDbOperation",
  );
  const assertQueryRelations = vi.fn();
  const restrictions = [
    { conceptId: "cccccccc-3333-4333-8333-cccccccccccc", externalIds: ["p1"] },
  ] as never;

  await mediator.runQuery({
    rawSql: OUTER_SQL,
    assertQueryRelations,
    conceptSpineRestrictions: restrictions,
  });

  expect(planConceptRelations.mock.calls).toEqual([
    [{ rawSql: OUTER_SQL, conceptSpineRestrictions: restrictions }],
    [{ rawSql: INNER_SQL, conceptSpineRestrictions: [] }],
  ]);
  expect(
    assertQueryRelations.mock.calls.map(([call]) => {
      return call.isNested;
    }),
  ).toEqual([false, true]);
  const [outer, nested] = coordinate.mock.calls.map(([options]) => {
    return options.lease;
  });
  expect(outer).toBeUndefined();
  expect(nested).toBeDefined();
});

describe.each([
  ["without a limit", ""],
  ["with a limit", " LIMIT 10"],
])("a ticket revoked before loading, %s", (_label, limit) => {
  it.each([
    "concept planning",
    "relation assertion",
    "expanded authorization",
    "lease acquisition",
  ] as const)("rejects when access ends during %s", async (boundary) => {
    const started = _createDeferred();
    const finish = _createDeferred();
    const pauseAt = async (step: typeof boundary): Promise<void> => {
      if (step === boundary) {
        started.resolve();
        await finish.promise;
      }
    };
    const runCoordinated =
      DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation;
    vi.spyOn(
      DatasetDuckDbCoordinator,
      "runCoordinatedDatasetDuckDbOperation",
    ).mockImplementation(async (options) => {
      await pauseAt("lease acquisition");
      return await runCoordinated(options);
    });
    const otherId = VIRTUAL_LOCATED_DATASET_ID;
    const mediator = await _createMediator({
      getQueryDependencies: async () => {
        return [LOCATED_DATASET_ID];
      },
      planConceptRelations: async () => {
        await pauseAt("concept planning");
        return boundary === "expanded authorization"
          ? [
              {
                ref: {
                  kind: "concept",
                  id: "cccccccc-3333-4333-8333-cccccccccccc",
                },
                contributingDatasetIds: [otherId],
              } as never,
            ]
          : [];
      },
      assertQueryDependencies: async (datasetIds) => {
        await pauseAt("expanded authorization");
        return [...datasetIds];
      },
    });

    const pending = mediator
      .runQuery({
        rawSql: `${INNER_SQL}${limit}`,
        assertQueryRelations: async () => {
          await pauseAt("relation assertion");
        },
      })
      .catch((error: unknown) => {
        return error;
      });
    await started.promise;
    _changeAccount();
    finish.resolve();

    expect(await pending).toBeInstanceOf(LocationReadScopeError);
    expect(acquireMock).not.toHaveBeenCalled();
    expect(loadParquetMock).not.toHaveBeenCalled();
    expect(_getQueriedSql()).toEqual([]);
  });
});
