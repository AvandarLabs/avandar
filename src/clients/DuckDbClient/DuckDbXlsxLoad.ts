import { uuid } from "$/lib/uuid";
import { sniffXlsx } from "@/clients/DuckDbClient/xlsxParse/sniffXlsx";
import { XlsxImportError } from "@/clients/DuckDbClient/xlsxParse/XlsxImportError";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbLoadParquetResult,
  DuckDbLoadXlsxResult,
} from "@/clients/DuckDbClient/DuckDbClient.types";
import type { DuckDbClientOperations } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { PreparedXlsx } from "@/clients/DuckDbClient/xlsxParse/sniffXlsx";

/** Workbook load options for the browser client. */
export type DuckDbLoadXlsxOptions = {
  tableName: string;
  file: File;
  datasetDuckDbLease?: DatasetDuckDbLease;
  sheet?: string;
  hasHeader?: boolean;
  rowsToSkip?: number;
  signal?: AbortSignal;
};

/**
 * Prepared workbook load options. `DuckDbClient.loadPreparedXlsx` consumes
 * this after `sniffXlsx` has converted the worksheet to Parquet.
 */
export type DuckDbLoadPreparedXlsxOptions = {
  tableName: string;
  prepared: PreparedXlsx;
  datasetDuckDbLease?: DatasetDuckDbLease;
};

type Leased = {
  client: DuckDbClientOperations;
  datasetDuckDbLease: DatasetDuckDbLease;
};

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

/** Loads a converted worksheet under the caller's dataset lease. */
async function loadPreparedXlsxIntoDuckDb({
  client,
  prepared,
  tableName,
  datasetDuckDbLease,
}: Readonly<
  DuckDbLoadPreparedXlsxOptions & Leased
>): Promise<DuckDbLoadXlsxResult> {
  const { parquetData } = prepared;
  if (!parquetData) {
    throw new XlsxImportError({ code: "no-data-rows" });
  }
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

/** Converts and loads a workbook that was not prepared first. */
async function loadXlsxIntoDuckDb(
  options: Readonly<DuckDbLoadXlsxOptions & Leased>,
): Promise<DuckDbLoadXlsxResult> {
  const prepared = await sniffXlsx({
    client: options.client,
    file: options.file,
    sheet: options.sheet,
    hasHeader: options.hasHeader,
    rowsToSkip: options.rowsToSkip,
    maxPreviewRows: 0,
    ...(options.signal ? { signal: options.signal } : {}),
  });
  const result = await loadPreparedXlsxIntoDuckDb({ ...options, prepared });
  return { ...result, sheet: options.sheet };
}

/**
 * Loads a workbook or a prepared workbook into DuckDB.
 *
 * Called only by `duckDbClientMethods`.
 */
export const DuckDbXlsxLoad = {
  /** Loads a converted worksheet under the caller's dataset lease. */
  loadPreparedXlsxIntoDuckDb,

  /** Converts and loads a workbook that was not prepared first. */
  loadXlsxIntoDuckDb,
};
