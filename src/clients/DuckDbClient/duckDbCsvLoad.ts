import { uuid } from "$/lib/uuid";
import { runCsvParseAttempts } from "@/clients/DuckDbClient/csvParse/csvParseAttempts";
import {
  getCsvParseUserHints,
  getCsvSniffResult,
} from "@/clients/DuckDbClient/csvParse/csvSniff";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { getDuckDbLoadOperations } from "@/clients/DuckDbClient/duckDbClientOperations";
import {
  getParquetBlobFromStagingFiles,
  registerCsvFile,
} from "@/clients/DuckDbClient/duckDbFileRegistry";
import { getLoadedDuckDbTableShape } from "@/clients/DuckDbClient/duckDbTableIntrospection";
import { Logger } from "@/utils/Logger";
import type { DuckDbDataType } from "$/models/datasets/DatasetColumn/DuckDbDataTypes";
import type { CsvParseUserHints } from "@/clients/DuckDbClient/csvParse/csvParse.types";
import type {
  CsvDialectHints,
  CsvParseAttemptState,
} from "@/clients/DuckDbClient/csvParse/csvSniff";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbLoadCsvResult,
  DuckDbLoadParquetResult,
} from "@/clients/DuckDbClient/DuckDbClient.types";
import type { DuckDbClientOperations } from "@/clients/DuckDbClient/duckDbClientOperations";

type BaseDuckDbLoadCsvOptions = CsvDialectHints & {
  signal?: AbortSignal;
  tableName: string;
  datasetDuckDbLease?: DatasetDuckDbLease;
  columns?: Array<readonly [columnName: string, columnType: DuckDbDataType]>;
};

/** Options for `loadCsv`. Pass either a browser `File` or raw CSV text. */
export type DuckDbLoadCsvOptions =
  | (BaseDuckDbLoadCsvOptions & { file: File })
  | (BaseDuckDbLoadCsvOptions & { fileText: string });

type CsvLoadResultOptions = CsvParseAttemptState & {
  parquet: DuckDbLoadParquetResult;
  signal?: AbortSignal;
  client: DuckDbClientOperations;
  datasetDuckDbLease: DatasetDuckDbLease;
  parquetData: Blob;
  tableName: string;
};

function _getCsvParseUserHintsFromLoadOptions(
  options: BaseDuckDbLoadCsvOptions,
): CsvParseUserHints {
  return { ...getCsvParseUserHints(options), columns: options.columns };
}

async function _getCsvLoadResult(
  options: Readonly<CsvLoadResultOptions>,
): Promise<DuckDbLoadCsvResult> {
  const { client, parquet } = options;
  // The Parquet loader just inspected this view under the same lease.
  const { columns: tableColumns, rowCount: csvRowCount } = options.signal
    ? { columns: parquet.columns, rowCount: parquet.numRows }
    : await getLoadedDuckDbTableShape({
        client,
        tableName: options.tableName,
        datasetDuckDbLease: options.datasetDuckDbLease,
      });
  if (csvRowCount === 0) {
    throw new Error(
      "CSV load produced zero rows. The file may use quotes or column types that differ from the sniff sample.",
    );
  }
  Logger.log("tableColumns", { tableColumns });
  client.logger.log("Successfully transcoded CSV into parquet!");
  return {
    id: uuid(),
    type: "csv",
    tableName: options.tableName,
    csvName: options.tableName,
    numRows: csvRowCount,
    columns: tableColumns,
    errors: {
      rejectedScans: options.rejectedScans,
      rejectedRows: options.rejectedRows,
    },
    numRejectedRows: options.rejectedRows.length,
    csvSniff: getCsvSniffResult({ ...options, tableColumns }),
    parquetData: options.parquetData,
  };
}

type LoadCsvIntoDuckDbOptions = DuckDbLoadCsvOptions & {
  client: DuckDbClientOperations;
  datasetDuckDbLease: DatasetDuckDbLease;
};

type CsvStagingOptions = {
  client: DuckDbClientOperations;
  conn: Awaited<ReturnType<DuckDbClientOperations["connect"]>>;
  db: Awaited<ReturnType<DuckDbClientOperations["getDb"]>>;
  options: Readonly<LoadCsvIntoDuckDbOptions>;
  csvStagingFile: string;
  parquetStagingFile: string;
};

async function _clearCancelledCsvFiles({
  db,
  signal,
  csvStagingFile,
  parquetStagingFile,
}: Readonly<
  Pick<CsvStagingOptions, "db" | "csvStagingFile" | "parquetStagingFile"> & {
    signal: AbortSignal | undefined;
  }
>): Promise<void> {
  if (signal?.aborted) {
    // A cancelled parse can leave either staging file behind.
    await Promise.allSettled([
      db.dropFile(csvStagingFile),
      db.dropFile(parquetStagingFile),
    ]);
    signal.throwIfAborted();
  }
}

function _registerCsvSource({
  db,
  csvStagingFile,
  options,
}: Readonly<
  Pick<CsvStagingOptions, "db" | "csvStagingFile" | "options">
>): ReturnType<typeof registerCsvFile> {
  return registerCsvFile(
    "file" in options
      ? { db, tableName: csvStagingFile, file: options.file }
      : { db, tableName: csvStagingFile, fileText: options.fileText },
  );
}

async function _stageCsvAsParquet({
  client,
  conn,
  db,
  options,
  csvStagingFile,
  parquetStagingFile,
}: Readonly<CsvStagingOptions>): Promise<{
  parseState: CsvParseAttemptState;
  parquetData: Blob;
}> {
  const { signal } = options;
  let parseState: CsvParseAttemptState;
  let parquetData: Blob;
  try {
    await _registerCsvSource({ db, csvStagingFile, options });
    signal?.throwIfAborted();
    parseState = await runCsvParseAttempts({
      client,
      conn,
      csvStagingFile,
      parquetStagingFile,
      userHints: _getCsvParseUserHintsFromLoadOptions(options),
      file: "file" in options ? options.file : undefined,
    });
    signal?.throwIfAborted();
    parquetData = await getParquetBlobFromStagingFiles({
      db,
      sourceStagingFile: csvStagingFile,
      parquetStagingFile,
    });
  } catch (error) {
    await _clearCancelledCsvFiles({
      db,
      signal,
      csvStagingFile,
      parquetStagingFile,
    });
    throw error;
  }
  return { parseState, parquetData };
}

async function _discardCancelledCsvTable({
  client,
  options,
}: Readonly<{
  client: DuckDbClientOperations;
  options: LoadCsvIntoDuckDbOptions;
}>): Promise<void> {
  try {
    await client.dropTableViewAndFile({
      tableOrViewName: options.tableName,
      datasetDuckDbLease: options.datasetDuckDbLease,
    });
  } finally {
    DatasetDuckDbCoordinator.markDatasetDuckDbTableInvalid(options.tableName);
  }
}

async function _finishCsvLoad({
  client,
  conn,
  options,
  parquetLoaded,
}: Readonly<
  Pick<CsvStagingOptions, "client" | "conn" | "options"> & {
    parquetLoaded: boolean;
  }
>): Promise<void> {
  const { signal } = options;
  try {
    await client.closeConnection(conn);
  } finally {
    // A successful nested load has made the table readable. Cancellation
    // can still arrive before the CSV connection finishes closing.
    if (parquetLoaded && signal?.aborted) {
      await _discardCancelledCsvTable({ client, options });
    }
  }
}

function _loadStagedParquet({
  client,
  options,
  parquetData,
}: Readonly<{
  client: DuckDbClientOperations;
  options: LoadCsvIntoDuckDbOptions;
  parquetData: Blob;
}>): Promise<DuckDbLoadParquetResult> {
  const { signal } = options;
  return client.loadParquet({
    ...(signal ? { signal } : {}),
    tableName: options.tableName,
    blob: parquetData,
    datasetDuckDbLease: options.datasetDuckDbLease,
  });
}

/**
 * Transcodes a CSV to parquet and loads it as the dataset's bare table.
 *
 * The caller must already hold the dataset's DuckDB lease.
 */
export async function loadCsvIntoDuckDb(
  options: Readonly<LoadCsvIntoDuckDbOptions>,
): Promise<DuckDbLoadCsvResult> {
  const { signal } = options;
  signal?.throwIfAborted();
  const client = getDuckDbLoadOperations(options);
  const csvStagingFile = `${options.tableName}__loadCsv_src`;
  const parquetStagingFile = `${options.tableName}__loadCsv_pq`;
  const conn = await client.connect();
  let parquetLoaded = false;
  let result: DuckDbLoadCsvResult;
  try {
    signal?.throwIfAborted();
    await client.dropTableViewAndFile({
      tableOrViewName: options.tableName,
      datasetDuckDbLease: options.datasetDuckDbLease,
    });
    const db = await client.getDb();
    signal?.throwIfAborted();
    const { parseState, parquetData } = await _stageCsvAsParquet({
      client,
      conn,
      db,
      options,
      csvStagingFile,
      parquetStagingFile,
    });
    signal?.throwIfAborted();
    const parquet = await _loadStagedParquet({ client, options, parquetData });
    parquetLoaded = true;
    signal?.throwIfAborted();
    result = await _getCsvLoadResult({
      ...options,
      ...parseState,
      parquet,
      client,
      parquetData,
    });
  } finally {
    await _finishCsvLoad({ client, conn, options, parquetLoaded });
  }
  signal?.throwIfAborted();
  return result;
}
