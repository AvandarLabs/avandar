/**
 * Exercises joined Parquet loading, private lookup replacement, empty lookup
 * tables, and helper-column collision avoidance through `DuckDbClient`.
 */

import { MIMEType } from "@avandar/utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  closeConnectionMock,
  connectMock,
  DATASET_ID,
  dropFileMock,
  importDuckDbModules,
  queryMock,
  registerFileHandleMock,
  registerFileTextMock,
  resetDuckDbOwnershipMocks,
  stubWorker,
} from "@/clients/DuckDbClient/__tests__/DuckDbClient.ownership.fixtures";
import { LocationJoinSql } from "@/clients/DuckDbClient/LocationJoinSql/LocationJoinSql";
import type { ColumnConversion } from "$/models/dataDictionaries/ColumnConversion/ColumnConversion";
import type { DuckDbLocationJoin } from "@/clients/DuckDbClient/duckDbClientOperations";

const PARQUET_BLOB = new Blob(["parquet-bytes"], {
  type: MIMEType.APPLICATION_PARQUET,
});

const SAMPLE_CSV = [
  "address_key,latitude,longitude,location_match",
  '"123 main st, bogota",4.6097,-74.0817,address',
  "",
].join("\n");

function _makeLocationJoin(
  overrides: Partial<DuckDbLocationJoin> = {},
): DuckDbLocationJoin {
  return {
    addressKeySql: LocationJoinSql.buildRowAddressKeySql(["street", "city"]),
    lookupCsvText: SAMPLE_CSV,
    lookupRowCount: 1,
    outputColumnNames: {
      latitude: "latitude",
      longitude: "longitude",
      locationMatch: "location_match",
    },
    ...overrides,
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

function _getDefaultQueryRows(
  options: Readonly<{
    sql: string;
    existingViews: Set<string>;
    storedHeaders: readonly string[];
  }>,
): Array<Record<string, unknown>> {
  const { existingViews, sql, storedHeaders } = options;
  if (sql.includes("information_schema.tables")) {
    const names = sql.includes("table_type = 'VIEW'")
      ? Array.from(existingViews)
      : [];
    return names.map((name) => {
      return { table_name: name };
    });
  }
  if (sql.startsWith("DESCRIBE SELECT * FROM read_parquet")) {
    return storedHeaders.map((columnName) => {
      return { column_name: columnName, column_type: "VARCHAR" };
    });
  }
  if (sql.startsWith("SELECT DISTINCT kept_value")) {
    return [{ kept_value: "7" }];
  }
  if (sql.startsWith("DESCRIBE")) {
    return [
      { column_name: "street_name", column_type: "VARCHAR" },
      { column_name: "latitude", column_type: "DOUBLE" },
      { column_name: "longitude", column_type: "DOUBLE" },
      { column_name: "location_match", column_type: "VARCHAR" },
    ];
  }
  return sql.includes("count(*)") ? [{ count: 3n }] : [];
}

function _installQueryResponder(
  options: Readonly<{
    existingViews?: Set<string>;
    onSql?: (sql: string) => void;
    storedHeaders?: readonly string[];
  }> = {},
): void {
  const existingViews = options.existingViews ?? new Set<string>();
  const storedHeaders = options.storedHeaders ?? ["street", "city", "ses"];
  queryMock.mockImplementation(async (sql: string) => {
    options.onSql?.(sql);
    const created = /^CREATE VIEW IF NOT EXISTS "([^"]+)"/.exec(sql)?.[1];
    if (created !== undefined) {
      existingViews.add(created);
    }
    const dropped = /^DROP VIEW (?:IF EXISTS )?"([^"]+)"/.exec(sql)?.[1];
    if (dropped !== undefined) {
      existingViews.delete(dropped);
    }
    return _makeArrowTable(
      _getDefaultQueryRows({ sql, existingViews, storedHeaders }),
    );
  });
}

function _extractJoinedViewNames(sqlCalls: readonly string[]): string[] {
  return sqlCalls.flatMap((sql) => {
    const match = /^CREATE VIEW IF NOT EXISTS "([^"]+)"/.exec(sql);
    return match?.[1] !== undefined && sql.includes(`"ava_geo_${DATASET_ID}"`)
      ? [match[1]]
      : [];
  });
}

afterEach(() => {
  resetDuckDbOwnershipMocks();
});

describe("DuckDbClient location lookup parquet loads", () => {
  it("replaces the lookup and builds joined views in order under one lease and connection", async () => {
    vi.resetModules();
    stubWorker();
    const events: string[] = [];
    const sqlCalls: string[] = [];
    _installQueryResponder({
      existingViews: new Set([DATASET_ID]),
      onSql: (sql) => {
        sqlCalls.push(sql);
        events.push(`sql:${sql.split("\n")[0]}`);
      },
    });
    registerFileHandleMock.mockImplementation(async (name: string) => {
      events.push(`registerParquet:${name}`);
    });
    registerFileTextMock.mockImplementation(async (name: string) => {
      events.push(`registerCsv:${name}`);
    });
    dropFileMock.mockImplementation(async (name: string) => {
      events.push(`dropFile:${name}`);
    });
    const { DuckDbClient, DatasetDuckDbCoordinator } =
      await importDuckDbModules();
    const leaseSpy = vi.spyOn(
      DatasetDuckDbCoordinator,
      "runCoordinatedDatasetDuckDbOperation",
    );
    const runRawSpy = vi.spyOn(DuckDbClient, "runRawQuery");
    const sesConversion: ColumnConversion.T = {
      datasetColumnId: "col-ses",
      direction: "decode",
      pairs: [
        { code: "1", label: "Low", acceptedSpellings: [], isMissing: false },
      ],
      isOrdered: true,
      overrides: [],
      keepsOriginalAs: undefined,
      outputDataType: "varchar",
      inputDataType: undefined,
    };

    const result = await DuckDbClient.loadParquet({
      tableName: DATASET_ID,
      blob: PARQUET_BLOB,
      columnReplacements: {
        street: { alias: "street_name" },
        ses: { alias: "ses_level", valueMapping: sesConversion },
      },
      locationJoin: _makeLocationJoin(),
    });

    expect(result.numRows).toBe(3);
    expect(_extractJoinedViewNames(sqlCalls)).toEqual([
      DATASET_ID,
      `ava_rows_${DATASET_ID}`,
    ]);

    const rootLeases = leaseSpy.mock.calls.filter((call) => {
      return call[0].lease === undefined;
    });
    expect(rootLeases).toHaveLength(1);
    expect(rootLeases[0]?.[0].datasetIds).toEqual([DATASET_ID]);
    leaseSpy.mock.calls.forEach((call) => {
      call[0].datasetIds.forEach((id) => {
        expect(id).not.toContain("ava_geo_");
      });
    });

    const lookupAndJoinCalls = runRawSpy.mock.calls.filter((call) => {
      const sql = call[0];
      return (
        sql.includes(`"ava_geo_${DATASET_ID}"`) ||
        sql.startsWith(`CREATE VIEW IF NOT EXISTS "${DATASET_ID}"`) ||
        sql.startsWith(`CREATE VIEW IF NOT EXISTS "ava_rows_${DATASET_ID}"`)
      );
    });
    const usedConns = new Set(
      lookupAndJoinCalls.map((call) => {
        return call[1]?.conn;
      }),
    );
    const usedLeases = new Set(
      lookupAndJoinCalls.map((call) => {
        return call[1]?.datasetDuckDbLease;
      }),
    );
    expect(lookupAndJoinCalls.length).toBeGreaterThanOrEqual(5);
    expect(usedConns.size).toBe(1);
    expect(usedConns.has(undefined)).toBe(false);
    expect(usedLeases.size).toBe(1);

    const stagingName = registerFileTextMock.mock.calls[0]?.[0] as string;
    const orderedMarkers = [
      "sql:SET enable_external_file_cache = false",
      "sql:SET enable_external_file_cache = true",
      "sql:DESCRIBE SELECT * FROM read_parquet(",
      `sql:DROP VIEW IF EXISTS "ava_rows_${DATASET_ID}"`,
      `sql:DROP TABLE IF EXISTS "ava_geo_${DATASET_ID}"`,
      `sql:CREATE TABLE "ava_geo_${DATASET_ID}"`,
      `registerCsv:${stagingName}`,
      `sql:INSERT INTO "ava_geo_${DATASET_ID}"`,
      `dropFile:${stagingName}`,
      `sql:CREATE VIEW IF NOT EXISTS "${DATASET_ID}"`,
      `sql:CREATE VIEW IF NOT EXISTS "ava_rows_${DATASET_ID}"`,
      `sql:CREATE VIEW IF NOT EXISTS "ava_raw_${DATASET_ID}"`,
    ];
    const indices = orderedMarkers.map((prefix) => {
      return events.findIndex((event) => {
        return event.startsWith(prefix);
      });
    });
    indices.forEach((index, position) => {
      expect(index).toBeGreaterThan(
        position === 0 ? -1 : indices[position - 1]!,
      );
    });

    const publicSql = sqlCalls.find((sql) => {
      return sql.startsWith(`CREATE VIEW IF NOT EXISTS "${DATASET_ID}"`);
    });
    const rowsSql = sqlCalls.find((sql) => {
      return sql.startsWith(
        `CREATE VIEW IF NOT EXISTS "ava_rows_${DATASET_ID}"`,
      );
    });
    const rawSql = sqlCalls.find((sql) => {
      return sql.startsWith(
        `CREATE VIEW IF NOT EXISTS "ava_raw_${DATASET_ID}"`,
      );
    });
    expect(publicSql).not.toContain("file_row_number = true");
    expect(publicSql).toContain(`AS ENUM('Low', '7')) AS "ses_level"`);
    expect(rowsSql).toContain("file_row_number = true");
    expect(rawSql).not.toContain(`ava_geo_${DATASET_ID}`);
    expect(rawSql).not.toContain("file_row_number = true");
    expect(rawSql).not.toContain("ENUM(");
    expect(rawSql).toContain('"street" AS "street_name"');
    expect(rawSql).toContain('"ses" AS "ses_level"');
    expect(closeConnectionMock).toHaveBeenCalledTimes(
      connectMock.mock.calls.length,
    );
  });

  it("creates an empty lookup table without CSV staging when lookupRowCount is zero", async () => {
    vi.resetModules();
    stubWorker();
    const sqlCalls: string[] = [];
    _installQueryResponder({
      onSql: (sql) => {
        sqlCalls.push(sql);
      },
    });
    const { DuckDbClient } = await importDuckDbModules();

    const result = await DuckDbClient.loadParquet({
      tableName: DATASET_ID,
      blob: PARQUET_BLOB,
      locationJoin: _makeLocationJoin({
        lookupCsvText: "address_key,latitude,longitude,location_match",
        lookupRowCount: 0,
      }),
    });

    expect(result.numRows).toBe(3);
    expect(registerFileTextMock).not.toHaveBeenCalled();
    expect(
      sqlCalls.some((sql) => {
        return sql.startsWith(`CREATE TABLE "ava_geo_${DATASET_ID}"`);
      }),
    ).toBe(true);
    expect(
      sqlCalls.some((sql) => {
        return sql.startsWith(`INSERT INTO "ava_geo_${DATASET_ID}"`);
      }),
    ).toBe(false);
    expect(
      dropFileMock.mock.calls.filter((call) => {
        return String(call[0]).includes("ava_geo_");
      }),
    ).toHaveLength(0);
  });

  it("reserves stored headers, aliases, and kept-original names without params substitution", async () => {
    vi.resetModules();
    stubWorker();
    const sqlCalls: string[] = [];
    _installQueryResponder({
      storedHeaders: ["__ava_address_key", "street", "code", "$tableName$"],
      onSql: (sql) => {
        sqlCalls.push(sql);
      },
    });
    const { DuckDbClient } = await importDuckDbModules();
    const runRawSpy = vi.spyOn(DuckDbClient, "runRawQuery");
    const conversion: ColumnConversion.T = {
      datasetColumnId: "col-code",
      direction: "decode",
      pairs: [
        { code: "1", label: "One", acceptedSpellings: [], isMissing: false },
      ],
      isOrdered: false,
      overrides: [],
      keepsOriginalAs: "__ava_address_key_2",
      outputDataType: "varchar",
      inputDataType: undefined,
    };

    await DuckDbClient.loadParquet({
      tableName: DATASET_ID,
      blob: PARQUET_BLOB,
      columnReplacements: {
        street: { alias: "__ava_address_key_3" },
        code: { alias: "$tableName$_label", valueMapping: conversion },
      },
      locationJoin: _makeLocationJoin({
        addressKeySql: LocationJoinSql.buildRowAddressKeySql(["street"]),
        lookupRowCount: 0,
      }),
    });

    const publicJoinCall = runRawSpy.mock.calls.find((call) => {
      return call[0].startsWith(`CREATE VIEW IF NOT EXISTS "${DATASET_ID}"`);
    });
    const executedPublicSql = sqlCalls.find((sql) => {
      return sql.startsWith(`CREATE VIEW IF NOT EXISTS "${DATASET_ID}"`);
    });
    expect(publicJoinCall).toBeDefined();
    expect(publicJoinCall?.[1]?.params).toBeUndefined();
    expect(executedPublicSql).toContain('EXCLUDE ("__ava_address_key_4")');
    expect(executedPublicSql).toContain('"$tableName$_label"');
  });
});
