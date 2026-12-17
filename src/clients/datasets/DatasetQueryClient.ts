import { createServiceClient } from "@avandar/clients";
import { withLogger } from "@avandar/logger";
import { withQueryHooks } from "@avandar/query-hooks";
import { objectKeys, promiseReduce, sqlTemplate, where } from "@avandar/utils";
import { computeColumnSummary } from "@/clients/datasets/computeColumnSummary";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { scalar } from "@/clients/DuckDbClient/queryResultHelpers";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import type { DatasetId } from "$/models/datasets/Dataset/Dataset.types";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ColumnSummary } from "@/clients/datasets/computeColumnSummary";
import type { ServiceClient } from "@avandar/clients";
import type { ILogger, WithLogger } from "@avandar/logger";
import type { WithQueryHooks } from "@avandar/query-hooks";
import type { UnknownDataFrame } from "@avandar/utils";

export type { ColumnSummary } from "@/clients/datasets/computeColumnSummary";

/** Summary metrics for a dataset, including optional per-column summaries. */
export type DatasetSummary = {
  rows: number;
  columns: number;
  columnSummaries?: readonly ColumnSummary[];
};

type DatasetMeta = {
  rows: number;
  columns: ReadonlyArray<{
    name: string;
    dataType: string;
    columnIdx: number;
  }>;
};

type DatasetQueryClientQueries = {
  getPreviewData: (params: {
    datasetId: DatasetId | undefined;
    numRows: number;
    workspaceId: Workspace.Id;
  }) => Promise<UnknownDataFrame>;

  getSummary: (params: {
    datasetId: DatasetId;
    workspaceId: Workspace.Id;
  }) => Promise<DatasetSummary>;

  /**
   * Lightweight dataset meta (row count and column list) without computing
   * per-column summaries.
   */
  getDatasetMeta: (params: {
    datasetId: DatasetId;
    workspaceId: Workspace.Id;
  }) => Promise<DatasetMeta>;

  /** Compute the summary for a single column. */
  getColumnSummary: (params: {
    datasetId: DatasetId;
    workspaceId: Workspace.Id;
    columnName: string;
    dataType: string;
  }) => Promise<ColumnSummary>;
};

type IDatasetQueryClient = ServiceClient & DatasetQueryClientQueries;

async function _getPreviewData(
  options: Readonly<{
    clientLogger: ILogger;
    params: {
      datasetId: DatasetId | undefined;
      numRows: number;
      workspaceId: Workspace.Id;
    };
  }>,
): Promise<UnknownDataFrame> {
  const { clientLogger, params } = options;
  const logger = clientLogger.appendName("getPreviewData");
  logger.log("Getting preview data for dataset", params);
  const { datasetId, numRows, workspaceId } = params;
  if (datasetId === undefined) {
    logger.error("Dataset ID is required to load preview data");
    return [];
  }
  const queryString = sqlTemplate(
    'SELECT * FROM "$tableName$" LIMIT $numRows$',
  ).parse({ numRows, tableName: datasetId });
  const { data } = await WorkspaceQuerySession.runQuery({
    rawSql: queryString,
    workspaceId,
  });
  return data;
}

async function _getDatasetMeta({
  datasetId,
  workspaceId,
}: {
  datasetId: DatasetId;
  workspaceId: Workspace.Id;
}): Promise<DatasetMeta> {
  const columns = (
    await DatasetColumnClient.getAll(where("dataset_id", "eq", datasetId))
  ).map((col) => {
    return {
      name: col.name,
      dataType: col.dataType,
      columnIdx: col.columnIdx,
    };
  });
  const numRows = Number(
    scalar(
      await WorkspaceQuerySession.runQuery<{ count: bigint }>({
        workspaceId,
        rawSql: sqlTemplate(
          'SELECT COUNT(*) as count FROM "$tableName$"',
        ).parse({ tableName: datasetId }),
      }),
    ),
  );
  return { rows: numRows, columns };
}

async function _getSummary(
  options: Readonly<{
    clientLogger: ILogger;
    params: { datasetId: DatasetId; workspaceId: Workspace.Id };
  }>,
): Promise<DatasetSummary> {
  const { clientLogger, params } = options;
  const logger = clientLogger.appendName("getSummary");
  logger.log("Calling `getSummary`", params);
  const { datasetId, workspaceId } = params;
  const { rows: numRows, columns } = await _getDatasetMeta(params);

  const columnSummaries: ColumnSummary[] = await promiseReduce(
    columns,
    async (summaries, column): Promise<ColumnSummary[]> => {
      const summary = await computeColumnSummary({
        datasetId,
        workspaceId,
        columnName: column.name,
        dataType: column.dataType,
      });
      summaries.push(summary);
      return summaries;
    },
    [],
  );

  return { rows: numRows, columns: columns.length, columnSummaries };
}

function _createDatasetQueryClient(): WithLogger<
  WithQueryHooks<IDatasetQueryClient, keyof DatasetQueryClientQueries, never>
> {
  const baseClient = createServiceClient("DatasetQueryClient");

  return withLogger(baseClient, (clientLogger) => {
    const queries: DatasetQueryClientQueries = {
      getPreviewData: (params) => {
        return _getPreviewData({ clientLogger, params });
      },
      getDatasetMeta: _getDatasetMeta,
      getColumnSummary: computeColumnSummary,
      getSummary: (params) => {
        return _getSummary({ clientLogger, params });
      },
    };
    return withQueryHooks(
      { ...baseClient, ...queries },
      { queryFns: objectKeys(queries) },
    );
  });
}

/**
 * Client to run predefined queries on a dataset.
 *
 * If you want to run a custom raw query, call
 * `WorkspaceQuerySession.runQuery()` directly.
 */
export const DatasetQueryClient = _createDatasetQueryClient();
