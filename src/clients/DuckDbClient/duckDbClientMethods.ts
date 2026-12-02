import { sniffCsvFile } from "@/clients/DuckDbClient/csvParse/sniffCsvFile";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { loadCsvIntoDuckDb } from "@/clients/DuckDbClient/duckDbCsvLoad";
import { loadParquetIntoDuckDb } from "@/clients/DuckDbClient/duckDbParquetLoad";
import {
  forEachDuckDbQueryPage,
  getDuckDbQueryPage,
} from "@/clients/DuckDbClient/duckDbQueryPaging";
import {
  exportDuckDbTableAsParquet,
  runDuckDbRawQuery,
} from "@/clients/DuckDbClient/duckDbRawQuery";
import { runLeasedDuckDbStructuredQuery } from "@/clients/DuckDbClient/duckDbStructuredQuery";
import {
  dropDuckDbTableViewAndFile,
  getDuckDbRelationNames,
} from "@/clients/DuckDbClient/duckDbTableIntrospection";
import { loadXlsxIntoDuckDb } from "@/clients/DuckDbClient/duckDbXlsxLoad";
import { mergeParquetBlobs as mergeParquetBlobsWithClient } from "@/clients/DuckDbClient/mergeParquetBlobs/mergeParquetBlobs";
import { previewParquetBlob as previewParquetBlobWithClient } from "@/clients/DuckDbClient/previewParquetBlob/previewParquetBlob";
import { projectParquetBlob as projectParquetBlobWithClient } from "@/clients/DuckDbClient/projectParquetBlob/projectParquetBlob";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { SniffCsvOptions } from "@/clients/DuckDbClient/csvParse/sniffCsvFile";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbColumnSchema,
  DuckDbCsvSniffResult,
  DuckDbLoadCsvResult,
  DuckDbLoadParquetResult,
  DuckDbLoadXlsxResult,
  DuckDbStructuredQuery,
  UnknownRow,
} from "@/clients/DuckDbClient/DuckDbClient.types";
import type {
  DuckDbClientOperations,
  DuckDbLoadParquetOptions,
  DuckDbRunRawQuery,
  RawQueryOptions,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { DuckDbLoadCsvOptions } from "@/clients/DuckDbClient/duckDbCsvLoad";
import type { DuckDbSpatialAvailability } from "@/clients/DuckDbClient/DuckDbSpatialAvailability/DuckDbSpatialAvailability";
import type { DuckDbLoadXlsxOptions } from "@/clients/DuckDbClient/duckDbXlsxLoad";
import type * as duckdb from "@duckdb/duckdb-wasm";

type TableNameLeaseOptions = Readonly<{
  tableName: string;
  datasetDuckDbLease?: DatasetDuckDbLease;
}>;

/** Table introspection and drop methods on the DuckDB client. */
export type DuckDbTableMethods = {
  getTableNames: () => Promise<string[]>;
  getViewNames: () => Promise<string[]>;
  hasTable: (tableName: string) => Promise<boolean>;
  hasView: (viewName: string) => Promise<boolean>;
  getTableOrViewNames: () => Promise<string[]>;
  hasTableOrView: (tableNameOrViewName: string) => Promise<boolean>;
  getTableRowCount: (options: TableNameLeaseOptions) => Promise<number>;
  getTableSchema: (
    options: TableNameLeaseOptions,
  ) => Promise<DuckDbColumnSchema[]>;
  dropTableViewAndFile: (
    options: Readonly<{
      tableOrViewName: string;
      datasetDuckDbLease?: DatasetDuckDbLease;
    }>,
  ) => Promise<void>;
};

/** File loading methods on the DuckDB client. */
export type DuckDbLoadMethods = {
  sniffCsv: (options: Readonly<SniffCsvOptions>) => Promise<{
    csvSniff: DuckDbCsvSniffResult;
    columns: DuckDbColumnSchema[];
    previewRows: UnknownRow[];
  }>;
  loadCsv: (
    options: Readonly<DuckDbLoadCsvOptions>,
  ) => Promise<DuckDbLoadCsvResult>;
  loadXlsx: (
    options: Readonly<DuckDbLoadXlsxOptions>,
  ) => Promise<DuckDbLoadXlsxResult>;
  loadParquet: (
    options: Readonly<DuckDbLoadParquetOptions>,
  ) => Promise<DuckDbLoadParquetResult>;
};

/** Parquet blob transform and export methods on the DuckDB client. */
export type DuckDbParquetMethods = {
  projectParquetBlob: (
    options: Readonly<{
      columns: readonly string[];
      datasetDuckDbLease: DatasetDuckDbLease;
      parquetBlob: Blob;
    }>,
  ) => Promise<Blob>;
  mergeParquetBlobs: (
    options: Readonly<{
      datasetDuckDbLease: DatasetDuckDbLease;
      parquetBlobs: readonly Blob[];
    }>,
  ) => Promise<Blob>;
  previewParquetBlob: (
    options: Readonly<{ parquetBlob: Blob; maxPreviewRows: number }>,
  ) => Promise<{ columns: DuckDbColumnSchema[]; previewRows: UnknownRow[] }>;
  exportTableAsParquet: (
    tableOrViewName: string,
    conn?: duckdb.AsyncDuckDBConnection,
  ) => Promise<Blob>;
};

/** Raw, paged, and structured query methods on the DuckDB client. */
export type DuckDbQueryMethods = {
  runRawQuery: DuckDbRunRawQuery;
  getPage: <T extends UnknownRow>(
    options: Omit<
      DuckDbStructuredQuery & { pageSize: number; pageNum: number },
      "limit" | "offset"
    >,
  ) => Promise<QueryResult.Page<T>>;
  forEachQueryPage: <T extends UnknownRow>(
    options: Readonly<{
      query: Omit<DuckDbStructuredQuery, "limit" | "offset"> & {
        pageSize?: number;
      };
      callback: (page: QueryResult.Page<T>) => void | Promise<void>;
    }>,
  ) => Promise<{ numPages: number; numRows: number }>;
  runStructuredQuery: <RowObject extends UnknownRow>(
    options: Readonly<DuckDbStructuredQuery>,
  ) => Promise<QueryResult.T<RowObject>>;
};

/** Lifecycle and connection methods on the DuckDB client. */
export type DuckDbLifecycleMethods = {
  initialize: () => Promise<void>;
  ensureSpatial: () => Promise<boolean>;
  ensureExcel: () => Promise<boolean>;
  getSpatialAvailability: () => DuckDbSpatialAvailability;
  subscribeSpatialAvailability: (listener: () => void) => () => void;
  withConnection: <T>(
    callback: (conn: duckdb.AsyncDuckDBConnection) => Promise<T>,
  ) => Promise<T>;
};

/** Full public interface of the browser DuckDB client. */
export type DuckDbClientInstance = DuckDbLifecycleMethods &
  DuckDbTableMethods &
  DuckDbLoadMethods &
  DuckDbParquetMethods &
  DuckDbQueryMethods;

async function _runWithDatasetLease<Result>(
  options: Readonly<{
    datasetId: string;
    lease?: DatasetDuckDbLease;
    operation: (datasetDuckDbLease: DatasetDuckDbLease) => Promise<Result>;
  }>,
): Promise<Result> {
  return await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
    datasetIds: [options.datasetId],
    lease: options.lease,
    operation: options.operation,
  });
}

type TableLookupMethods = Pick<
  DuckDbTableMethods,
  | "getTableNames"
  | "getViewNames"
  | "hasTable"
  | "hasView"
  | "getTableOrViewNames"
  | "hasTableOrView"
>;

type LeasedTableLoadOptions = {
  tableName: string;
  datasetDuckDbLease?: DatasetDuckDbLease;
};

function _createLeasedLoader<
  Options extends LeasedTableLoadOptions,
  Result,
>(
  getOperations: () => DuckDbClientOperations,
  runLoad: (
    options: Readonly<
      Options & {
        client: DuckDbClientOperations;
        datasetDuckDbLease: DatasetDuckDbLease;
      }
    >,
  ) => Promise<Result>,
): (options: Readonly<Options>) => Promise<Result> {
  return async (options) => {
    return await _runWithDatasetLease({
      datasetId: options.tableName,
      lease: options.datasetDuckDbLease,
      operation: async (datasetDuckDbLease) => {
        return await runLoad({
          ...options,
          client: getOperations(),
          datasetDuckDbLease,
        });
      },
    });
  };
}

function _createTableLookupMethods(
  options: Readonly<{
    getClient: () => DuckDbClientInstance;
    getOperations: () => DuckDbClientOperations;
  }>,
): TableLookupMethods {
  const { getClient, getOperations } = options;

  return {
    getTableNames: async () => {
      return await getDuckDbRelationNames({
        client: getOperations(),
        tableType: "BASE TABLE",
      });
    },
    getViewNames: async () => {
      return await getDuckDbRelationNames({
        client: getOperations(),
        tableType: "VIEW",
      });
    },
    hasTable: async (tableName) => {
      return (await getClient().getTableNames()).includes(tableName);
    },
    hasView: async (viewName) => {
      return (await getClient().getViewNames()).includes(viewName);
    },
    getTableOrViewNames: async () => {
      const tableNames = await getClient().getTableNames();
      const viewNames = await getClient().getViewNames();
      return [...tableNames, ...viewNames];
    },
    hasTableOrView: async (tableNameOrViewName) => {
      if (await getClient().hasTable(tableNameOrViewName)) {
        return true;
      }
      return await getClient().hasView(tableNameOrViewName);
    },
  };
}

/** Builds table-introspection and drop methods bound to `getClient`. */
export function createDuckDbTableMethods(
  options: Readonly<{
    getClient: () => DuckDbClientInstance;
    getOperations: () => DuckDbClientOperations;
  }>,
): DuckDbTableMethods {
  const { getClient, getOperations } = options;

  return {
    ..._createTableLookupMethods(options),
    getTableRowCount: async ({ datasetDuckDbLease, tableName }) => {
      const result = await getClient().runRawQuery<{ count: bigint }>(
        `SELECT count(*) as count FROM "$tableName$"`,
        { params: { tableName }, datasetDuckDbLease },
      );
      return Number(result.data[0]?.count ?? 0);
    },
    getTableSchema: async ({ datasetDuckDbLease, tableName }) => {
      const { data } = await getClient().runRawQuery<DuckDbColumnSchema>(
        `DESCRIBE "$tableName$"`,
        { params: { tableName }, datasetDuckDbLease },
      );
      return data;
    },
    dropTableViewAndFile: async ({
      datasetDuckDbLease: providedLease,
      tableOrViewName,
    }) => {
      return await _runWithDatasetLease({
        datasetId: tableOrViewName,
        lease: providedLease,
        operation: async (datasetDuckDbLease) => {
          await dropDuckDbTableViewAndFile({
            client: getOperations(),
            datasetDuckDbLease,
            hasTable: getClient().hasTable,
            hasView: getClient().hasView,
            tableOrViewName,
          });
        },
      });
    },
  };
}

/** Builds CSV, XLSX, and Parquet loading methods for the DuckDB client. */
export function createDuckDbLoadMethods(
  getOperations: () => DuckDbClientOperations,
): DuckDbLoadMethods {
  return {
    sniffCsv: async (options) => {
      return await sniffCsvFile({ ...options, client: getOperations() });
    },
    loadCsv: _createLeasedLoader(getOperations, loadCsvIntoDuckDb),
    loadXlsx: _createLeasedLoader(getOperations, loadXlsxIntoDuckDb),
    loadParquet: _createLeasedLoader(getOperations, loadParquetIntoDuckDb),
  };
}

/** Builds Parquet projection, merge, preview, and export methods. */
export function createDuckDbParquetMethods(
  getOperations: () => DuckDbClientOperations,
): DuckDbParquetMethods {
  return {
    projectParquetBlob: async (options) => {
      return await projectParquetBlobWithClient({
        ...options,
        client: getOperations(),
      });
    },
    mergeParquetBlobs: async (options) => {
      return await mergeParquetBlobsWithClient({
        ...options,
        client: getOperations(),
      });
    },
    previewParquetBlob: async (options) => {
      return await previewParquetBlobWithClient({
        ...options,
        client: getOperations(),
      });
    },
    exportTableAsParquet: async (tableOrViewName, conn) => {
      return await exportDuckDbTableAsParquet({
        client: getOperations(),
        conn,
        tableOrViewName,
      });
    },
  };
}

function _createRunRawQuery(
  getOperations: () => DuckDbClientOperations,
): DuckDbRunRawQuery {
  async function _runRawQuery<RowObject extends UnknownRow = UnknownRow>(
    queryString: string,
    options?: RawQueryOptions & { returnType?: "js" },
  ): Promise<QueryResult.T<RowObject>>;
  async function _runRawQuery(
    queryString: string,
    options?: RawQueryOptions & { returnType: "parquet" },
  ): Promise<Blob>;
  async function _runRawQuery<RowObject extends UnknownRow = UnknownRow>(
    queryString: string,
    options: RawQueryOptions = {},
  ): Promise<Blob | QueryResult.T<RowObject>> {
    return await runDuckDbRawQuery<RowObject>({
      client: getOperations(),
      options,
      queryString,
    });
  }
  return _runRawQuery;
}

/** Builds raw, paged, and structured query methods for the DuckDB client. */
export function createDuckDbQueryMethods(
  getOperations: () => DuckDbClientOperations,
): DuckDbQueryMethods {
  return {
    runRawQuery: _createRunRawQuery(getOperations),
    getPage: async (options) => {
      return await getDuckDbQueryPage(getOperations(), options);
    },
    forEachQueryPage: async (options) => {
      return await forEachDuckDbQueryPage({
        ...options,
        client: getOperations(),
      });
    },
    runStructuredQuery: async (options) => {
      return await _runWithDatasetLease({
        datasetId: options.tableName,
        operation: async (datasetDuckDbLease) => {
          DatasetDuckDbCoordinator.assertWorkspaceDatasetTables([
            options.tableName,
          ]);
          return await runLeasedDuckDbStructuredQuery({
            client: getOperations(),
            datasetDuckDbLease,
            structuredQuery: options,
          });
        },
      });
    },
  };
}
