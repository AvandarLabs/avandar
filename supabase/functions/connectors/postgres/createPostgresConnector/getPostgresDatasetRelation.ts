import { prop } from "@avandar/utils";
import {
  ConnectorError,
  type ConnectorContext,
  type ConnectorDatasetRelation,
} from "@sbfn/connectors/Connector.ts";
import { PostgresRelationId } from "$/connectors/postgres/PostgresRelationId/PostgresRelationId.ts";

const DATASET_SOURCE_READ_ERROR = "Failed to read dataset source";
const LOCATION_SETTINGS_READ_ERROR =
  "Failed to read dataset location settings";
const DATASET_COLUMNS_READ_ERROR = "Failed to read dataset columns";

type DatasetScope = {
  supabaseAdminClient: ConnectorContext["supabaseAdminClient"];
  datasetId: string;
  workspaceId: string;
};

type StoredColumnRow = {
  id: string;
  original_name: string;
  dictionary_binding_id: string | null | undefined;
};

/**
 * Reads a Postgres dataset's saved source row, or `undefined` when none
 * exists. Fails closed with a safe `ConnectorError` if the lookup errors or
 * rejects.
 */
async function _readDatasetSource(
  options: Readonly<{
    supabaseAdminClient: ConnectorContext["supabaseAdminClient"];
    datasetId: string;
  }>,
): Promise<
  | {
      workspace_id: string;
      connection_id: string;
      schema_name: string;
      table_name: string;
    }
  | undefined
> {
  try {
    const { data: source, error: sourceError } =
      await options.supabaseAdminClient
        .from("datasets__postgres_table")
        .select("workspace_id, connection_id, schema_name, table_name")
        .eq("dataset_id", options.datasetId)
        .maybeSingle();
    if (!sourceError) {
      return source ?? undefined;
    }
  } catch {
    // Normalized into the fixed safe error below.
  }
  throw new ConnectorError("unknown", DATASET_SOURCE_READ_ERROR);
}

/**
 * Reads the three bound location output column IDs for a dataset, or an empty
 * set when the dataset has no location settings. Fails closed with a safe
 * `ConnectorError` if the settings query errors or rejects.
 */
async function _readLocationOutputColumnIds(
  options: Readonly<DatasetScope>,
): Promise<Set<string>> {
  const { supabaseAdminClient, datasetId, workspaceId } = options;
  try {
    const { data: binding, error: bindingError } = await supabaseAdminClient
      .from("datasets__geocoding_bindings")
      .select("latitude_column_id, longitude_column_id, match_column_id")
      .eq("dataset_id", datasetId)
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    if (!bindingError) {
      if (!binding) {
        return new Set();
      }
      const { latitude_column_id, longitude_column_id, match_column_id } =
        binding;
      if (latitude_column_id && longitude_column_id && match_column_id) {
        return new Set([
          latitude_column_id,
          longitude_column_id,
          match_column_id,
        ]);
      }
    }
  } catch {
    // Normalized into the fixed safe error below.
  }
  throw new ConnectorError("unknown", LOCATION_SETTINGS_READ_ERROR);
}

/**
 * Reads a dataset's catalog columns in stored `column_idx` order. Fails closed
 * with a safe `ConnectorError` if the lookup errors or rejects.
 */
async function _readStoredColumns(
  options: Readonly<DatasetScope>,
): Promise<StoredColumnRow[]> {
  try {
    const { data: columns, error: columnsError } =
      await options.supabaseAdminClient
        .from("dataset_columns")
        .select("id, original_name, dictionary_binding_id")
        .eq("dataset_id", options.datasetId)
        .eq("workspace_id", options.workspaceId)
        .order("column_idx");
    if (!columnsError && columns) {
      return columns;
    }
  } catch {
    // Normalized into the fixed safe error below.
  }
  throw new ConnectorError("unknown", DATASET_COLUMNS_READ_ERROR);
}

/**
 * Selects physical source column names in stored order, excluding bound
 * location outputs and nonphysical dictionary copies.
 */
function _getPhysicalColumnNames(
  options: Readonly<{
    columns: readonly StoredColumnRow[];
    locationOutputColumnIds: ReadonlySet<string>;
  }>,
): string[] {
  return options.columns
    .filter((column) => {
      return (
        (column.dictionary_binding_id === null ||
          column.dictionary_binding_id === undefined) &&
        !options.locationOutputColumnIds.has(column.id)
      );
    })
    .map(prop("original_name"));
}

/**
 * Reads, with the service-role client, the saved connection, relation, and
 * physical source column names a Postgres-backed dataset reads, in stored
 * order. Excludes bound location output columns and nonphysical dictionary
 * copies so remote queries project only physical source columns.
 *
 * @returns `undefined` when no Postgres-backed dataset has this id.
 */
export async function getPostgresDatasetRelation(
  options: Readonly<{
    supabaseAdminClient: ConnectorContext["supabaseAdminClient"];
    datasetId: string;
  }>,
): Promise<ConnectorDatasetRelation | undefined> {
  const { supabaseAdminClient, datasetId } = options;
  const source = await _readDatasetSource({ supabaseAdminClient, datasetId });
  if (!source) {
    return undefined;
  }

  const scope = {
    supabaseAdminClient,
    datasetId,
    workspaceId: source.workspace_id,
  };
  const locationOutputColumnIds = await _readLocationOutputColumnIds(scope);
  const columns = await _readStoredColumns(scope);

  return {
    workspaceId: source.workspace_id,
    connectionId: source.connection_id,
    relationId: PostgresRelationId.makeRelationId(
      source.schema_name,
      source.table_name,
    ),
    columnNames: _getPhysicalColumnNames({
      columns,
      locationOutputColumnIds,
    }),
  };
}
