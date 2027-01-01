/**
 * Low-level view creation, ENUM scan, cleanup, and header-filtering helpers
 * shared by `loadParquetIntoDuckDb`.
 */

import { promiseMapSequential } from "@avandar/utils";
import { quoteSqlIdentifier } from "@avandar/utils/sql";
import { TRUSTED_INTERNAL_SQL } from "@/clients/DuckDbClient/duckDbClientOperations";
import {
  getKeptEnumValuesQueries,
  getParquetProjectionClauses,
  getRawValuesViewName,
  getRowNumberedViewName,
} from "@/clients/DuckDbClient/duckDbSqlText";
import type { DuckDbLoadParquetOptions } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { LocationLookupLoadContext } from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";

/** What every statement of one Parquet load runs with. */
export type ParquetViewLoadContext = Readonly<LocationLookupLoadContext>;

/** A view's `EXCLUDE` and replacement clauses. */
export type ParquetProjectionClauses = Readonly<{
  excludeClause: string;
  replaceClause: string;
}>;

/**
 * Keeps only replacements whose original column name exists in
 * `storedHeaders`.
 */
export function narrowColumnReplacementsToHeaders(
  options: Readonly<{
    columnReplacements: DuckDbLoadParquetOptions["columnReplacements"];
    storedHeaders: readonly string[];
  }>,
): DuckDbLoadParquetOptions["columnReplacements"] {
  if (options.columnReplacements === undefined) {
    return undefined;
  }
  const storedHeaderSet = new Set(options.storedHeaders);
  return Object.fromEntries(
    Object.entries(options.columnReplacements).filter(([originalName]) => {
      return storedHeaderSet.has(originalName);
    }),
  );
}

/** Reports whether any required stored input header is absent from the file. */
export function hasMissingRequiredHeaders(
  options: Readonly<{
    requiredHeaders: readonly string[] | undefined;
    storedHeaders: readonly string[];
  }>,
): boolean {
  const { requiredHeaders, storedHeaders } = options;
  if (requiredHeaders === undefined) {
    return false;
  }
  if (requiredHeaders.length === 0) {
    return true;
  }
  const storedHeaderSet = new Set(storedHeaders);
  return requiredHeaders.some((header) => {
    return !storedHeaderSet.has(header);
  });
}

/** Creates the bare dataset view over the registered Parquet file. */
export async function createParquetView(
  options: ParquetViewLoadContext & ParquetProjectionClauses,
): Promise<void> {
  await options.conn.query("SET enable_external_file_cache = false");
  try {
    await options.client.runRawQuery(
      `CREATE VIEW IF NOT EXISTS "$tableName$" AS
    SELECT * $excludeClause$ $replaceClause$
    FROM read_parquet("$tableName$")`,
      {
        conn: options.conn,
        datasetDuckDbLease: options.datasetDuckDbLease,
        [TRUSTED_INTERNAL_SQL]: true,
        params: {
          tableName: options.tableName,
          replaceClause: options.replaceClause,
          excludeClause: options.excludeClause,
        },
      },
    );
  } finally {
    await options.conn.query("SET enable_external_file_cache = true");
  }
}

/** Creates an `ava_rows_` or `ava_raw_` view over the Parquet file. */
export async function createAuxiliaryParquetView(
  options: ParquetViewLoadContext &
    ParquetProjectionClauses &
    Readonly<{ viewName: string; readParquetOptions: string }>,
): Promise<void> {
  await options.client.runRawQuery(
    `CREATE VIEW IF NOT EXISTS "$viewName$" AS
    SELECT * $excludeClause$ $replaceClause$
    FROM read_parquet("$tableName$"$readParquetOptions$)`,
    {
      conn: options.conn,
      datasetDuckDbLease: options.datasetDuckDbLease,
      [TRUSTED_INTERNAL_SQL]: true,
      params: {
        viewName: options.viewName,
        tableName: options.tableName,
        readParquetOptions: options.readParquetOptions,
        replaceClause: options.replaceClause,
        excludeClause: options.excludeClause,
      },
    },
  );
}

/** Drops an auxiliary view if it already exists on the active connection. */
export async function dropAuxiliaryParquetView(
  options: ParquetViewLoadContext & Readonly<{ viewName: string }>,
): Promise<void> {
  await options.client.runRawQuery(`DROP VIEW IF EXISTS "$viewName$"`, {
    conn: options.conn,
    datasetDuckDbLease: options.datasetDuckDbLease,
    [TRUSTED_INTERNAL_SQL]: true,
    params: { viewName: options.viewName },
  });
}

/** Creates the unjoined `ava_raw_` view omitting value conversions. */
export async function createRawValuesParquetView(
  options: ParquetViewLoadContext &
    Readonly<{
      columnReplacements: DuckDbLoadParquetOptions["columnReplacements"];
    }>,
): Promise<void> {
  const { columnReplacements, ...context } = options;
  await createAuxiliaryParquetView({
    ...context,
    ...getParquetProjectionClauses(columnReplacements, {
      omitsValueMappings: true,
    }),
    viewName: getRawValuesViewName(context.tableName),
    readParquetOptions: "",
  });
}

/** Reads distinct kept values from Parquet for ordered ENUM conversions. */
export async function readKeptEnumValuesForParquet(
  options: ParquetViewLoadContext &
    Readonly<{
      columnReplacements: DuckDbLoadParquetOptions["columnReplacements"];
    }>,
): Promise<Record<string, string[]>> {
  const queries = getKeptEnumValuesQueries({
    columnReplacements: options.columnReplacements,
    relationSql: `read_parquet(${quoteSqlIdentifier(options.tableName)})`,
  });
  const entries = await promiseMapSequential(queries, async (query) => {
    const { data } = await options.client.runRawQuery<{ kept_value: string }>(
      query.sql,
      {
        conn: options.conn,
        datasetDuckDbLease: options.datasetDuckDbLease,
        [TRUSTED_INTERNAL_SQL]: true,
      },
    );
    return [
      query.columnName,
      data.map((row) => {
        return String(row.kept_value);
      }),
    ] as const;
  });
  return Object.fromEntries(entries);
}

/** Best-effort drops partially created views after a failed load attempt. */
export async function dropPartialParquetViews(
  context: ParquetViewLoadContext,
): Promise<void> {
  const viewNames = [
    context.tableName,
    getRowNumberedViewName(context.tableName),
    getRawValuesViewName(context.tableName),
  ];
  await promiseMapSequential(viewNames, async (viewName) => {
    try {
      await context.client.runRawQuery(
        `DROP VIEW IF EXISTS ${quoteSqlIdentifier(viewName)}`,
        {
          conn: context.conn,
          datasetDuckDbLease: context.datasetDuckDbLease,
          [TRUSTED_INTERNAL_SQL]: true,
        },
      );
    } catch {
      // Best-effort cleanup so a failed load never masks its own error.
    }
  });
}
