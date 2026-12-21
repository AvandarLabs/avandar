import { MIMEType } from "@avandar/utils";
import { uuid } from "$/lib/uuid";
import { sniffXlsxFile } from "@/clients/datasets/xlsxSniff";
import { TRUSTED_INTERNAL_SQL } from "@/clients/DuckDbClient/duckDbClientOperations";
import { registerCsvFile } from "@/clients/DuckDbClient/duckDbFileRegistry";
import { makeXlsxCopySql } from "@/clients/DuckDbClient/makeXlsxCopySql";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbLoadParquetResult,
  DuckDbLoadXlsxResult,
} from "@/clients/DuckDbClient/DuckDbClient.types";
import type { DuckDbClientOperations } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { PreparedXlsx } from "@/workers/xlsxSniff/prepareXlsx/prepareXlsx";

type BaseDuckDbLoadXlsxOptions = {
  tableName: string;
  datasetDuckDbLease?: DatasetDuckDbLease;
  sheet?: string;
  hasHeader?: boolean;
  rowsToSkip?: number;
};

/** Workbook load options for the browser client, using file or raw bytes. */
export type DuckDbLoadXlsxOptions =
  | (BaseDuckDbLoadXlsxOptions & { file: File })
  | (BaseDuckDbLoadXlsxOptions & { fileBytes: Uint8Array<ArrayBuffer> });

/** Prepared input that shares the workbook preview's schema. */
export type DuckDbLoadPreparedXlsxOptions = {
  tableName: string;
  prepared: PreparedXlsx;
  datasetDuckDbLease?: DatasetDuckDbLease;
};

type Leased = {
  client: DuckDbClientOperations;
  datasetDuckDbLease: DatasetDuckDbLease;
};

type PreparedLoad = DuckDbLoadPreparedXlsxOptions & Leased;

async function _copyPrepared({
  client,
  prepared,
  datasetDuckDbLease,
}: Readonly<PreparedLoad>): Promise<Blob> {
  if (!prepared.rowCount || !prepared.columns.length) {
    throw new Error("Workbook contains no data rows");
  }
  const csvPath = `${uuid()}__xlsx.csv`;
  const parquetPath = `${uuid()}__xlsx.parquet`;
  const db = await client.getDb();
  const conn = await client.connect();
  try {
    await registerCsvFile({ db, tableName: csvPath, file: prepared.csvFile });
    await client.runRawQuery(
      makeXlsxCopySql({ csvPath, parquetPath, columns: prepared.columns }),
      {
        conn,
        datasetDuckDbLease,
        [TRUSTED_INTERNAL_SQL]: true,
      },
    );
    const bytes = (await db.copyFileToBuffer(
      parquetPath,
    )) as Uint8Array<ArrayBuffer>;
    return new Blob([bytes], { type: MIMEType.APPLICATION_PARQUET });
  } finally {
    // Each resource must be released even if another cleanup fails.
    const results = await Promise.allSettled([
      db.dropFile(csvPath),
      db.dropFile(parquetPath),
      client.closeConnection(conn),
    ]);
    results.forEach((result) => {
      if (result.status === "rejected") {
        client.logger.log("XLSX staging cleanup failed", result.reason);
      }
    });
  }
}

function _assertShape({
  loaded,
  prepared,
}: {
  loaded: DuckDbLoadParquetResult;
  prepared: PreparedXlsx;
}): void {
  const matches =
    loaded.columns.length === prepared.columns.length &&
    loaded.columns.every((column, index) => {
      const expected = prepared.columns[index];
      return (
        column.column_name === expected?.column_name &&
        column.column_type === expected.column_type
      );
    });
  if (!matches || loaded.numRows !== prepared.rowCount) {
    throw new Error(
      "Workbook conversion did not preserve the prepared schema and row count",
    );
  }
}

/** Loads normalized workbook rows under the caller's dataset lease. */
export async function loadPreparedXlsxIntoDuckDb(
  options: Readonly<PreparedLoad>,
): Promise<DuckDbLoadXlsxResult> {
  const { client, prepared, tableName, datasetDuckDbLease } = options;
  const parquetData = await _copyPrepared(options);
  try {
    const loaded = await client.loadParquet({
      tableName,
      blob: parquetData,
      datasetDuckDbLease,
    });
    _assertShape({ loaded, prepared });
    return {
      id: uuid(),
      type: "xlsx",
      tableName,
      xlsxName: tableName,
      numRows: loaded.numRows,
      columns: loaded.columns,
      sheet: prepared.defaultSheet,
      parquetData,
    };
  } catch (error) {
    try {
      await client.dropTableViewAndFile({
        tableOrViewName: tableName,
        datasetDuckDbLease,
      });
    } catch (cleanupError) {
      client.logger.log("Failed to discard incomplete XLSX load", cleanupError);
    }
    throw error;
  }
}

/** Prepares and loads a workbook from a file or bytes. */
export async function loadXlsxIntoDuckDb(
  options: Readonly<DuckDbLoadXlsxOptions & Leased>,
): Promise<DuckDbLoadXlsxResult> {
  const file =
    "file" in options
      ? options.file
      : new File([options.fileBytes], "workbook.xlsx");
  const prepared = await sniffXlsxFile({
    file,
    sheet: options.sheet,
    hasHeader: options.hasHeader,
    rowsToSkip: options.rowsToSkip,
    maxPreviewRows: 0,
  });
  const result = await loadPreparedXlsxIntoDuckDb({ ...options, prepared });
  return { ...result, sheet: options.sheet };
}
