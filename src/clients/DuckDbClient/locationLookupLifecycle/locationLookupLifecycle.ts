/**
 * Manages the lifecycle of private `ava_geo_<datasetId>` found-location lookup
 * tables in browser DuckDB: replacing lookups under the dataset's load
 * connection, tracking datasets with materialized lookups, and retiring
 * dependent views and lookup tables under the dataset's DuckDB lease without
 * ever leasing an `ava_geo_` table name as a dataset.
 */

import { promiseMapSequential } from "@avandar/utils";
import { quoteSqlIdentifier } from "@avandar/utils/sql";
import { uuid } from "$/lib/uuid";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import {
  SANITIZE_RAW_QUERY_ERRORS,
  TRUSTED_INTERNAL_SQL,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import { registerCsvFile } from "@/clients/DuckDbClient/duckDbFileRegistry";
import {
  getLocationLookupTableName,
  getRowNumberedViewName,
} from "@/clients/DuckDbClient/duckDbSqlText";
import { LocationJoinSql } from "@/clients/DuckDbClient/LocationJoinSql/LocationJoinSql";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { DuckDbTableMethods } from "@/clients/DuckDbClient/duckDbClientMethods.types";
import type {
  DuckDbClientOperations,
  DuckDbLocationJoin,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type * as duckdb from "@duckdb/duckdb-wasm";

/** Active connection and dataset lease shared across a single Parquet load. */
export type LocationLookupLoadContext = {
  client: DuckDbClientOperations;
  conn: duckdb.AsyncDuckDBConnection;
  datasetDuckDbLease: DatasetDuckDbLease;
  tableName: string;
};

/** Inputs for replacing a dataset's private found-location lookup table. */
export type ReplaceLocationLookupOptions = LocationLookupLoadContext & {
  locationJoin: DuckDbLocationJoin;
};

/** Inputs for dropping one dataset's tracked location lookup under lease. */
export type DropTrackedLocationLookupOptions = {
  client: Pick<DuckDbClientOperations, "runRawQuery"> &
    Partial<Pick<DuckDbClientOperations, "connect" | "closeConnection">>;
  conn?: duckdb.AsyncDuckDBConnection;
  datasetDuckDbLease: DatasetDuckDbLease;
  tableName: string;
};

/** Inputs for scoped physical cleanup of tracked joined datasets. */
export type CleanupTrackedLocationLookupsOptions = {
  client: Pick<DuckDbTableMethods, "dropTableViewAndFile">;
  datasetIds?: readonly string[];
  datasetDuckDbLease?: DatasetDuckDbLease;
};

const trackedLocationLookupDatasetIds = new Set<string>();

async function _runWithCleanupConnection(
  options: Readonly<{
    client: DropTrackedLocationLookupOptions["client"];
    conn?: duckdb.AsyncDuckDBConnection;
    operation: (
      conn: duckdb.AsyncDuckDBConnection | undefined,
    ) => Promise<void>;
  }>,
): Promise<void> {
  if (
    options.conn !== undefined ||
    options.client.connect === undefined ||
    options.client.closeConnection === undefined
  ) {
    await options.operation(options.conn);
    return;
  }
  const openedConn = await options.client.connect();
  try {
    await options.operation(openedConn);
  } finally {
    await options.client.closeConnection(openedConn);
  }
}

/**
 * Records that a dataset owns a private found-location lookup table in DuckDB.
 *
 * Called before creating the lookup table so a partial build retains cleanup
 * responsibility until a subsequent drop succeeds.
 */
export function markLocationLookupTracked(tableName: string): void {
  trackedLocationLookupDatasetIds.add(tableName);
}

/** Reports whether a dataset currently has a tracked location lookup table. */
export function hasTrackedLocationLookup(tableName: string): boolean {
  return trackedLocationLookupDatasetIds.has(tableName);
}

/**
 * Returns every dataset ID currently tracked as owning a private location
 * lookup table in DuckDB, for example when revoking a session or workspace.
 */
export function getTrackedLocationLookupDatasetIds(): string[] {
  return Array.from(trackedLocationLookupDatasetIds);
}

/** Clears tracked lookup state between unit tests in shared worker pools. */
export function resetTrackedLocationLookupsForTest(): void {
  trackedLocationLookupDatasetIds.clear();
}

type InsertLookupRowsFromCsvOptions = {
  client: DuckDbClientOperations;
  conn: duckdb.AsyncDuckDBConnection;
  datasetDuckDbLease: DatasetDuckDbLease;
  lookupCsvText: string;
  lookupTableName: string;
};

async function _insertLookupRowsFromCsv(
  options: Readonly<InsertLookupRowsFromCsvOptions>,
): Promise<void> {
  const { client, conn, datasetDuckDbLease, lookupCsvText, lookupTableName } =
    options;
  const db = await client.getDb();
  const stagingName = `${lookupTableName}__staging_${uuid()}`;
  await registerCsvFile({
    db,
    tableName: stagingName,
    fileText: lookupCsvText,
  });
  try {
    await client.runRawQuery(
      LocationJoinSql.buildInsertLookupRows({
        lookupTableName,
        csvFileName: stagingName,
      }),
      {
        conn,
        datasetDuckDbLease,
        [TRUSTED_INTERNAL_SQL]: true,
        [SANITIZE_RAW_QUERY_ERRORS]: true,
      },
    );
  } finally {
    await db.dropFile(stagingName);
  }
}

/**
 * Drops and recreates a dataset's private found-location lookup table on the
 * active load connection, staging CSV rows only when `lookupRowCount > 0` and
 * removing the staged CSV file in `finally`.
 *
 * Called by `loadParquetIntoDuckDb` after removing old dependent views and
 * before creating joined views under the dataset's DuckDB lease.
 */
export async function replaceLocationLookup(
  options: Readonly<ReplaceLocationLookupOptions>,
): Promise<void> {
  const { client, conn, datasetDuckDbLease, tableName, locationJoin } = options;
  const lookupTableName = getLocationLookupTableName(tableName);
  const queryOptions = {
    conn,
    datasetDuckDbLease,
    [TRUSTED_INTERNAL_SQL]: true,
  } as const;

  await client.runRawQuery(
    LocationJoinSql.buildDropLookupTable(lookupTableName),
    queryOptions,
  );
  markLocationLookupTracked(tableName);
  await client.runRawQuery(
    LocationJoinSql.buildCreateLookupTable(lookupTableName),
    queryOptions,
  );
  if (locationJoin.lookupRowCount <= 0) {
    return;
  }
  await _insertLookupRowsFromCsv({
    client,
    conn,
    datasetDuckDbLease,
    lookupCsvText: locationJoin.lookupCsvText,
    lookupTableName,
  });
}

/**
 * Drops a tracked dataset's dependent row-numbered view before its private
 * location lookup table, clearing tracking only after both drops succeed.
 *
 * Called by `dropDuckDbTableViewAndFile` on explicit removal and unbound
 * reloads, under the caller's existing dataset lease.
 */
export async function dropTrackedLocationLookup(
  options: Readonly<DropTrackedLocationLookupOptions>,
): Promise<void> {
  const { client, datasetDuckDbLease, tableName } = options;
  if (!trackedLocationLookupDatasetIds.has(tableName)) {
    return;
  }
  const rowsViewName = getRowNumberedViewName(tableName);
  const lookupTableName = getLocationLookupTableName(tableName);
  try {
    await _runWithCleanupConnection({
      client,
      conn: options.conn,
      operation: async (conn) => {
        const queryOptions = {
          ...(conn === undefined ? {} : { conn }),
          datasetDuckDbLease,
          [TRUSTED_INTERNAL_SQL]: true,
        } as const;
        await client.runRawQuery(
          `DROP VIEW IF EXISTS ${quoteSqlIdentifier(rowsViewName)}`,
          queryOptions,
        );
        await client.runRawQuery(
          LocationJoinSql.buildDropLookupTable(lookupTableName),
          queryOptions,
        );
      },
    });
    trackedLocationLookupDatasetIds.delete(tableName);
  } catch (error) {
    DatasetDuckDbCoordinator.markDatasetDuckDbTableInvalid(tableName);
    throw error;
  }
}

function _selectTrackedDatasetIds(
  datasetIds: readonly string[] | undefined,
): string[] {
  if (datasetIds === undefined) {
    return Array.from(trackedLocationLookupDatasetIds);
  }
  return Array.from(new Set(datasetIds)).filter((datasetId) => {
    return trackedLocationLookupDatasetIds.has(datasetId);
  });
}

function _throwCleanupFailures(failures: readonly unknown[]): void {
  if (failures.length === 1) {
    throw failures[0];
  }
  if (failures.length > 1) {
    throw new AggregateError(
      failures,
      `Failed to clean up ${failures.length} tracked location lookups`,
    );
  }
}

/**
 * Retires tracked joined datasets under their dataset DuckDB leases during
 * access revocation or session teardown, without ever leasing `ava_geo_`.
 *
 * Pass `datasetIds` to scope cleanup to specific revoked datasets, or omit it
 * to clean up every tracked dataset in the current DuckDB instance.
 */
export async function cleanupTrackedLocationLookups(
  options: Readonly<CleanupTrackedLocationLookupsOptions>,
): Promise<string[]> {
  const targetDatasetIds = _selectTrackedDatasetIds(options.datasetIds);
  if (targetDatasetIds.length === 0) {
    return [];
  }
  const cleanedDatasetIds: string[] = [];
  const failures: unknown[] = [];

  await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
    datasetIds: targetDatasetIds,
    lease: options.datasetDuckDbLease,
    operation: async (datasetDuckDbLease) => {
      await promiseMapSequential(targetDatasetIds, async (datasetId) => {
        if (!trackedLocationLookupDatasetIds.has(datasetId)) {
          return;
        }
        try {
          await options.client.dropTableViewAndFile({
            tableOrViewName: datasetId,
            datasetDuckDbLease,
          });
          cleanedDatasetIds.push(datasetId);
        } catch (error) {
          DatasetDuckDbCoordinator.markDatasetDuckDbTableInvalid(datasetId);
          failures.push(error);
        }
      });
    },
  });

  _throwCleanupFailures(failures);
  return cleanedDatasetIds;
}
