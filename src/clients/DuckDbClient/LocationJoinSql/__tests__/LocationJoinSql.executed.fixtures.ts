/**
 * Shared DuckDB execution harness and fixture data for the `LocationJoinSql`
 * executed test suites.
 */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { quoteSqlLiteral } from "@avandar/utils/sql";
import { getLocationLookupTableName } from "@/clients/DuckDbClient/duckDbSqlText";
import { LocationJoinSql } from "@/clients/DuckDbClient/LocationJoinSql/LocationJoinSql";
import { withDuckDb } from "../../../../../tests/integration/queries/executedDuckDb";
import type {
  DuckDbLocationColumnNames,
  DuckDbLocationJoin,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { DuckDBConnection } from "@duckdb/node-api";

/** Input configuration for one executed `LocationJoinSql` scenario. */
export type LocationJoinScenarioConfig = {
  datasetName: string;
  storedSql: string;
  lookupCsvText: string;
  lookupRowCount: number;
  addressColumns: readonly string[];
  reservedNames: readonly string[];
  projectionClauses?: Readonly<{
    excludeClause: string;
    replaceClause: string;
  }>;
  outputColumnNames?: DuckDbLocationColumnNames;
};

/** Active DuckDB handles and file paths created for one executed scenario. */
export type LocationJoinScenarioContext = {
  connection: DuckDBConnection;
  dir: string;
  lookupTableName: string;
  csvFileName: string;
  parquetPath: string;
  locationJoin: DuckDbLocationJoin;
};

/** Default location output column names when a scenario omits overrides. */
export const DEFAULT_LOCATION_OUTPUTS: DuckDbLocationColumnNames = {
  latitude: "latitude",
  longitude: "longitude",
  locationMatch: "location_match",
};

/** Empty projection clauses representing an unprojected stored parquet file. */
export const EMPTY_PROJECTION_CLAUSES = {
  /** Empty `EXCLUDE` clause for an unprojected stored parquet file. */
  excludeClause: "",
  /** Empty `REPLACE` clause for an unprojected stored parquet file. */
  replaceClause: "",
} as const;

/**
 * Six-row stored fixture covering two equal keys with differing case and
 * whitespace, one manual match, one not-found row, one unknown key, and one
 * blank address.
 */
export const CORE_STORED_SQL = `SELECT * FROM (VALUES
  (1, '123 Main St', 'Bogota'),
  (2, '  123   MAIN st  ', 'BOGOTA'),
  (3, '456 Oak Ave', 'Lima'),
  (4, '789 Ghost Rd', 'Quito'),
  (5, '999 Unseen Ln', 'Cusco'),
  (6, '   ', NULL)
) AS t(row_id, street, city)`;

/** Executes a DuckDB query and returns all materialized row objects. */
export async function readDuckDbRows(
  options: Readonly<{ connection: DuckDBConnection; sql: string }>,
): Promise<Array<Record<string, unknown>>> {
  return (await options.connection.runAndReadAll(options.sql)).getRowObjects();
}

/** Drops, recreates, and loads the private lookup table from a CSV file. */
export async function populateLookupTable(
  options: Readonly<{
    connection: DuckDBConnection;
    lookupTableName: string;
    csvFileName: string;
  }>,
): Promise<void> {
  await options.connection.run(
    LocationJoinSql.buildDropLookupTable(options.lookupTableName),
  );
  await options.connection.run(
    LocationJoinSql.buildCreateLookupTable(options.lookupTableName),
  );
  await options.connection.run(
    LocationJoinSql.buildInsertLookupRows({
      lookupTableName: options.lookupTableName,
      csvFileName: options.csvFileName,
    }),
  );
}

/** Writes a replacement CSV file and reloads the existing lookup table. */
export async function replaceLookupCsv(
  options: Readonly<{
    connection: DuckDBConnection;
    dir: string;
    lookupTableName: string;
    csvText: string;
  }>,
): Promise<void> {
  const csvFileName = path.join(options.dir, "replaced-lookup.csv");
  writeFileSync(csvFileName, options.csvText, "utf8");
  await populateLookupTable({
    connection: options.connection,
    lookupTableName: options.lookupTableName,
    csvFileName,
  });
}

async function _createJoinedViews(
  options: Readonly<{
    connection: DuckDBConnection;
    parquetPath: string;
    lookupTableName: string;
    config: LocationJoinScenarioConfig;
  }>,
): Promise<DuckDbLocationJoin> {
  const { connection, parquetPath, lookupTableName, config } = options;
  const locationJoin: DuckDbLocationJoin = {
    addressKeySql: LocationJoinSql.buildRowAddressKeySql(config.addressColumns),
    lookupCsvText: config.lookupCsvText,
    lookupRowCount: config.lookupRowCount,
    outputColumnNames: config.outputColumnNames ?? DEFAULT_LOCATION_OUTPUTS,
  };
  const projectionClauses =
    config.projectionClauses ?? EMPTY_PROJECTION_CLAUSES;
  const quotedPath = quoteSqlLiteral(parquetPath);
  const publicSql = LocationJoinSql.buildJoinedSelect({
    sourceSql: `read_parquet(${quotedPath})`,
    projectionClauses,
    lookupTableName,
    locationJoin,
    reservedNames: config.reservedNames,
  });
  const numberedSql = LocationJoinSql.buildJoinedSelect({
    sourceSql: `read_parquet(${quotedPath}, file_row_number = true)`,
    projectionClauses,
    lookupTableName,
    locationJoin,
    reservedNames: config.reservedNames,
  });
  await connection.run(`CREATE OR REPLACE VIEW public_view AS ${publicSql}`);
  await connection.run(`CREATE OR REPLACE VIEW rows_view AS ${numberedSql}`);
  return locationJoin;
}

/**
 * Writes a real parquet file and lookup CSV in a temporary directory, loads
 * the lookup table, creates `public_view` and `rows_view`, and runs `read`.
 */
export async function executeLocationJoinScenario<T>(
  options: Readonly<{
    config: LocationJoinScenarioConfig;
    read: (context: LocationJoinScenarioContext) => Promise<T>;
  }>,
): Promise<T> {
  const { config } = options;
  const dir = mkdtempSync(path.join(tmpdir(), "ava-location-join-"));
  try {
    return await withDuckDb(async (connection) => {
      const lookupTableName = getLocationLookupTableName(config.datasetName);
      const parquetPath = path.join(dir, `${config.datasetName}.parquet`);
      const csvFileName = path.join(dir, `${config.datasetName}.csv`);
      writeFileSync(csvFileName, config.lookupCsvText, "utf8");
      await connection.run(
        `COPY (${config.storedSql}) TO ${quoteSqlLiteral(parquetPath)} (FORMAT PARQUET)`,
      );
      await populateLookupTable({ connection, lookupTableName, csvFileName });
      const locationJoin = await _createJoinedViews({
        connection,
        parquetPath,
        lookupTableName,
        config,
      });
      return await options.read({
        connection,
        dir,
        lookupTableName,
        csvFileName,
        parquetPath,
        locationJoin,
      });
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
