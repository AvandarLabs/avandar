import { prop } from "@avandar/utils";
import { getRawValuesViewName } from "@/clients/DuckDbClient/duckDbSqlText";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { ColumnProfileSql } from "@/lib/dataDictionaries/ColumnProfileSql/ColumnProfileSql";
import type { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  ColumnValueRow,
  ProfiledColumn,
} from "@/lib/dataDictionaries/ColumnProfileSql/ColumnProfileSql";

type ReadValueRowsOptions = Readonly<{
  workspaceId: Workspace.Id;
  dataset: Readonly<{ id: Dataset.Id }>;
  listedColumns: ReadonlyArray<{ index: number; name: string }>;
  relationName: string;
  signal?: AbortSignal;
}>;

type ReadSummaryRowOptions = Readonly<{
  workspaceId: Workspace.Id;
  dataset: Readonly<{ id: Dataset.Id }>;
  columns: readonly ProfiledColumn[];
  relationName: string;
  signal?: AbortSignal;
}>;

async function _readValueRows(
  options: ReadValueRowsOptions,
): Promise<ColumnValueRow[]> {
  const { dataset, listedColumns, signal } = options;
  if (listedColumns.length === 0) {
    return [];
  }
  const result = await WorkspaceQuerySession.runQuery<ColumnValueRow>({
    workspaceId: options.workspaceId,
    neededColumnsByDatasetId: {
      [dataset.id]: listedColumns.map(prop("name")),
    },
    rawSql: ColumnProfileSql.buildValuesSql({
      datasetId: dataset.id,
      relationName: options.relationName,
      columns: listedColumns,
    }),
    ...(signal ? { signal } : {}),
  });
  return result.data;
}

async function _readSummaryRow(
  options: ReadSummaryRowOptions,
): Promise<Record<string, unknown>> {
  const { workspaceId, dataset, columns, relationName, signal } = options;
  const summary = await WorkspaceQuerySession.runQuery({
    workspaceId,
    neededColumnsByDatasetId: {
      [dataset.id]: columns.map(prop("name")),
    },
    rawSql: ColumnProfileSql.buildSummarySql({
      datasetId: dataset.id,
      relationName,
      columns,
    }),
    ...(signal ? { signal } : {}),
  });
  return summary.data[0] ?? {};
}

/** Options for profiling a dataset's columns through QETL. */
export type ProfileDatasetColumnsOptions = Readonly<{
  workspaceId: Workspace.Id;
  dataset: Readonly<{ id: Dataset.Id; name: string }>;
  columns: readonly ProfiledColumn[];
  /**
   * Read the values as stored, through the dataset's raw-values view,
   * rather than as its conversions show them.
   */
  readsRawValues?: boolean;
  /**
   * Stops before the summary or values query starts once aborted and is
   * forwarded to both `WorkspaceQuerySession.runQuery` calls. Returns `[]` if
   * aborted during the values read.
   */
  signal?: AbortSignal;
}>;

function _selectListedColumns(
  options: Readonly<{
    columns: readonly ProfiledColumn[];
    listedColumnIndexes: ReadonlySet<number>;
  }>,
): Array<{ index: number; name: string }> {
  return [...options.listedColumnIndexes].flatMap((index) => {
    const column = options.columns[index];
    return column ? [{ index, name: column.name }] : [];
  });
}

/**
 * Profiles one dataset's columns on this device through the QETL query
 * layer, so it works for any dataset the workspace can query, offline-only
 * ones included. Rows stay in DuckDB; only counts, ranges, and the values
 * of short columns come back. Used when a dictionary is learned from
 * datasets. With `readsRawValues`, a converted dataset is read as stored,
 * which is what matching it against dictionaries needs.
 */
export async function profileDatasetColumns(
  options: ProfileDatasetColumnsOptions,
): Promise<ColumnProfile.T[]> {
  const { workspaceId, dataset, columns, signal } = options;
  if (columns.length === 0 || signal?.aborted) {
    return [];
  }
  const relationName = options.readsRawValues
    ? getRawValuesViewName(dataset.id)
    : dataset.id;
  const summaryRow = await _readSummaryRow({
    workspaceId,
    dataset,
    columns,
    relationName,
    signal,
  });
  if (signal?.aborted) {
    return [];
  }
  const listedColumnIndexes = ColumnProfileSql.getListedColumnIndexes({
    columns,
    summaryRow,
  });
  const valueRows = await _readValueRows({
    workspaceId,
    dataset,
    listedColumns: _selectListedColumns({ columns, listedColumnIndexes }),
    relationName,
    signal,
  });
  if (signal?.aborted) {
    return [];
  }
  return ColumnProfileSql.makeColumnProfilesFromRows({
    dataset,
    columns,
    summaryRow,
    valueRows,
    listedColumnIndexes,
  });
}
