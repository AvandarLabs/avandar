import { MIMEType } from "@avandar/utils";
import { PostgresRelationId } from "$/connectors/postgres/PostgresRelationId/PostgresRelationId";
import { uuid } from "$/lib/uuid";
import { APIClient } from "@/clients/APIClient";
import { DuckDbDataTypeUtils } from "@/clients/DuckDbClient/DuckDbDataType";
import type { DatabaseConnection } from "$/models/connections/DatabaseConnection/DatabaseConnection";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { PostgresTableDataset } from "$/models/datasets/PostgresTableDataset/PostgresTableDataset";
import type { DuckDbColumnSchema } from "@/clients/DuckDbClient/DuckDbClient.types";
import type { PostgresTableDataSourceMetadata } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportForm.types";

type PreviewColumn = {
  columnName: string;
  dataType: DatasetColumn.T["dataType"];
};

function _toSyntheticCsvSniff({
  columns,
  tableName,
}: {
  columns: readonly PreviewColumn[];
  tableName: Dataset.Id;
}): PostgresTableDataSourceMetadata["datasetLoadResult"]["csvSniff"] {
  // Not a real sniff: types come directly from Postgres schema metadata.
  return {
    Delimiter: ",",
    Quote: '"',
    Escape: '"',
    NewLineDelimiter: "\n",
    Comment: "",
    SkipRows: 0,
    HasHeader: true,
    Columns: columns.map((column) => {
      return {
        name: column.columnName,
        type: DuckDbDataTypeUtils.fromDatasetColumnType(column.dataType),
      };
    }),
    DateFormat: null,
    TimestampFormat: null,
    UserArguments: "",
    Prompt: "",
    table_name: tableName,
  };
}

function _toDuckDbColumnSchemas(
  columns: readonly PreviewColumn[],
): DuckDbColumnSchema[] {
  return columns.map((column) => {
    return {
      column_name: column.columnName,
      column_type: DuckDbDataTypeUtils.fromDatasetColumnType(column.dataType),
      default: undefined,
      extra: null,
      key: null,
      null: "YES",
    };
  });
}

type BuildPostgresTableMetadataOptions = {
  connectionId: DatabaseConnection.Id;
  relationKind: PostgresTableDataset.RelationKind;
  schemaName: string;
  tableName: string;
  previewRows: Array<Record<string, unknown>>;
  columns: readonly PreviewColumn[];
};

function _buildPostgresTableMetadata(
  options: BuildPostgresTableMetadataOptions,
): PostgresTableDataSourceMetadata {
  const newDatasetId = uuid() as Dataset.Id;
  return {
    sourceType: "postgres_table",
    connectionId: options.connectionId,
    datasetLoadResult: {
      datasetId: newDatasetId,
      numRows: options.previewRows.length,
      type: "csv",
      id: uuid(),
      csvName: `${options.schemaName}.${options.tableName}.csv`,
      tableName: options.tableName,
      numRejectedRows: 0,
      errors: { rejectedScans: [], rejectedRows: [] },
      csvSniff: _toSyntheticCsvSniff({
        columns: options.columns,
        tableName: newDatasetId,
      }),
      schemaName: options.schemaName,
      relationKind: options.relationKind,
      previewRows: options.previewRows,
      columns: _toDuckDbColumnSchemas(options.columns),
      // No parquet yet at import time; acquire-time transcode writes it later.
      parquetData: new Blob([], { type: MIMEType.APPLICATION_PARQUET }),
    },
    parseOptions: { type: "postgres_table" },
  };
}

/**
 * Fetches one relation's preview rows and builds the `postgres_table`
 * data-source metadata `DatasetImportForm` renders, from the `connectors`
 * proxy's `preview` route.
 */
export async function previewPostgresRelation(
  params: Readonly<{
    connectionId: DatabaseConnection.Id;
    relationId: string;
    relationKind: PostgresTableDataset.RelationKind;
  }>,
): Promise<PostgresTableDataSourceMetadata> {
  const result = await APIClient.get({
    route:
      "connectors/:connectorType/connections/:connectionId/relations/:relationId/preview",
    pathParams: {
      connectorType: "postgres",
      connectionId: params.connectionId,
      // Not encoded here: the API client already encodes every path param.
      relationId: params.relationId,
    },
  });
  if ("error" in result) {
    throw Object.assign(new Error(result.error.message), {
      code: result.error.code,
    });
  }
  const split = PostgresRelationId.splitRelationId(params.relationId);
  if (!split) {
    throw new Error(`Unexpected relation id '${params.relationId}'`);
  }
  return _buildPostgresTableMetadata({
    connectionId: params.connectionId,
    relationKind: params.relationKind,
    schemaName: split.schemaName,
    tableName: split.tableName,
    previewRows: result.previewRows,
    columns: result.columns,
  });
}
