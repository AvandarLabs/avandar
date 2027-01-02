/**
 * Exercises location lookup error sanitization, located-to-unbound retirement,
 * explicit drop ordering, partial-view rollback, and recovery on next reload
 * through `DuckDbClient`.
 */

import { MIMEType } from "@avandar/utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  closeConnectionMock,
  connectMock,
  DATASET_ID,
  dropFileMock,
  importDuckDbModules,
  loggerErrorMock,
  loggerLogMock,
  queryMock,
  registerFileTextMock,
  resetDuckDbOwnershipMocks,
  stubWorker,
} from "@/clients/DuckDbClient/__tests__/DuckDbClient.ownership.fixtures";
import { LocationJoinSql } from "@/clients/DuckDbClient/LocationJoinSql/LocationJoinSql";
import type { DuckDbLocationJoin } from "@/clients/DuckDbClient/duckDbClientOperations";

const PARQUET_BLOB = new Blob(["parquet-bytes"], {
  type: MIMEType.APPLICATION_PARQUET,
});

const SAMPLE_CSV = [
  "address_key,latitude,longitude,location_match",
  '"123 main st, bogota",4.6097,-74.0817,address',
  "",
].join("\n");

function _makeLocationJoin(): DuckDbLocationJoin {
  return {
    addressKeySql: LocationJoinSql.buildRowAddressKeySql(["street", "city"]),
    lookupCsvText: SAMPLE_CSV,
    lookupRowCount: 1,
    outputColumnNames: {
      latitude: "latitude",
      longitude: "longitude",
      locationMatch: "location_match",
    },
  };
}

function _makeArrowTable(rows: ReadonlyArray<Record<string, unknown>>) {
  return {
    schema: { fields: [] },
    toArray: () => {
      return rows.map((row) => {
        return {
          toJSON: () => {
            return row;
          },
        };
      });
    },
  };
}

function _getQueryRows(
  options: Readonly<{ sql: string; existingViews: Set<string> }>,
): Array<Record<string, unknown>> {
  const { existingViews, sql } = options;
  if (sql.includes("information_schema.tables")) {
    const names = sql.includes("table_type = 'VIEW'")
      ? Array.from(existingViews)
      : [];
    return names.map((name) => {
      return { table_name: name };
    });
  }
  if (sql.startsWith("DESCRIBE SELECT * FROM read_parquet")) {
    return [
      { column_name: "street", column_type: "VARCHAR" },
      { column_name: "city", column_type: "VARCHAR" },
    ];
  }
  if (sql.startsWith("DESCRIBE")) {
    return [
      { column_name: "street", column_type: "VARCHAR" },
      { column_name: "latitude", column_type: "DOUBLE" },
    ];
  }
  return sql.includes("count(*)") ? [{ count: 3n }] : [];
}

function _installQueryResponder(
  options: Readonly<{
    existingViews?: Set<string>;
    onSql?: (sql: string) => void;
    failOnSql?: (sql: string) => Error | undefined;
  }> = {},
): void {
  const existingViews = options.existingViews ?? new Set<string>();
  queryMock.mockImplementation(async (sql: string) => {
    options.onSql?.(sql);
    const forcedError = options.failOnSql?.(sql);
    if (forcedError !== undefined) {
      throw forcedError;
    }
    const created = /^CREATE VIEW IF NOT EXISTS "([^"]+)"/.exec(sql)?.[1];
    if (created !== undefined) {
      existingViews.add(created);
    }
    const dropped = /^DROP VIEW (?:IF EXISTS )?"([^"]+)"/.exec(sql)?.[1];
    if (dropped !== undefined) {
      existingViews.delete(dropped);
    }
    return _makeArrowTable(_getQueryRows({ sql, existingViews }));
  });
}

function _serializeLogCalls(calls: readonly unknown[][]): string {
  return calls
    .map((args) => {
      return args
        .map((arg) => {
          return arg instanceof Error
            ? `${arg.message} ${arg.stack ?? ""}`
            : JSON.stringify(arg);
        })
        .join(" ");
    })
    .join("\n");
}

afterEach(() => {
  resetDuckDbOwnershipMocks();
});

describe("DuckDbClient location lookup failure and retirement transitions", () => {
  it("sanitizes failed lookup insert errors, drops the staged file, and marks the dataset invalid", async () => {
    vi.resetModules();
    stubWorker();
    const secretMarker = "SECRET_ADDRESS_MARKER_7741_BOGOTA";
    _installQueryResponder({
      failOnSql: (sql) => {
        if (sql.startsWith(`INSERT INTO "ava_geo_${DATASET_ID}"`)) {
          return new Error(`CSV parse failed on "${secretMarker}"`);
        }
        return undefined;
      },
    });
    const { DuckDbClient, DatasetDuckDbCoordinator } =
      await importDuckDbModules();

    let caughtError: unknown;
    try {
      await DuckDbClient.loadParquet({
        tableName: DATASET_ID,
        blob: PARQUET_BLOB,
        locationJoin: _makeLocationJoin(),
      });
    } catch (error) {
      caughtError = error;
    }

    expect(caughtError).toBeInstanceOf(Error);
    expect(String(caughtError)).not.toContain(secretMarker);
    expect(
      _serializeLogCalls([
        ...loggerErrorMock.mock.calls,
        ...loggerLogMock.mock.calls,
      ]),
    ).not.toContain(secretMarker);

    const stagingName = registerFileTextMock.mock.calls[0]?.[0] as string;
    expect(stagingName).toBeDefined();
    expect(dropFileMock).toHaveBeenCalledWith(stagingName);
    expect(closeConnectionMock).toHaveBeenCalledTimes(
      connectMock.mock.calls.length,
    );
    expect(() => {
      DatasetDuckDbCoordinator.assertWorkspaceDatasetTables([DATASET_ID]);
    }).toThrow(/invalid/i);
  });

  it("retires the tracked lookup on located-to-unbound reload and stays silent on later unbound loads", async () => {
    vi.resetModules();
    stubWorker();
    const sqlCalls: string[] = [];
    const existingViews = new Set<string>();
    _installQueryResponder({
      existingViews,
      onSql: (sql) => {
        sqlCalls.push(sql);
      },
    });
    const { DuckDbClient } = await importDuckDbModules();

    await DuckDbClient.loadParquet({
      tableName: DATASET_ID,
      blob: PARQUET_BLOB,
      locationJoin: _makeLocationJoin(),
    });
    sqlCalls.length = 0;

    await DuckDbClient.loadParquet({
      tableName: DATASET_ID,
      blob: PARQUET_BLOB,
    });
    const dropRowsIdx = sqlCalls.indexOf(
      `DROP VIEW IF EXISTS "ava_rows_${DATASET_ID}"`,
    );
    const dropLookupIdx = sqlCalls.indexOf(
      `DROP TABLE IF EXISTS "ava_geo_${DATASET_ID}"`,
    );
    expect(dropRowsIdx).toBeGreaterThan(-1);
    expect(dropLookupIdx).toBeGreaterThan(dropRowsIdx);
    expect(
      sqlCalls.some((sql) => {
        return (
          sql.startsWith("CREATE VIEW") && sql.includes(`ava_geo_${DATASET_ID}`)
        );
      }),
    ).toBe(false);

    sqlCalls.length = 0;
    await DuckDbClient.loadParquet({
      tableName: DATASET_ID,
      blob: PARQUET_BLOB,
    });
    expect(sqlCalls.join("\n")).not.toContain("ava_geo_");
  });

  it("drops the numbered view before the lookup table on explicit removal and retries after partial failure", async () => {
    vi.resetModules();
    stubWorker();
    const sqlCalls: string[] = [];
    const existingViews = new Set<string>();
    let failDropLookup = false;
    _installQueryResponder({
      existingViews,
      onSql: (sql) => {
        sqlCalls.push(sql);
      },
      failOnSql: (sql) => {
        if (
          failDropLookup &&
          sql === `DROP TABLE IF EXISTS "ava_geo_${DATASET_ID}"`
        ) {
          return new Error("lookup table drop failed");
        }
        return undefined;
      },
    });
    const { DuckDbClient, DatasetDuckDbCoordinator } =
      await importDuckDbModules();

    await DuckDbClient.loadParquet({
      tableName: DATASET_ID,
      blob: PARQUET_BLOB,
      locationJoin: _makeLocationJoin(),
    });
    failDropLookup = true;
    sqlCalls.length = 0;

    await expect(
      DuckDbClient.dropTableViewAndFile({ tableOrViewName: DATASET_ID }),
    ).rejects.toThrow("lookup table drop failed");
    expect(() => {
      DatasetDuckDbCoordinator.assertWorkspaceDatasetTables([DATASET_ID]);
    }).toThrow(/invalid/i);

    failDropLookup = false;
    sqlCalls.length = 0;
    await DuckDbClient.dropTableViewAndFile({ tableOrViewName: DATASET_ID });
    const dropRowsIdx = sqlCalls.indexOf(
      `DROP VIEW IF EXISTS "ava_rows_${DATASET_ID}"`,
    );
    const dropLookupIdx = sqlCalls.indexOf(
      `DROP TABLE IF EXISTS "ava_geo_${DATASET_ID}"`,
    );
    expect(dropRowsIdx).toBeGreaterThan(-1);
    expect(dropLookupIdx).toBeGreaterThan(dropRowsIdx);

    sqlCalls.length = 0;
    await DuckDbClient.dropTableViewAndFile({ tableOrViewName: DATASET_ID });
    expect(sqlCalls.join("\n")).not.toContain("ava_geo_");
  });

  it("drops partial views on failed view build, leaves the file cache on, and recovers on the next reload", async () => {
    vi.resetModules();
    stubWorker();
    const existingViews = new Set<string>();
    const sqlCalls: string[] = [];
    let shouldFailNumberedView = true;
    _installQueryResponder({
      existingViews,
      onSql: (sql) => {
        sqlCalls.push(sql);
      },
      failOnSql: (sql) => {
        if (
          shouldFailNumberedView &&
          sql.startsWith(`CREATE VIEW IF NOT EXISTS "ava_rows_${DATASET_ID}"`)
        ) {
          return new Error("numbered view failed");
        }
        return undefined;
      },
    });
    const { DuckDbClient, DatasetDuckDbCoordinator } =
      await importDuckDbModules();

    await expect(
      DuckDbClient.loadParquet({
        tableName: DATASET_ID,
        blob: PARQUET_BLOB,
        locationJoin: _makeLocationJoin(),
      }),
    ).rejects.toThrow("numbered view failed");

    expect(existingViews.has(DATASET_ID)).toBe(false);
    // What the failed load left the setting at, not what it was set to on the
    // way: every load turns it off and on again.
    expect(
      sqlCalls.findLast((sql) => {
        return sql.startsWith("SET enable_external_file_cache");
      }),
    ).toBe("SET enable_external_file_cache = true");
    expect(() => {
      DatasetDuckDbCoordinator.assertWorkspaceDatasetTables([DATASET_ID]);
    }).toThrow(/invalid/i);

    shouldFailNumberedView = false;
    sqlCalls.length = 0;
    const recovered = await DuckDbClient.loadParquet({
      tableName: DATASET_ID,
      blob: PARQUET_BLOB,
      locationJoin: _makeLocationJoin(),
    });
    expect(recovered.numRows).toBe(3);
    expect(existingViews.has(DATASET_ID)).toBe(true);
    expect(() => {
      DatasetDuckDbCoordinator.assertWorkspaceDatasetTables([DATASET_ID]);
    }).not.toThrow();
  });
});
