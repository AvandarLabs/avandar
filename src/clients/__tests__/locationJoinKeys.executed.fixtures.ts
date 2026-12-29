/**
 * Shared DuckDB execution harness and fixtures for the `locationJoinKeys`
 * collection-to-join cross-check integration suite.
 */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { quoteSqlLiteral } from "@avandar/utils/sql";
import { AddressChainSql } from "@/clients/DuckDbClient/AddressChainSql/AddressChainSql";
import {
  getLocationLookupTableName,
  getParquetProjectionClauses,
} from "@/clients/DuckDbClient/duckDbSqlText";
import { LocationJoinSql } from "@/clients/DuckDbClient/LocationJoinSql/LocationJoinSql";
import {
  LOCATION_MATCH_NOT_FOUND,
  LOCATION_MATCH_PLACED_BY_HAND,
  LocationLookup,
} from "@/clients/qetl/QueryMediator/datasetLocations/LocationLookup/LocationLookup";
import { withDuckDb } from "../../../tests/integration/queries/executedDuckDb";
import type { ColumnConversion } from "$/models/dataDictionaries/ColumnConversion/ColumnConversion";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  DuckDbLoadParquetOptions,
  DuckDbLocationJoin,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { DuckDBConnection } from "@duckdb/node-api";

/** Plain DuckDB row object returned by executed integration queries. */
export type ExecutedRowRecord = Record<string, unknown>;

type Replacements = DuckDbLoadParquetOptions["columnReplacements"];

/** Configuration for one executed collection-and-join cross-check scenario. */
export type LocationJoinKeysScenarioConfig = {
  datasetName: string;
  storedSql: string;
  addressColumns: readonly string[];
  reservedNames: readonly string[];
  columnReplacements?: Replacements;
  buildFoundRows: (
    collected: ReadonlyArray<Readonly<ExecutedRowRecord>>,
  ) => GeocodedAddress.T[];
};

/** Collected keys, physical row count, and joined/raw view outputs. */
export type LocationJoinKeysCrossCheckResult = {
  collected: ExecutedRowRecord[];
  rowCount: number;
  publicRows: ExecutedRowRecord[];
  numberedRows: ExecutedRowRecord[];
  rawSchema: ExecutedRowRecord[];
  rawRows: ExecutedRowRecord[];
};

type CreateViewsOptions = {
  connection: DuckDBConnection;
  quotedPath: string;
  lookupTableName: string;
  locationJoin: DuckDbLocationJoin;
  reservedNames: readonly string[];
  columnReplacements?: Replacements;
};

const WORKSPACE_ID = "10000000-0000-4000-8000-000000000001" as Workspace.Id;
const DATASET_ID = "20000000-0000-4000-8000-000000000001" as Dataset.Id;
const NO_PRECISION_META = {
  precision: undefined,
  matchedLevel: undefined,
  confidence: undefined,
} as const;
const DEFAULT_LOCATION_OUTPUTS = {
  latitude: "latitude",
  longitude: "longitude",
  locationMatch: "location_match",
} as const;

/** Ordered stored address column names for the core cross-check fixture. */
export const CORE_ADDRESS_COLUMNS = ["house_number", "street", "city"] as const;

/**
 * Six-row stored fixture with two matching normalized keys, one positional
 * blank key, one all-blank row, one not-found row, and one unknown row.
 */
export const CORE_STORED_SQL = `SELECT * FROM (VALUES
  (1, 12, '  MaIN' || chr(9) || ' St ', ' YORK '),
  (2, 12, 'main  st', 'york'),
  (3, NULL::INTEGER, '', 'York'),
  (4, NULL::INTEGER, NULL::VARCHAR, ' ' || chr(9) || ' '),
  (5, 789, 'Ghost Rd', 'Quito'),
  (6, 999, 'Unseen Ln', 'Cusco')
) AS t(row_id, house_number, street, city)`;

/** Expected `(row_id, latitude, longitude, location_match)` tuples for core. */
export const EXPECTED_CORE_OUTCOMES = [
  [1, 53.9591, -1.0815, "address"],
  [2, 53.9591, -1.0815, "address"],
  [3, 53.96, -1.08, LOCATION_MATCH_PLACED_BY_HAND],
  [4, null, null, null],
  [5, null, null, LOCATION_MATCH_NOT_FOUND],
  [6, null, null, null],
] as const;

const CITY_CONVERSION: ColumnConversion.T = {
  datasetColumnId: "col-city",
  direction: "decode",
  pairs: [
    {
      code: "York",
      label: "North Yorkshire",
      acceptedSpellings: ["YORK", "york", " YORK "],
      isMissing: false,
    },
    {
      code: "Quito",
      label: "Pichincha",
      acceptedSpellings: [],
      isMissing: false,
    },
  ],
  isOrdered: false,
  overrides: [],
  keepsOriginalAs: "city_original",
  outputDataType: "varchar",
  inputDataType: undefined,
};

/** Rename, retype, and dictionary replacements over the core address fields. */
export const ADDRESS_PROJECTION_REPLACEMENTS: NonNullable<Replacements> = {
  house_number: { alias: "building_code", dataType: "VARCHAR" },
  street: { alias: "street_display" },
  city: { valueMapping: CITY_CONVERSION },
};

const CORE_FOUND_OVERRIDES: Readonly<
  Record<string, Partial<GeocodedAddress.T> & { id: GeocodedAddress.Id }>
> = {
  "12, main st, york": {
    id: "60000000-0000-4000-8000-000000000001" as GeocodedAddress.Id,
    latitude: 53.9591,
    longitude: -1.0815,
  },
  york: {
    id: "60000000-0000-4000-8000-000000000002" as GeocodedAddress.Id,
    source: "manual",
    latitude: 53.96,
    longitude: -1.08,
    ...NO_PRECISION_META,
  },
  "789, ghost rd, quito": {
    id: "60000000-0000-4000-8000-000000000003" as GeocodedAddress.Id,
    status: "not_found",
    latitude: undefined,
    longitude: undefined,
    ...NO_PRECISION_META,
  },
};

async function _readRows(
  options: Readonly<{ connection: DuckDBConnection; sql: string }>,
): Promise<ExecutedRowRecord[]> {
  return (await options.connection.runAndReadAll(options.sql)).getRowObjects();
}

async function _loadLookupTable(
  options: Readonly<{
    connection: DuckDBConnection;
    dir: string;
    datasetName: string;
    csvText: string;
  }>,
): Promise<string> {
  const csvPath = path.join(options.dir, `${options.datasetName}.csv`);
  writeFileSync(csvPath, options.csvText, "utf8");
  const lookupTableName = getLocationLookupTableName(options.datasetName);
  await options.connection.run(
    LocationJoinSql.buildDropLookupTable(lookupTableName),
  );
  await options.connection.run(
    LocationJoinSql.buildCreateLookupTable(lookupTableName),
  );
  await options.connection.run(
    LocationJoinSql.buildInsertLookupRows({
      lookupTableName,
      csvFileName: csvPath,
    }),
  );
  return lookupTableName;
}

async function _createViews(
  options: Readonly<CreateViewsOptions>,
): Promise<void> {
  const { connection, locationJoin, lookupTableName, quotedPath } = options;
  const relationSql = `read_parquet(${quotedPath})`;
  const projectionClauses = getParquetProjectionClauses(
    options.columnReplacements,
  );
  const rawClauses = getParquetProjectionClauses(options.columnReplacements, {
    omitsValueMappings: true,
  });
  const shared = {
    projectionClauses,
    lookupTableName,
    locationJoin,
    reservedNames: options.reservedNames,
  };
  await connection.run(
    `CREATE OR REPLACE VIEW public_view AS ${LocationJoinSql.buildJoinedSelect({ ...shared, sourceSql: relationSql })}`,
  );
  await connection.run(
    `CREATE OR REPLACE VIEW rows_view AS ${LocationJoinSql.buildJoinedSelect({ ...shared, sourceSql: `read_parquet(${quotedPath}, file_row_number = true)` })}`,
  );
  await connection.run(
    `CREATE OR REPLACE VIEW raw_view AS SELECT * ${rawClauses.excludeClause} ${rawClauses.replaceClause} FROM ${relationSql}`,
  );
}

async function _readViewSnapshot(
  connection: DuckDBConnection,
): Promise<
  Pick<
    LocationJoinKeysCrossCheckResult,
    "publicRows" | "numberedRows" | "rawSchema" | "rawRows"
  >
> {
  return {
    publicRows: await _readRows({
      connection,
      sql: "SELECT * FROM public_view ORDER BY row_id",
    }),
    numberedRows: await _readRows({
      connection,
      sql: "SELECT * FROM rows_view ORDER BY file_row_number",
    }),
    rawSchema: await _readRows({ connection, sql: "DESCRIBE raw_view" }),
    rawRows: await _readRows({
      connection,
      sql: "SELECT * FROM raw_view ORDER BY row_id",
    }),
  };
}

type StagedLookup = {
  collected: ExecutedRowRecord[];
  rowCount: number;
  lookupTableName: string;
  locationJoin: DuckDbLocationJoin;
};

async function _collectAndStage(
  options: Readonly<{
    connection: DuckDBConnection;
    dir: string;
    config: LocationJoinKeysScenarioConfig;
    quotedPath: string;
  }>,
): Promise<StagedLookup> {
  const { config, connection, dir, quotedPath } = options;
  const relationSql = `read_parquet(${quotedPath})`;
  const collected = await _readRows({
    connection,
    sql: AddressChainSql.buildDistinctAddresses({
      relationSql,
      addressColumnOriginalNames: config.addressColumns,
    }),
  });
  const countRows = await _readRows({
    connection,
    sql: AddressChainSql.buildRowCount(relationSql),
  });
  const foundRows = config.buildFoundRows(collected);
  const csvText = LocationLookup.buildCsvText(foundRows);
  const lookupTableName = await _loadLookupTable({
    connection,
    dir,
    datasetName: config.datasetName,
    csvText,
  });
  return {
    collected,
    rowCount: Number(countRows[0]?.row_count ?? 0),
    lookupTableName,
    locationJoin: {
      addressKeySql: LocationJoinSql.buildRowAddressKeySql(
        config.addressColumns,
      ),
      lookupCsvText: csvText,
      lookupRowCount: foundRows.length,
      outputColumnNames: DEFAULT_LOCATION_OUTPUTS,
    },
  };
}

/** Builds a `GeocodedAddress.T` fixture row for cross-check tests. */
export function makeFoundLocationFixture(
  overrides: Partial<GeocodedAddress.T> &
    Readonly<{
      id: GeocodedAddress.Id;
      addressKey: string;
      addressText: string;
    }>,
): GeocodedAddress.T {
  return {
    datasetId: DATASET_ID,
    workspaceId: WORKSPACE_ID,
    status: "found",
    source: "provider",
    latitude: 0,
    longitude: 0,
    precision: "address",
    matchedLabel: undefined,
    matchedLevel: 0,
    confidence: 0.95,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

/** Maps collected core rows into provider, manual, and not-found rows. */
export function buildCoreFoundLocationRows(
  collected: ReadonlyArray<Readonly<ExecutedRowRecord>>,
): GeocodedAddress.T[] {
  return collected.flatMap((row) => {
    const addressKey = String(row.address_key);
    const override = CORE_FOUND_OVERRIDES[addressKey];
    if (override === undefined) {
      return [];
    }
    return [
      makeFoundLocationFixture({
        ...override,
        addressKey,
        addressText: String(row.address_text),
      }),
    ];
  });
}

/**
 * Writes a real Parquet file, collects distinct keys with `AddressChainSql`,
 * serializes and imports found locations, creates public/rows/raw views, and
 * returns all executed rows for assertions.
 */
export async function runLocationJoinKeysScenario(
  config: Readonly<LocationJoinKeysScenarioConfig>,
): Promise<LocationJoinKeysCrossCheckResult> {
  const dir = mkdtempSync(path.join(tmpdir(), "ava-loc-keys-int-"));
  try {
    return await withDuckDb(async (connection) => {
      const quotedPath = quoteSqlLiteral(
        path.join(dir, `${config.datasetName}.parquet`),
      );
      await connection.run(
        `COPY (${config.storedSql}) TO ${quotedPath} (FORMAT PARQUET)`,
      );
      const staged = await _collectAndStage({
        connection,
        dir,
        config,
        quotedPath,
      });
      await _createViews({
        connection,
        quotedPath,
        lookupTableName: staged.lookupTableName,
        locationJoin: staged.locationJoin,
        reservedNames: config.reservedNames,
        columnReplacements: config.columnReplacements,
      });
      return {
        collected: staged.collected,
        rowCount: staged.rowCount,
        ...(await _readViewSnapshot(connection)),
      };
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
