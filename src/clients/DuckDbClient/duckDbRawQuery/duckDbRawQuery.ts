import { MIMEType } from "@avandar/utils";
import { Table, tableFromIPC } from "apache-arrow";
import { uuid } from "$/lib/uuid";
import { abortDuckDbQuery } from "@/clients/DuckDbClient/abortDuckDbQuery/abortDuckDbQuery";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { arrowTableToJS } from "@/clients/DuckDbClient/duckDbArrowResults/duckDbArrowResults";
import { TRUSTED_INTERNAL_SQL } from "@/clients/DuckDbClient/duckDbClientOperations";
import {
  getQueryStringFromParams,
  mergeDuckDbDatasetIds,
} from "@/clients/DuckDbClient/duckDbSqlText";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";
import { DuckDbStatementErrors } from "./DuckDbStatementErrors";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { PublicSnapshotDuckDbOwner } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient.types";
import type {
  DuckDbClientOperations,
  RawQueryOptions,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { DuckDbSqlAnalysis } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer.types";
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
    includeStatementDiagnostics?: boolean;
  }>,
): Promise<arrow.Table<Record<string, arrow.DataType>>> {
  const { conn, sql, signal, includeStatementDiagnostics } = options;
  if (!signal) {
    if (!includeStatementDiagnostics) {
      return await conn.query<Record<string, arrow.DataType>>(sql);
    }
    // This setting is local to this newly owned connection, closed by the
    // caller. Its failure is unrelated to the author's statement.
    await conn.query("SET errors_as_json = true");
    const buffer = await conn.useUnsafe(async (bindings, connectionId) => {
      try {
        return await bindings.runQuery(connectionId, sql);
      } catch (error) {
        DuckDbStatementErrors.record(error, sql);
        throw error;
      }
    });
    // Arrow decoding must remain outside the native-error boundary.
    return tableFromIPC<Record<string, arrow.DataType>>(buffer);
  }
  const reader = await conn.send<Record<string, arrow.DataType>>(sql);
  const batches = await reader.readAll();
  signal.throwIfAborted();
  return new Table(batches);
}

async function _readJSResult<RowObject extends UnknownRow>({
  conn,
  queryStringToUse,
  options,
  client,
}: Readonly<{
  conn: duckdb.AsyncDuckDBConnection;
  queryStringToUse: string;
  options: RawQueryOptions;
  client: DuckDbClientOperations;
}>): Promise<QueryResult.T<RowObject>> {
  const arrowTable = await _queryArrowTable({
    conn,
    sql: queryStringToUse,
    signal: options.signal,
    includeStatementDiagnostics:
      options.includeStatementDiagnostics === true &&
      options.conn === undefined,
  });
  return arrowTableToJS<RowObject>(arrowTable, { logger: client.logger });
}

function _reportRawQueryFailure({
  client,
  error,
  queryString,
  queryStringToUse,
}: Readonly<{
  client: DuckDbClientOperations;
  error: unknown;
  queryString: string;
  queryStringToUse: string;
}>): never {
  client.logger.error(error, {
    executedQueryString: queryStringToUse,
    templatedQueryString: queryString,
  });
  throw error;
}

async function _createExportView({
  conn,
  queryStringToUse,
}: Readonly<{
  conn: duckdb.AsyncDuckDBConnection;
  queryStringToUse: string;
}>): Promise<string> {
  const tempViewName = uuid();
  await conn.query(`CREATE TEMP VIEW "${tempViewName}" AS ${queryStringToUse}`);
  return tempViewName;
}

function _listenForRawQueryAbort({
  conn,
  signal,
}: Readonly<{ conn: duckdb.AsyncDuckDBConnection; signal?: AbortSignal }>):
  | (() => Promise<void>)
  | undefined {
  return (
    signal &&
    abortDuckDbQuery({
      signal,
      connection: conn,
    })
  );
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
    removeAbortListener = _listenForRawQueryAbort({
      conn,
      signal: options.signal,
    });
    client.logger.log("Executing query", { query: queryStringToUse });
    if ((options.returnType ?? "js") === "js") {
      return await _readJSResult<RowObject>({ ...input, conn });
    }
    const tempViewName = await _createExportView({ conn, queryStringToUse });
    // COPY is a separate statement on the same connection. Settle the
    // CREATE listener before the export installs its own cancellation.
    if (removeAbortListener) {
      await removeAbortListener();
      removeAbortListener = undefined;
    }
    return options.signal
      ? await client.exportTableAsParquet(tempViewName, conn, options.signal)
      : await client.exportTableAsParquet(tempViewName, conn);
  } catch (error) {
    options.signal?.throwIfAborted();
    return _reportRawQueryFailure({
      client,
      error,
      queryString,
      queryStringToUse,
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

async function _copyParquet(
  options: Parameters<typeof exportDuckDbTableAsParquet>[0],
): Promise<Blob> {
  const { client, conn, tableOrViewName, signal } = options;
  signal?.throwIfAborted();
  const db = await client.getDb();
  const tempParquetFileName = `${tableOrViewName}.temp`;
  // The view's data is read by COPY, after both CREATE and getDb settle.
  signal?.throwIfAborted();
  let copied = false;
  try {
    await client.runRawQuery(
      `COPY '$tableName$' TO '$parquetFileName$' (
        FORMAT 'parquet',
        COMPRESSION 'ZSTD'
      )`,
      {
        conn,
        ...(signal ? { signal } : {}),
        params: {
          tableName: tableOrViewName,
          parquetFileName: tempParquetFileName,
        },
      },
    );
    copied = true;
    signal?.throwIfAborted();
    const parquetBuffer = (await db.copyFileToBuffer(
      tempParquetFileName,
    )) as Uint8Array<ArrayBuffer>;
    signal?.throwIfAborted();
    return new Blob([parquetBuffer], { type: MIMEType.APPLICATION_PARQUET });
  } finally {
    // Cancellation can leave a partial file even if COPY rejects.
    if (copied || signal?.aborted) {
      await db.dropFile(tempParquetFileName);
    }
  }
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
 * @param options.signal Cancels evaluation of the view during COPY.
 */
export async function exportDuckDbTableAsParquet(
  options: Readonly<{
    client: DuckDbClientOperations;
    tableOrViewName: string;
    conn?: duckdb.AsyncDuckDBConnection;
    signal?: AbortSignal;
  }>,
): Promise<Blob> {
  const { client, conn, tableOrViewName, signal } = options;
  try {
    return await _copyParquet(options);
  } catch (error) {
    await conn?.query(`DROP VIEW IF EXISTS "${tableOrViewName}"`);
    signal?.throwIfAborted();
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    client.logger.error(error, {
      msg: "Failed to export table as parquet (ZSTD)",
      errMsg: errorMessage,
    });
    throw new Error(`Parquet export failed: ${errorMessage}`);
  }
}
