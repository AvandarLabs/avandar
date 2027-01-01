import { MIMEType } from "@avandar/utils";
import { Table } from "apache-arrow";
import { uuid } from "$/lib/uuid";
import { abortDuckDbQuery } from "@/clients/DuckDbClient/abortDuckDbQuery/abortDuckDbQuery";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { arrowTableToJS } from "@/clients/DuckDbClient/duckDbArrowResults/duckDbArrowResults";
import {
  SANITIZE_RAW_QUERY_ERRORS,
  TRUSTED_INTERNAL_SQL,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import {
  getQueryStringFromParams,
  mergeDuckDbDatasetIds,
} from "@/clients/DuckDbClient/duckDbSqlText";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { PublicSnapshotDuckDbOwner } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient.types";
import type {
  DuckDbClientOperations,
  RawQueryOptions,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { DuckDbSqlAnalysis } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer.types";
import type { ILogger } from "@avandar/logger";
import type * as duckdb from "@duckdb/duckdb-wasm";
import type * as arrow from "apache-arrow";

/**
 * Where a raw query may read dataset tables from. A public read carries the
 * snapshot owner that authorizes it, so no later step has to check for one.
 */
type RawQueryReadScope =
  | { kind: "workspace" }
  | { kind: "public"; owner: PublicSnapshotDuckDbOwner };

type RawQueryExecutionPlan = {
  datasetIds: string[];
  mutatedDatasetIds: string[];
  readDatasetIds: string[];
  readScope: RawQueryReadScope;
};

function _getReadScope(options: RawQueryOptions): RawQueryReadScope {
  if (options.datasetTableReadMode !== "public") {
    return { kind: "workspace" };
  }
  if (options.publicSnapshotDuckDbOwner === undefined) {
    throw new Error("Public DuckDB queries require an expected snapshot owner");
  }
  return { kind: "public", owner: options.publicSnapshotDuckDbOwner };
}

/**
 * Refuses what a public snapshot query may not do: write, run more than one
 * plain query, or read anything but a dataset. A snapshot is authorized by the
 * datasets it published and builds no case type view, so a `concept_<id>` view
 * in this DuckDB instance was built by a workspace query and belongs to no
 * snapshot. An internal table, such as an individuals staging table, names no
 * relation and so belongs to no snapshot either.
 */
function _assertPublicReadAnalysis(
  input: Readonly<{
    analysis: DuckDbSqlAnalysis;
    queryStringToUse: string;
    readScope: RawQueryReadScope;
  }>,
): void {
  const { analysis, queryStringToUse, readScope } = input;
  if (readScope.kind !== "public") {
    return;
  }
  if (analysis.kind !== "read") {
    throw new Error("Public DuckDB queries must be read-only");
  }
  if (!DuckDbSqlAnalyzer.isSinglePlainQuery(queryStringToUse)) {
    throw new Error("Public DuckDB queries can only run a query");
  }
  const isDatasetOnlyRead =
    analysis.internalTableNames.length === 0 &&
    analysis.relations.every((relation) => {
      return relation.kind === "dataset";
    });
  if (!isDatasetOnlyRead) {
    throw new Error("Public DuckDB queries can only read published datasets");
  }
}

function _getRawQueryExecutionPlan(
  input: Readonly<{ options: RawQueryOptions; queryStringToUse: string }>,
): RawQueryExecutionPlan {
  const { options, queryStringToUse } = input;
  const analysis =
    DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(queryStringToUse);
  const isTrustedInternalSql =
    options.datasetTableReadMode !== "public" &&
    options[TRUSTED_INTERNAL_SQL] === true &&
    analysis.kind === "unsafe" &&
    analysis.reason === "uninspectable-source";
  if (analysis.kind === "unsafe" && !isTrustedInternalSql) {
    throw new Error(`Cannot safely execute DuckDB SQL: ${analysis.reason}`);
  }
  const readScope = _getReadScope(options);
  _assertPublicReadAnalysis({ analysis, queryStringToUse, readScope });
  // A read analysis names relations of every kind, so only the datasets among
  // them are dataset tables this plan has to prepare.
  const readDatasetIds =
    analysis.kind === "mutating"
      ? analysis.readDatasetIds
      : analysis.kind === "read"
        ? analysis.relations.flatMap((relation) => {
            return relation.kind === "dataset" ? [relation.id] : [];
          })
        : analysis.datasetIds;
  const mutatedDatasetIds =
    analysis.kind === "mutating" ? analysis.mutatedDatasetIds : [];
  const datasetIds = mergeDuckDbDatasetIds(readDatasetIds, mutatedDatasetIds);
  return { datasetIds, mutatedDatasetIds, readDatasetIds, readScope };
}

function _prepareRawQueryDatasetTables(plan: RawQueryExecutionPlan): void {
  if (plan.readScope.kind === "public") {
    DatasetDuckDbCoordinator.assertPublicSnapshotDatasetOwners({
      datasetIds: plan.readDatasetIds,
      owner: plan.readScope.owner,
    });
  } else {
    DatasetDuckDbCoordinator.assertWorkspaceDatasetTables(plan.readDatasetIds);
  }
  plan.mutatedDatasetIds.forEach(
    DatasetDuckDbCoordinator.markDatasetDuckDbTableInvalid,
  );
}

/** Materializes a pending query in the same Arrow format as `query`. */
async function _queryArrowTable(
  options: Readonly<{
    conn: duckdb.AsyncDuckDBConnection;
    sql: string;
    signal?: AbortSignal;
  }>,
): Promise<arrow.Table<Record<string, arrow.DataType>>> {
  const { conn, sql, signal } = options;
  if (!signal) {
    return conn.query<Record<string, arrow.DataType>>(sql);
  }
  const reader = await conn.send<Record<string, arrow.DataType>>(sql);
  const batches = await reader.readAll();
  signal.throwIfAborted();
  return new Table(batches);
}

async function _executeParquetQuery(
  options: Readonly<{
    client: DuckDbClientOperations;
    conn: duckdb.AsyncDuckDBConnection;
    queryStringToUse: string;
  }>,
): Promise<Blob> {
  const { client, conn, queryStringToUse } = options;
  const tempViewName = uuid();
  await conn.query(`CREATE TEMP VIEW "${tempViewName}" AS ${queryStringToUse}`);
  return client.exportTableAsParquet(tempViewName, conn);
}

type RethrowLoggedRawQueryErrorOptions = {
  error: unknown;
  logger: ILogger;
  queryString: string;
  queryStringToUse: string;
  sanitizeErrors: boolean;
};

function _rethrowLoggedRawQueryError(
  options: Readonly<RethrowLoggedRawQueryErrorOptions>,
): never {
  if (options.sanitizeErrors) {
    const sanitizedError = new Error(
      "DuckDB query failed during a sensitive internal operation",
    );
    options.logger.error(sanitizedError, { redacted: true });
    throw sanitizedError;
  }
  options.logger.error(options.error, {
    executedQueryString: options.queryStringToUse,
    templatedQueryString: options.queryString,
  });
  throw options.error;
}

async function _runRawQueryOnConnection<RowObject extends UnknownRow>(
  options: Readonly<{
    client: DuckDbClientOperations;
    conn: duckdb.AsyncDuckDBConnection;
    queryOptions: RawQueryOptions;
    queryStringToUse: string;
  }>,
): Promise<Blob | QueryResult.T<RowObject>> {
  const { client, conn, queryOptions, queryStringToUse } = options;
  if (queryOptions[SANITIZE_RAW_QUERY_ERRORS] === true) {
    client.logger.log("Executing sensitive internal query");
  } else {
    client.logger.log("Executing query", { query: queryStringToUse });
  }
  if ((queryOptions.returnType ?? "js") === "js") {
    const arrowTable = await _queryArrowTable({
      conn,
      sql: queryStringToUse,
      signal: queryOptions.signal,
    });
    return arrowTableToJS<RowObject>(arrowTable, { logger: client.logger });
  }
  return await _executeParquetQuery({ client, conn, queryStringToUse });
}

async function _executeRawQuery<RowObject extends UnknownRow>(
  input: Readonly<{
    client: DuckDbClientOperations;
    options: RawQueryOptions;
    queryString: string;
    queryStringToUse: string;
  }>,
): Promise<Blob | QueryResult.T<RowObject>> {
  const { client, options, queryString, queryStringToUse } = input;
  const conn = options.conn ?? (await client.connect());
  let removeAbortListener: (() => Promise<void>) | undefined;
  try {
    removeAbortListener =
      options.signal &&
      abortDuckDbQuery({
        signal: options.signal,
        connection: conn,
      });
    return await _runRawQueryOnConnection<RowObject>({
      client,
      conn,
      queryOptions: options,
      queryStringToUse,
    });
  } catch (error) {
    options.signal?.throwIfAborted();
    return _rethrowLoggedRawQueryError({
      error,
      logger: client.logger,
      queryString,
      queryStringToUse,
      sanitizeErrors: options[SANITIZE_RAW_QUERY_ERRORS] === true,
    });
  } finally {
    await removeAbortListener?.();
    if (conn !== options.conn) {
      await client.closeConnection(conn);
    }
  }
}

/**
 * Runs raw SQL under the dataset leases its static analysis proves it needs.
 *
 * @param options.client The client operations to run the query through.
 * @param options.queryString The templated query to run.
 * @param options.options The caller's raw query options.
 */
export async function runDuckDbRawQuery<RowObject extends UnknownRow>(
  input: Readonly<{
    client: DuckDbClientOperations;
    options: RawQueryOptions;
    queryString: string;
  }>,
): Promise<Blob | QueryResult.T<RowObject>> {
  const { client, options, queryString } = input;
  const queryStringToUse = getQueryStringFromParams({
    queryString,
    params: options.params ?? {},
  });
  const plan = _getRawQueryExecutionPlan({ queryStringToUse, options });
  return await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
    datasetIds: plan.datasetIds,
    lease: options.datasetDuckDbLease,
    operation: async () => {
      _prepareRawQueryDatasetTables(plan);
      return await _executeRawQuery<RowObject>({
        client,
        options,
        queryString,
        queryStringToUse,
      });
    },
  });
}

/**
 * Exports a table or view as a Parquet file using ZSTD compression (default).
 *
 * "Exporting" means that we turn it into a blob (a binary object).
 *
 * @param options.client The client operations to run the export through.
 * @param options.tableOrViewName The name of the table or view to export as a
 * Parquet blob.
 * @param options.conn An existing connection to reuse, if any.
 */
export async function exportDuckDbTableAsParquet(
  options: Readonly<{
    client: DuckDbClientOperations;
    tableOrViewName: string;
    conn?: duckdb.AsyncDuckDBConnection;
  }>,
): Promise<Blob> {
  const { client, conn, tableOrViewName } = options;
  try {
    const db = await client.getDb();
    const tempParquetFileName = `${tableOrViewName}.temp`;
    await client.runRawQuery(
      `COPY '$tableName$' TO '$parquetFileName$' (
          FORMAT 'parquet',
          COMPRESSION 'ZSTD'
        )`,
      {
        conn,
        params: {
          tableName: tableOrViewName,
          parquetFileName: tempParquetFileName,
        },
      },
    );

    const parquetBuffer = (await db.copyFileToBuffer(
      tempParquetFileName,
    )) as Uint8Array<ArrayBuffer>;

    const parquetBlob = new Blob([parquetBuffer], {
      type: MIMEType.APPLICATION_PARQUET,
    });

    await db.dropFile(tempParquetFileName);
    return parquetBlob;
  } catch (error) {
    // drop the view so it's not left behind
    await conn?.query(`DROP VIEW IF EXISTS "${tableOrViewName}"`);
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    client.logger.error(error, {
      msg: "Failed to export table as parquet (ZSTD)",
      errMsg: errorMessage,
    });
    throw new Error(`Parquet export failed: ${errorMessage}`);
  }
}
