/**
 * Tests physical header verification inside `loadParquetIntoDuckDb`: narrowing
 * replacements before ENUM reads and view SQL, skipping joins safely on
 * physical drift, and leaving confirmed-unbound loads untouched.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { loadParquetIntoDuckDb } from "@/clients/DuckDbClient/duckDbParquetLoad";
import { LocationJoinSql } from "@/clients/DuckDbClient/LocationJoinSql/LocationJoinSql";
import {
  hasTrackedLocationLookup,
  markLocationLookupTracked,
  resetTrackedLocationLookupsForTest,
} from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import { ParquetLoadContext } from "@/clients/DuckDbClient/ParquetLoadContext/ParquetLoadContext";
import type { ColumnConversion } from "$/models/dataDictionaries/ColumnConversion/ColumnConversion";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbClientOperations,
  DuckDbLocationJoin,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { ILogger } from "@avandar/logger";

const DATASET_ID = "22222222-2222-4222-8222-222222222222";

const { registerCsvFileMock, registerParquetFileMock } = vi.hoisted(() => {
  return {
    registerCsvFileMock: vi.fn(async () => {}),
    registerParquetFileMock: vi.fn(async () => {}),
  };
});

vi.mock("@/clients/DuckDbClient/duckDbFileRegistry", () => {
  return {
    registerCsvFile: registerCsvFileMock,
    registerParquetFile: registerParquetFileMock,
  };
});

const ORDERED_CONVERSION: ColumnConversion.T = {
  datasetColumnId: "col-enum",
  direction: "decode",
  pairs: [
    { code: "1", label: "Low", acceptedSpellings: [], isMissing: false },
    { code: "2", label: "High", acceptedSpellings: [], isMissing: false },
  ],
  isOrdered: true,
  overrides: [],
  keepsOriginalAs: undefined,
  outputDataType: "varchar",
  inputDataType: undefined,
};

function _makeLocationJoin(): DuckDbLocationJoin {
  return {
    addressKeySql: LocationJoinSql.buildRowAddressKeySql(["street", "city"]),
    lookupCsvText: [
      "address_key,latitude,longitude,location_match",
      '"221b baker st, london",51.5237,-0.1585,address',
      "",
    ].join("\n"),
    lookupRowCount: 1,
    outputColumnNames: {
      latitude: "latitude",
      longitude: "longitude",
      locationMatch: "location_match",
    },
  };
}

function _makeDescribeRows(
  storedHeaders: readonly string[],
): Array<{ column_name: string; column_type: string }> {
  return storedHeaders.map((columnName) => {
    return { column_name: columnName, column_type: "VARCHAR" };
  });
}

function _createFakeClient(storedHeaders: readonly string[]): {
  client: DuckDbClientOperations;
  loggerWarn: ReturnType<typeof vi.fn>;
  runRawQuery: ReturnType<typeof vi.fn>;
} {
  const conn = { query: vi.fn(async () => {}) };
  const db = {
    dropFile: vi.fn(async () => {}),
    registerFileBuffer: vi.fn(async () => {}),
    registerFileHandle: vi.fn(async () => {}),
    registerFileText: vi.fn(async () => {}),
  };
  const loggerWarn = vi.fn();
  const runRawQuery = vi.fn(async (queryString: string) => {
    if (queryString.startsWith("SELECT DISTINCT kept_value")) {
      return { data: [{ kept_value: "7" }] };
    }
    return queryString.startsWith("DESCRIBE")
      ? { data: _makeDescribeRows(storedHeaders) }
      : { data: [{ count: 2n }] };
  });
  const client = createPartialDoubleForTest<DuckDbClientOperations>({
    connect: vi.fn(async () => {
      return conn;
    }),
    closeConnection: vi.fn(async () => {}),
    dropTableViewAndFile: vi.fn(async () => {}),
    getDb: vi.fn(async () => {
      return db;
    }),
    logger: createPartialDoubleForTest<ILogger>({
      warn: loggerWarn,
      error: vi.fn(),
      log: vi.fn(),
    }),
    runRawQuery,
  });
  return { client, loggerWarn, runRawQuery };
}

beforeEach(() => {
  vi.clearAllMocks();
  resetTrackedLocationLookupsForTest();
});

describe("loadParquetIntoDuckDb physical header coverage", () => {
  it("narrows replacements before ENUM reads and view SQL on cold unknown settings", async () => {
    const lease = {} as DatasetDuckDbLease;
    const { client, runRawQuery } = _createFakeClient(["street", "ses"]);

    const result = await ParquetLoadContext.runWithContext(
      {
        datasetDuckDbLease: lease,
        tableName: DATASET_ID,
        context: { checkStoredHeaders: true },
      },
      () => {
        return loadParquetIntoDuckDb({
          client,
          datasetDuckDbLease: lease,
          tableName: DATASET_ID,
          blob: new Blob(["parquet"]),
          columnReplacements: {
            street: { alias: "street_name" },
            ses: { alias: "ses_level", valueMapping: ORDERED_CONVERSION },
            // Virtual output leaked into replacements when settings were unread
            latitude: {
              alias: "lat_renamed",
              valueMapping: ORDERED_CONVERSION,
            },
          },
        });
      },
    );

    const executedSql = runRawQuery.mock.calls.map((call) => {
      const params =
        (call[1] as { params?: Record<string, unknown> } | undefined)?.params ??
        {};
      return `${String(call[0])} ${JSON.stringify(params)}`;
    });
    expect(
      executedSql.some((sql) => {
        return sql.startsWith(
          `DESCRIBE SELECT * FROM read_parquet('${DATASET_ID}')`,
        );
      }),
    ).toBe(true);
    const enumQueries = runRawQuery.mock.calls.filter((call) => {
      return String(call[0]).startsWith("SELECT DISTINCT kept_value");
    });
    expect(enumQueries).toHaveLength(1);
    expect(String(enumQueries[0]?.[0])).toContain('"ses"');
    expect(String(enumQueries[0]?.[0])).not.toContain('"latitude"');
    expect(executedSql.join("\n")).not.toContain("latitude");
    expect(executedSql.join("\n")).not.toContain("lat_renamed");
    expect(result.locationLoadStatus).toBeUndefined();
  });

  it("narrows drifted replacements before ENUM reads and SQL on a valid joined load", async () => {
    const lease = {} as DatasetDuckDbLease;
    const { client, runRawQuery } = _createFakeClient(["street", "city"]);

    const result = await ParquetLoadContext.runWithContext(
      {
        datasetDuckDbLease: lease,
        tableName: DATASET_ID,
        context: {
          checkStoredHeaders: true,
          requiredLocationInputColumns: ["street", "city"],
        },
      },
      () => {
        return loadParquetIntoDuckDb({
          client,
          datasetDuckDbLease: lease,
          tableName: DATASET_ID,
          blob: new Blob(["parquet"]),
          columnReplacements: {
            street: { alias: "street_name" },
            removed_col: {
              alias: "removed_enum",
              valueMapping: ORDERED_CONVERSION,
            },
          },
          locationJoin: _makeLocationJoin(),
        });
      },
    );

    expect(result.locationLoadStatus).toBe("joined");
    const describeIdx = runRawQuery.mock.calls.findIndex((call) => {
      return String(call[0]).startsWith("DESCRIBE SELECT * FROM read_parquet");
    });
    const joinViewIdx = runRawQuery.mock.calls.findIndex((call) => {
      return String(call[0]).startsWith(
        `CREATE VIEW IF NOT EXISTS "${DATASET_ID}"`,
      );
    });
    expect(describeIdx).toBeGreaterThan(-1);
    expect(joinViewIdx).toBeGreaterThan(describeIdx);
    expect(
      runRawQuery.mock.calls.filter((call) => {
        return String(call[0]).startsWith(
          "DESCRIBE SELECT * FROM read_parquet",
        );
      }),
    ).toHaveLength(1);
    expect(
      runRawQuery.mock.calls.some((call) => {
        return String(call[0]).startsWith("SELECT DISTINCT kept_value");
      }),
    ).toBe(false);
    expect(
      runRawQuery.mock.calls
        .map((call) => {
          return String(call[0]);
        })
        .join("\n"),
    ).not.toContain("removed_col");
  });

  it("skips the whole join on physical drift, drops stale lookups, and returns missing-inputs", async () => {
    const lease = {} as DatasetDuckDbLease;
    markLocationLookupTracked(DATASET_ID);
    const { client, loggerWarn, runRawQuery } = _createFakeClient([
      "street",
      "notes",
    ]);

    const result = await ParquetLoadContext.runWithContext(
      {
        datasetDuckDbLease: lease,
        tableName: DATASET_ID,
        context: {
          checkStoredHeaders: true,
          requiredLocationInputColumns: ["street", "city"],
        },
      },
      () => {
        return loadParquetIntoDuckDb({
          client,
          datasetDuckDbLease: lease,
          tableName: DATASET_ID,
          blob: new Blob(["parquet"]),
          columnReplacements: {
            street: { alias: "street_name" },
            city: { alias: "city_enum", valueMapping: ORDERED_CONVERSION },
          },
          locationJoin: _makeLocationJoin(),
        });
      },
    );

    expect(result.locationLoadStatus).toBe("missing-inputs");
    expect(hasTrackedLocationLookup(DATASET_ID)).toBe(false);
    expect(registerCsvFileMock).not.toHaveBeenCalled();
    const sqlStrings = runRawQuery.mock.calls.map((call) => {
      return String(call[0]);
    });
    expect(
      sqlStrings.some((sql) => {
        return sql.includes(`CREATE TABLE "ava_geo_${DATASET_ID}"`);
      }),
    ).toBe(false);
    expect(
      sqlStrings.some((sql) => {
        return sql === `DROP TABLE IF EXISTS "ava_geo_${DATASET_ID}"`;
      }),
    ).toBe(true);
    expect(
      sqlStrings.some((sql) => {
        return sql.startsWith("SELECT DISTINCT kept_value");
      }),
    ).toBe(false);
    expect(
      sqlStrings.some((sql) => {
        return sql.includes('CREATE VIEW IF NOT EXISTS "$tableName$"');
      }),
    ).toBe(true);
    expect(loggerWarn).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        tableName: DATASET_ID,
        status: "missing-inputs",
      }),
    );
    const serializedWarn = JSON.stringify(loggerWarn.mock.calls);
    expect(serializedWarn).not.toContain("street");
    expect(serializedWarn).not.toContain("city");
    expect(serializedWarn).not.toContain("221b baker st");
  });
});
