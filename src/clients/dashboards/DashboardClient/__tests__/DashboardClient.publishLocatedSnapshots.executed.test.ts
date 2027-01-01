/**
 * Executed DuckDB proof that dashboard snapshot publication rejects degraded
 * unjoined stored columns at bind time while exporting typed `DOUBLE` and
 * `VARCHAR` `NULL` location columns for verified empty found-location lookups.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { quoteSqlIdentifier, quoteSqlLiteral } from "@avandar/utils/sql";
import { i18n } from "@lingui/core";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getLocationLookupTableName } from "@/clients/DuckDbClient/duckDbSqlText";
import { LocationJoinSql } from "@/clients/DuckDbClient/LocationJoinSql/LocationJoinSql";
import { withDuckDb } from "../../../../../tests/integration/queries/executedDuckDb";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DuckDbLocationJoin } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { DuckDBConnection } from "@duckdb/node-api";

vi.mock("@lingui/core/macro", () => {
  return {
    msg: (strings: TemplateStringsArray, ...values: readonly unknown[]) => {
      return { id: String.raw({ raw: strings }, ...values) };
    },
  };
});

const {
  datasetColumnGetAllMock,
  datasetGetAllMock,
  geocodingBindingGetAllMock,
  makeDashboardForQueries,
  makeLocatedDatasetColumns,
  makeSnapshotDataset,
  makeSnapshotLocationBinding,
  prepareAndUploadSnapshots,
  resetLocatedSnapshotMocks,
  runQueryMock,
  uploadDatasetMock,
} =
  await import("@/clients/dashboards/DashboardClient/__tests__/DashboardClient.locatedSnapshots.fixtures");
const { DATASET_IDS } =
  await import("@/clients/dashboards/DashboardClient/__tests__/dashboardTransitionConstants");

const DATASET_ID = DATASET_IDS[0];
const STORED_ROWS_SQL = `SELECT * FROM (VALUES
  (1, '123 Main St', 'Bogota'),
  (2, '456 Oak Ave', 'Lima')
) AS t(row_id, street, city)`;
const EMPTY_LOOKUP_CSV = "address_key,latitude,longitude,location_match";
const EXPECTED_EMPTY_SCHEMA = [
  { name: "row_id", type: "INTEGER" },
  { name: "street", type: "VARCHAR" },
  { name: "city", type: "VARCHAR" },
  { name: "latitude", type: "DOUBLE" },
  { name: "longitude", type: "DOUBLE" },
  { name: "location_match", type: "VARCHAR" },
];
const EXPECTED_EMPTY_ROWS = [
  {
    row_id: 1,
    street: "123 Main St",
    city: "Bogota",
    latitude: null,
    longitude: null,
    location_match: null,
  },
  {
    row_id: 2,
    street: "456 Oak Ave",
    city: "Lima",
    latitude: null,
    longitude: null,
    location_match: null,
  },
];

async function _runDuckDbExportToBlob(
  options: Readonly<{
    connection: DuckDBConnection;
    dir: string;
    rawSql: string;
  }>,
): Promise<Blob> {
  const outPath = path.join(options.dir, "exported-snapshot.parquet");
  await options.connection.run(
    `COPY (${options.rawSql}) TO ${quoteSqlLiteral(outPath)} (FORMAT PARQUET)`,
  );
  return new Blob([readFileSync(outPath)]);
}

function _seedLocatedPublishCatalog(datasetId: Dataset.Id): void {
  datasetGetAllMock.mockResolvedValue([
    makeSnapshotDataset({ datasetId, sourceType: "csv_file" }),
  ]);
  datasetColumnGetAllMock.mockResolvedValue(
    makeLocatedDatasetColumns({ datasetId }),
  );
  geocodingBindingGetAllMock.mockResolvedValue([
    makeSnapshotLocationBinding({ datasetId }),
  ]);
}

async function _createEmptyLookupJoinedView(
  options: Readonly<{
    connection: DuckDBConnection;
    datasetId: Dataset.Id;
    dir: string;
  }>,
): Promise<void> {
  const { connection, datasetId, dir } = options;
  const parquetPath = path.join(dir, "stored.parquet");
  const csvPath = path.join(dir, "empty-lookup.csv");
  const lookupTableName = getLocationLookupTableName(datasetId);
  writeFileSync(csvPath, EMPTY_LOOKUP_CSV, "utf8");
  await connection.run(
    `COPY (${STORED_ROWS_SQL}) TO ${quoteSqlLiteral(parquetPath)} (FORMAT PARQUET)`,
  );
  await connection.run(LocationJoinSql.buildDropLookupTable(lookupTableName));
  await connection.run(LocationJoinSql.buildCreateLookupTable(lookupTableName));
  await connection.run(
    LocationJoinSql.buildInsertLookupRows({
      lookupTableName,
      csvFileName: csvPath,
    }),
  );
  const locationJoin: DuckDbLocationJoin = {
    addressKeySql: LocationJoinSql.buildRowAddressKeySql(["street", "city"]),
    lookupCsvText: EMPTY_LOOKUP_CSV,
    lookupRowCount: 0,
    outputColumnNames: {
      latitude: "latitude",
      longitude: "longitude",
      locationMatch: "location_match",
    },
  };
  const joinedSql = LocationJoinSql.buildJoinedSelect({
    sourceSql: `read_parquet(${quoteSqlLiteral(parquetPath)})`,
    projectionClauses: { excludeClause: "", replaceClause: "" },
    lookupTableName,
    locationJoin,
    reservedNames: ["row_id", "street", "city"],
  });
  await connection.run(
    `CREATE OR REPLACE VIEW ${quoteSqlIdentifier(datasetId)} AS ${joinedSql}`,
  );
}

async function _readUploadedParquet(
  options: Readonly<{
    blob: Blob;
    connection: DuckDBConnection;
    dir: string;
  }>,
): Promise<
  Readonly<{
    schema: ReadonlyArray<Readonly<{ name: string; type: string }>>;
    rows: ReadonlyArray<Record<string, unknown>>;
  }>
> {
  const inspectPath = path.join(options.dir, "uploaded-inspect.parquet");
  writeFileSync(inspectPath, Buffer.from(await options.blob.arrayBuffer()));
  const readExpr = `read_parquet(${quoteSqlLiteral(inspectPath)})`;
  const schemaRows = (
    await options.connection.runAndReadAll(`DESCRIBE SELECT * FROM ${readExpr}`)
  ).getRowObjects();
  const rows = (
    await options.connection.runAndReadAll(
      `SELECT * FROM ${readExpr} ORDER BY row_id`,
    )
  ).getRowObjects();
  return {
    schema: schemaRows.map((entry) => {
      return {
        name: String(entry.column_name),
        type: String(entry.column_type),
      };
    }),
    rows,
  };
}

function _installDuckDbQueryRunner(
  options: Readonly<{ connection: DuckDBConnection; dir: string }>,
): void {
  runQueryMock.mockImplementation(async ({ rawSql }: { rawSql: string }) => {
    return await _runDuckDbExportToBlob({
      connection: options.connection,
      dir: options.dir,
      rawSql,
    });
  });
}

async function _assertEmptyLookupExport(
  options: Readonly<{ connection: DuckDBConnection; dir: string }>,
): Promise<void> {
  const requiredCols = '"latitude", "longitude", "location_match"';
  const expectedSql =
    `SELECT * EXCLUDE (${requiredCols}), ${requiredCols}` +
    ` FROM (SELECT * FROM "${DATASET_ID}") AS _ava_slice`;
  expect(runQueryMock).toHaveBeenCalledWith(
    expect.objectContaining({ rawSql: expectedSql }),
  );
  expect(uploadDatasetMock).toHaveBeenCalledTimes(1);
  const uploadedBlob: unknown =
    uploadDatasetMock.mock.calls[0]?.[0]?.parquetBlob;
  if (!(uploadedBlob instanceof Blob)) {
    throw new Error("Expected uploaded Parquet blob");
  }
  const inspected = await _readUploadedParquet({
    blob: uploadedBlob,
    connection: options.connection,
    dir: options.dir,
  });
  expect(inspected.schema).toEqual(EXPECTED_EMPTY_SCHEMA);
  expect(inspected.rows).toEqual(EXPECTED_EMPTY_ROWS);
}

beforeAll(() => {
  i18n.load("en", {});
  i18n.activate("en");
});

beforeEach(() => {
  resetLocatedSnapshotMocks();
});

describe("publishing located dashboard snapshots, executed", () => {
  it("rejects slice SQL at bind time when a located dataset degrades to unjoined stored columns", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "ava-dash-publish-degraded-"));
    try {
      await withDuckDb(async (connection) => {
        await connection.run(
          `CREATE OR REPLACE VIEW ${quoteSqlIdentifier(DATASET_ID)} AS ${STORED_ROWS_SQL}`,
        );
        _seedLocatedPublishCatalog(DATASET_ID);
        _installDuckDbQueryRunner({ connection, dir });

        await expect(
          prepareAndUploadSnapshots({
            dashboard: makeDashboardForQueries({
              queries: [`SELECT * FROM "${DATASET_ID}"`],
            }),
            incomingPublishConfig: {
              slices: { [DATASET_ID]: { mode: "all_columns" } },
            },
          }),
        ).rejects.toThrow(/latitude|not found|Binder Error/i);
        expect(uploadDatasetMock).not.toHaveBeenCalled();
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("exports typed DOUBLE and VARCHAR NULL location columns when a located dataset has a verified empty found-location lookup", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "ava-dash-publish-empty-"));
    try {
      await withDuckDb(async (connection) => {
        await _createEmptyLookupJoinedView({
          connection,
          datasetId: DATASET_ID,
          dir,
        });
        _seedLocatedPublishCatalog(DATASET_ID);
        _installDuckDbQueryRunner({ connection, dir });

        await prepareAndUploadSnapshots({
          dashboard: makeDashboardForQueries({
            queries: [`SELECT * FROM "${DATASET_ID}"`],
          }),
          incomingPublishConfig: {
            slices: { [DATASET_ID]: { mode: "all_columns" } },
          },
        });

        await _assertEmptyLookupExport({ connection, dir });
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
