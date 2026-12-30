/**
 * Exercises private location lookup tracking, reload vs explicit removal at
 * `dropDuckDbTableViewAndFile`, partial failure retention, and scoped physical
 * cleanup under dataset leases during access revocation.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import {
  SANITIZE_RAW_QUERY_ERRORS,
  TRUSTED_INTERNAL_SQL,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import { dropDuckDbTableViewAndFile } from "@/clients/DuckDbClient/duckDbTableIntrospection";
import { LocationJoinSql } from "@/clients/DuckDbClient/LocationJoinSql/LocationJoinSql";
import {
  cleanupTrackedLocationLookups,
  dropTrackedLocationLookup,
  getTrackedLocationLookupDatasetIds,
  hasTrackedLocationLookup,
  markLocationLookupTracked,
  replaceLocationLookup,
  resetTrackedLocationLookupsForTest,
} from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { DuckDbClientOperations } from "@/clients/DuckDbClient/duckDbClientOperations";
import type * as duckdb from "@duckdb/duckdb-wasm";

const DATASET_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const DATASET_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const DATASET_C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

function _makeDropTableViewAndFile(
  options: Readonly<{
    getClient: () => DuckDbClientOperations;
    existingViews: ReadonlySet<string>;
  }>,
) {
  return vi.fn(
    async ({
      tableOrViewName,
      datasetDuckDbLease,
    }: {
      tableOrViewName: string;
      datasetDuckDbLease?: DatasetDuckDbLease;
    }) => {
      await dropDuckDbTableViewAndFile({
        client: options.getClient(),
        datasetDuckDbLease: datasetDuckDbLease!,
        hasTable: async () => {
          return false;
        },
        hasView: async (viewName) => {
          return options.existingViews.has(viewName);
        },
        tableOrViewName,
      });
    },
  );
}

function _makeFakeRunRawQuery(
  options: Readonly<{
    failOnSql?: (sql: string) => Error | undefined;
    rawCallOptions: Array<Record<PropertyKey, unknown> | undefined>;
    sqlCalls: string[];
  }>,
) {
  return vi.fn(
    async (sql: string, queryOptions?: Record<PropertyKey, unknown>) => {
      options.sqlCalls.push(sql);
      options.rawCallOptions.push(queryOptions);
      const forced = options.failOnSql?.(sql);
      if (forced !== undefined) {
        throw forced;
      }
      return { data: [] };
    },
  );
}

type FakeLifecycleClientDoubleOptions = Readonly<{
  connect: () => Promise<duckdb.AsyncDuckDBConnection>;
  closeConnection: () => Promise<void>;
  db: duckdb.AsyncDuckDB;
  existingViews: Set<string>;
  failOnSql?: (sql: string) => Error | undefined;
  rawCallOptions: Array<Record<PropertyKey, unknown> | undefined>;
  sqlCalls: string[];
}>;

function _makeFakeLifecycleClientDouble(
  options: FakeLifecycleClientDoubleOptions,
): DuckDbClientOperations {
  const client: DuckDbClientOperations =
    createPartialDoubleForTest<DuckDbClientOperations>({
      connect: options.connect,
      closeConnection: options.closeConnection,
      getDb: vi.fn(async () => {
        return options.db;
      }),
      runRawQuery: _makeFakeRunRawQuery({
        failOnSql: options.failOnSql,
        rawCallOptions: options.rawCallOptions,
        sqlCalls: options.sqlCalls,
      }),
      dropTableViewAndFile: _makeDropTableViewAndFile({
        getClient: () => {
          return client;
        },
        existingViews: options.existingViews,
      }),
    });
  return client;
}

function _createFakeLifecycleClient(
  options: Readonly<{
    existingViews?: Set<string>;
    failOnSql?: (sql: string) => Error | undefined;
  }> = {},
) {
  const existingViews = options.existingViews ?? new Set<string>();
  const sqlCalls: string[] = [];
  const rawCallOptions: Array<Record<PropertyKey, unknown> | undefined> = [];
  const conn = createPartialDoubleForTest<duckdb.AsyncDuckDBConnection>({});
  const db = createPartialDoubleForTest<duckdb.AsyncDuckDB>({
    dropFile: vi.fn(async () => {}),
    registerFileText: vi.fn(async () => {}),
  });
  const closeConnection = vi.fn(async () => {});
  const connect = vi.fn(async () => {
    return conn;
  });
  const client = _makeFakeLifecycleClientDouble({
    connect,
    closeConnection,
    db,
    existingViews,
    failOnSql: options.failOnSql,
    rawCallOptions,
    sqlCalls,
  });
  return {
    client,
    closeConnection,
    conn,
    connect,
    db,
    rawCallOptions,
    sqlCalls,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  resetTrackedLocationLookupsForTest();
  [DATASET_A, DATASET_B, DATASET_C].forEach((datasetId) => {
    DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(datasetId);
  });
});

describe("locationLookupLifecycle", () => {
  it("distinguishes reload preservation from explicit removal in dropDuckDbTableViewAndFile", async () => {
    const { client, db, sqlCalls } = _createFakeLifecycleClient({
      existingViews: new Set([DATASET_A]),
    });
    markLocationLookupTracked(DATASET_A);

    await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
      datasetIds: [DATASET_A],
      operation: async (datasetDuckDbLease) => {
        await dropDuckDbTableViewAndFile({
          client,
          datasetDuckDbLease,
          hasTable: async () => {
            return false;
          },
          hasView: async () => {
            return true;
          },
          preserveLocationLookupForReload: true,
          tableOrViewName: DATASET_A,
        });
      },
    });

    expect(hasTrackedLocationLookup(DATASET_A)).toBe(true);
    expect(sqlCalls).toEqual(['DROP VIEW "$tableName$"']);

    sqlCalls.length = 0;
    await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
      datasetIds: [DATASET_A],
      operation: async (datasetDuckDbLease) => {
        await dropDuckDbTableViewAndFile({
          client,
          datasetDuckDbLease,
          hasTable: async () => {
            return false;
          },
          hasView: async () => {
            return true;
          },
          tableOrViewName: DATASET_A,
        });
      },
    });

    expect(hasTrackedLocationLookup(DATASET_A)).toBe(false);
    expect(sqlCalls).toEqual([
      'DROP VIEW "$tableName$"',
      `DROP VIEW IF EXISTS "ava_rows_${DATASET_A}"`,
      `DROP TABLE IF EXISTS "ava_geo_${DATASET_A}"`,
    ]);
    expect(db.dropFile).toHaveBeenCalledWith(DATASET_A);
  });

  it("retains tracking and marks the dataset invalid when dropping the lookup table fails partway", async () => {
    let shouldFailDrop = true;
    const { client, closeConnection, connect, sqlCalls } =
      _createFakeLifecycleClient({
        failOnSql: (sql) => {
          return shouldFailDrop &&
            sql === `DROP TABLE IF EXISTS "ava_geo_${DATASET_A}"`
            ? new Error("drop table failed")
            : undefined;
        },
      });
    markLocationLookupTracked(DATASET_A);

    await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
      datasetIds: [DATASET_A],
      operation: async (datasetDuckDbLease) => {
        await expect(
          dropTrackedLocationLookup({
            client,
            datasetDuckDbLease,
            tableName: DATASET_A,
          }),
        ).rejects.toThrow("drop table failed");
      },
    });

    expect(hasTrackedLocationLookup(DATASET_A)).toBe(true);
    expect(closeConnection).toHaveBeenCalledTimes(connect.mock.calls.length);
    expect(() => {
      DatasetDuckDbCoordinator.assertWorkspaceDatasetTables([DATASET_A]);
    }).toThrow(/invalid/i);

    shouldFailDrop = false;
    sqlCalls.length = 0;
    await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
      datasetIds: [DATASET_A],
      operation: async (datasetDuckDbLease) => {
        await dropTrackedLocationLookup({
          client,
          datasetDuckDbLease,
          tableName: DATASET_A,
        });
      },
    });
    expect(hasTrackedLocationLookup(DATASET_A)).toBe(false);
    expect(sqlCalls).toEqual([
      `DROP VIEW IF EXISTS "ava_rows_${DATASET_A}"`,
      `DROP TABLE IF EXISTS "ava_geo_${DATASET_A}"`,
    ]);
  });

  it("cleans up only scoped tracked datasets under dataset leases without leasing ava_geo_", async () => {
    const { client, sqlCalls } = _createFakeLifecycleClient({
      existingViews: new Set([DATASET_A, DATASET_C]),
    });
    const leaseSpy = vi.spyOn(
      DatasetDuckDbCoordinator,
      "runCoordinatedDatasetDuckDbOperation",
    );
    markLocationLookupTracked(DATASET_A);
    markLocationLookupTracked(DATASET_C);

    const cleaned = await cleanupTrackedLocationLookups({
      client,
      datasetIds: [DATASET_A, DATASET_B],
    });

    expect(cleaned).toEqual([DATASET_A]);
    expect(hasTrackedLocationLookup(DATASET_A)).toBe(false);
    expect(hasTrackedLocationLookup(DATASET_C)).toBe(true);
    expect(getTrackedLocationLookupDatasetIds()).toEqual([DATASET_C]);
    expect(leaseSpy).toHaveBeenCalledOnce();
    expect(leaseSpy.mock.calls[0]?.[0].datasetIds).toEqual([DATASET_A]);
    expect(sqlCalls).toEqual([
      'DROP VIEW "$tableName$"',
      `DROP VIEW IF EXISTS "ava_rows_${DATASET_A}"`,
      `DROP TABLE IF EXISTS "ava_geo_${DATASET_A}"`,
    ]);
  });

  it("cleans up all tracked datasets when unscoped, continues past one failure, and respects leases", async () => {
    let failDatasetA = true;
    const { client } = _createFakeLifecycleClient({
      existingViews: new Set([DATASET_A, DATASET_C]),
      failOnSql: (sql) => {
        return failDatasetA &&
          sql === `DROP TABLE IF EXISTS "ava_geo_${DATASET_A}"`
          ? new Error("A drop failed")
          : undefined;
      },
    });
    const leaseSpy = vi.spyOn(
      DatasetDuckDbCoordinator,
      "runCoordinatedDatasetDuckDbOperation",
    );
    markLocationLookupTracked(DATASET_A);
    markLocationLookupTracked(DATASET_C);

    await expect(cleanupTrackedLocationLookups({ client })).rejects.toThrow(
      "A drop failed",
    );
    expect(hasTrackedLocationLookup(DATASET_A)).toBe(true);
    expect(hasTrackedLocationLookup(DATASET_C)).toBe(false);
    expect([...(leaseSpy.mock.calls[0]?.[0].datasetIds ?? [])].sort()).toEqual([
      DATASET_A,
      DATASET_C,
    ]);

    await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
      datasetIds: [DATASET_B],
      operation: async (wrongLease) => {
        await expect(
          cleanupTrackedLocationLookups({
            client,
            datasetDuckDbLease: wrongLease,
          }),
        ).rejects.toThrow(/insufficient dataset lease/i);
      },
    });

    failDatasetA = false;
    await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
      datasetIds: [DATASET_A],
      operation: async (validLease) => {
        const retried = await cleanupTrackedLocationLookups({
          client,
          datasetDuckDbLease: validLease,
        });
        expect(retried).toEqual([DATASET_A]);
      },
    });
    expect(getTrackedLocationLookupDatasetIds()).toEqual([]);
    expect(await cleanupTrackedLocationLookups({ client })).toEqual([]);
  });

  it("stages CSV with unique names, sanitizes insert errors, drops staged files in finally, and tracks failed builds", async () => {
    const { client, conn, db, rawCallOptions, sqlCalls } =
      _createFakeLifecycleClient({
        failOnSql: (sql) => {
          return sql.startsWith(`INSERT INTO "ava_geo_${DATASET_A}"`)
            ? new Error("insert failed")
            : undefined;
        },
      });
    const lease = {} as DatasetDuckDbLease;

    await expect(
      replaceLocationLookup({
        client,
        conn,
        datasetDuckDbLease: lease,
        tableName: DATASET_A,
        locationJoin: {
          addressKeySql: LocationJoinSql.buildRowAddressKeySql(["street"]),
          lookupCsvText:
            'address_key,latitude,longitude,location_match\n"a",1,2,address\n',
          lookupRowCount: 1,
          outputColumnNames: {
            latitude: "latitude",
            longitude: "longitude",
            locationMatch: "location_match",
          },
        },
      }),
    ).rejects.toThrow("insert failed");

    expect(hasTrackedLocationLookup(DATASET_A)).toBe(true);
    const stagingName = (db.registerFileText as ReturnType<typeof vi.fn>).mock
      .calls[0]?.[0] as string;
    expect(stagingName).toContain(`ava_geo_${DATASET_A}`);
    expect(db.dropFile).toHaveBeenCalledExactlyOnceWith(stagingName);
    const insertIdx = sqlCalls.findIndex((sql) => {
      return sql.startsWith(`INSERT INTO "ava_geo_${DATASET_A}"`);
    });
    expect(rawCallOptions[insertIdx]?.[TRUSTED_INTERNAL_SQL]).toBe(true);
    expect(rawCallOptions[insertIdx]?.[SANITIZE_RAW_QUERY_ERRORS]).toBe(true);
    expect(rawCallOptions[insertIdx]?.params).toBeUndefined();
  });
});
