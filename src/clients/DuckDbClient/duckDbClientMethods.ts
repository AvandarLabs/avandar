import { sniffCsvFile } from "@/clients/DuckDbClient/csvParse/sniffCsvFile";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { PRESERVE_LOCATION_LOOKUP_FOR_RELOAD } from "@/clients/DuckDbClient/duckDbClientOperations";
import { loadCsvIntoDuckDb } from "@/clients/DuckDbClient/duckDbCsvLoad";
import { loadParquetIntoDuckDb } from "@/clients/DuckDbClient/duckDbParquetLoad";
import {
  forEachDuckDbQueryPage,
  getDuckDbQueryPage,
} from "@/clients/DuckDbClient/duckDbQueryPaging";
import {
  exportDuckDbTableAsParquet,
  runDuckDbRawQuery,
} from "@/clients/DuckDbClient/duckDbRawQuery/duckDbRawQuery";
import { runLeasedDuckDbStructuredQuery } from "@/clients/DuckDbClient/duckDbStructuredQuery";
import {
  dropDuckDbTableViewAndFile,
  getDuckDbRelationNames,
} from "@/clients/DuckDbClient/duckDbTableIntrospection";
import { loadXlsxIntoDuckDb } from "@/clients/DuckDbClient/duckDbXlsxLoad";
import { mergeParquetBlobs as mergeParquetBlobsWithClient } from "@/clients/DuckDbClient/mergeParquetBlobs/mergeParquetBlobs";
import { previewParquetBlob as previewParquetBlobWithClient } from "@/clients/DuckDbClient/previewParquetBlob/previewParquetBlob";
import { projectParquetBlob as projectParquetBlobWithClient } from "@/clients/DuckDbClient/projectParquetBlob/projectParquetBlob";
import { readDistinctAddresses as readDistinctAddressesWithClient } from "@/clients/DuckDbClient/readDistinctAddresses/readDistinctAddresses";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbColumnSchema,
  DuckDbLoadCsvResult,
  DuckDbLoadXlsxResult,
  UnknownRow,
} from "@/clients/DuckDbClient/DuckDbClient.types";
import type {
  DuckDbClientInstance,
  DuckDbLoadMethods,
  DuckDbParquetMethods,
  DuckDbQueryMethods,
  DuckDbTableMethods,
} from "@/clients/DuckDbClient/duckDbClientMethods.types";
import type {
  DuckDbClientOperations,
  DuckDbRunRawQuery,
  RawQueryOptions,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { DuckDbLoadCsvOptions } from "@/clients/DuckDbClient/duckDbCsvLoad";
import type { DuckDbLoadXlsxOptions } from "@/clients/DuckDbClient/duckDbXlsxLoad";

export type {
  DistinctAddresses,
  DistinctAddressRow,
  DuckDbClientInstance,
  DuckDbLifecycleMethods,
  DuckDbLoadMethods,
  DuckDbParquetMethods,
  DuckDbQueryMethods,
  DuckDbTableMethods,
} from "@/clients/DuckDbClient/duckDbClientMethods.types";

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

function _createLeasedLoader<Options extends LeasedTableLoadOptions, Result>({
  getOperations,
  runLoad,
}: {
  getOperations: () => DuckDbClientOperations;
  runLoad: (
    options: Readonly<
      Options & {
        client: DuckDbClientOperations;
        datasetDuckDbLease: DatasetDuckDbLease;
      }
    >,
  ) => Promise<Result>;
}): (options: Readonly<Options>) => Promise<Result> {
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
    dropTableViewAndFile: async (dropOptions) => {
      const { datasetDuckDbLease: providedLease, tableOrViewName } =
        dropOptions;
      return await _runWithDatasetLease({
        datasetId: tableOrViewName,
        lease: providedLease,
        operation: async (datasetDuckDbLease) => {
          await dropDuckDbTableViewAndFile({
            client: getOperations(),
            datasetDuckDbLease,
            hasTable: getClient().hasTable,
            hasView: getClient().hasView,
            preserveLocationLookupForReload:
              dropOptions[PRESERVE_LOCATION_LOOKUP_FOR_RELOAD] === true,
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
    loadCsv: _createLeasedLoader<DuckDbLoadCsvOptions, DuckDbLoadCsvResult>({
      getOperations,
      runLoad: loadCsvIntoDuckDb,
    }),
    loadXlsx: _createLeasedLoader<DuckDbLoadXlsxOptions, DuckDbLoadXlsxResult>({
      getOperations,
      runLoad: loadXlsxIntoDuckDb,
    }),
    loadParquet: _createLeasedLoader({
      getOperations,
      runLoad: loadParquetIntoDuckDb,
    }),
  };
}

/** Builds Parquet projection, merge, preview, export, and address methods. */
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
    readDistinctAddresses: async (options) => {
      return await readDistinctAddressesWithClient({
        ...options,
        client: getOperations(),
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
