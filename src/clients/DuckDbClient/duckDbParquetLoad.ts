import { promiseMapSequential } from "@avandar/utils";
import { quoteSqlIdentifier } from "@avandar/utils/sql";
import { uuid } from "$/lib/uuid";
import { createJoinedParquetViews } from "@/clients/DuckDbClient/createJoinedParquetViews";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import {
  PRESERVE_LOCATION_LOOKUP_FOR_RELOAD,
  TRUSTED_INTERNAL_SQL,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import { registerParquetFile } from "@/clients/DuckDbClient/duckDbFileRegistry";
import {
  getKeptEnumValuesQueries,
  getParquetProjectionClauses,
  getRawValuesViewName,
  getRowNumberedViewName,
} from "@/clients/DuckDbClient/duckDbSqlText";
import { getLoadedDuckDbTableShape } from "@/clients/DuckDbClient/duckDbTableIntrospection";
import {
  dropTrackedLocationLookup,
  hasTrackedLocationLookup,
} from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { DuckDbLoadParquetResult } from "@/clients/DuckDbClient/DuckDbClient.types";
import type {
  DuckDbClientOperations,
  DuckDbLoadParquetOptions,
  DuckDbLocationJoin,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { LocationLookupLoadContext } from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import type * as duckdb from "@duckdb/duckdb-wasm";

export { replaceLocationLookup } from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";

/** What every statement of one load runs with. */
type ViewLoadContext = Readonly<LocationLookupLoadContext>;

/** A view's `EXCLUDE` and replacement clauses. */
type ProjectionClauses = Readonly<{
  excludeClause: string;
  replaceClause: string;
}>;

type LoadParquetInput = DuckDbLoadParquetOptions & {
  client: DuckDbClientOperations;
  datasetDuckDbLease: DatasetDuckDbLease;
};

type PopulateRelationViewsOptions = LocationLookupLoadContext & {
  columnReplacements: DuckDbLoadParquetOptions["columnReplacements"];
  locationJoin?: DuckDbLocationJoin;
  onViewCreated: () => void;
};

async function _createParquetView(
  options: ViewLoadContext & ProjectionClauses,
): Promise<void> {
  await options.conn.query("SET enable_external_file_cache = false");
  try {
    await options.client.runRawQuery(
      `CREATE VIEW IF NOT EXISTS "$tableName$" AS
    SELECT * $excludeClause$ $replaceClause$
    FROM read_parquet("$tableName$")`,
      {
        conn: options.conn,
        datasetDuckDbLease: options.datasetDuckDbLease,
        [TRUSTED_INTERNAL_SQL]: true,
        params: {
          tableName: options.tableName,
          replaceClause: options.replaceClause,
          excludeClause: options.excludeClause,
        },
      },
    );
  } finally {
    await options.conn.query("SET enable_external_file_cache = true");
  }
}

async function _createAuxiliaryView(
  options: ViewLoadContext &
    ProjectionClauses &
    Readonly<{ viewName: string; readParquetOptions: string }>,
): Promise<void> {
  await options.client.runRawQuery(
    `CREATE VIEW IF NOT EXISTS "$viewName$" AS
    SELECT * $excludeClause$ $replaceClause$
    FROM read_parquet("$tableName$"$readParquetOptions$)`,
    {
      conn: options.conn,
      datasetDuckDbLease: options.datasetDuckDbLease,
      [TRUSTED_INTERNAL_SQL]: true,
      params: {
        viewName: options.viewName,
        tableName: options.tableName,
        readParquetOptions: options.readParquetOptions,
        replaceClause: options.replaceClause,
        excludeClause: options.excludeClause,
      },
    },
  );
}

async function _dropAuxiliaryView(
  options: ViewLoadContext & Readonly<{ viewName: string }>,
): Promise<void> {
  await options.client.runRawQuery(`DROP VIEW IF EXISTS "$viewName$"`, {
    conn: options.conn,
    datasetDuckDbLease: options.datasetDuckDbLease,
    [TRUSTED_INTERNAL_SQL]: true,
    params: { viewName: options.viewName },
  });
}

async function _createRawValuesView(
  options: ViewLoadContext &
    Readonly<{
      columnReplacements: DuckDbLoadParquetOptions["columnReplacements"];
    }>,
): Promise<void> {
  const { columnReplacements, ...context } = options;
  await _createAuxiliaryView({
    ...context,
    ...getParquetProjectionClauses(columnReplacements, {
      omitsValueMappings: true,
    }),
    viewName: getRawValuesViewName(context.tableName),
    readParquetOptions: "",
  });
}

async function _readKeptEnumValues(
  options: ViewLoadContext &
    Readonly<{
      columnReplacements: DuckDbLoadParquetOptions["columnReplacements"];
    }>,
): Promise<Record<string, string[]>> {
  const queries = getKeptEnumValuesQueries({
    columnReplacements: options.columnReplacements,
    relationSql: `read_parquet(${quoteSqlIdentifier(options.tableName)})`,
  });
  const entries = await promiseMapSequential(queries, async (query) => {
    const { data } = await options.client.runRawQuery<{ kept_value: string }>(
      query.sql,
      {
        conn: options.conn,
        datasetDuckDbLease: options.datasetDuckDbLease,
        [TRUSTED_INTERNAL_SQL]: true,
      },
    );
    return [
      query.columnName,
      data.map((row) => {
        return String(row.kept_value);
      }),
    ] as const;
  });
  return Object.fromEntries(entries);
}

async function _dropPartialViews(context: ViewLoadContext): Promise<void> {
  const viewNames = [
    context.tableName,
    getRowNumberedViewName(context.tableName),
    getRawValuesViewName(context.tableName),
  ];
  await promiseMapSequential(viewNames, async (viewName) => {
    try {
      await context.client.runRawQuery(
        `DROP VIEW IF EXISTS ${quoteSqlIdentifier(viewName)}`,
        {
          conn: context.conn,
          datasetDuckDbLease: context.datasetDuckDbLease,
          [TRUSTED_INTERNAL_SQL]: true,
        },
      );
    } catch {
      // Best-effort cleanup so a failed load never masks its own error.
    }
  });
}

async function _createUnjoinedRelationViews(
  options: ViewLoadContext &
    Readonly<{
      columnReplacements: DuckDbLoadParquetOptions["columnReplacements"];
      onViewCreated: () => void;
    }>,
): Promise<void> {
  const { columnReplacements, onViewCreated, ...context } = options;
  const keptValuesByColumn = await _readKeptEnumValues({
    ...context,
    columnReplacements,
  });
  const projectionClauses = getParquetProjectionClauses(columnReplacements, {
    keptValuesByColumn,
  });
  await _createParquetView({ ...context, ...projectionClauses });
  onViewCreated();
  const rowsViewName = getRowNumberedViewName(context.tableName);
  await _dropAuxiliaryView({ ...context, viewName: rowsViewName });
  await _createAuxiliaryView({
    ...context,
    ...projectionClauses,
    viewName: rowsViewName,
    readParquetOptions: ", file_row_number = true",
  });
  await _dropAuxiliaryView({
    ...context,
    viewName: getRawValuesViewName(context.tableName),
  });
  await _createRawValuesView({ ...context, columnReplacements });
}

async function _createJoinedRelationViews(
  options: ViewLoadContext &
    Readonly<{
      columnReplacements: DuckDbLoadParquetOptions["columnReplacements"];
      locationJoin: DuckDbLocationJoin;
      onViewCreated: () => void;
    }>,
): Promise<void> {
  const { columnReplacements, locationJoin, onViewCreated, ...context } =
    options;
  const keptValuesByColumn = await _readKeptEnumValues({
    ...context,
    columnReplacements,
  });
  const projectionClauses = getParquetProjectionClauses(columnReplacements, {
    keptValuesByColumn,
  });
  await _dropAuxiliaryView({
    ...context,
    viewName: getRowNumberedViewName(context.tableName),
  });
  await _dropAuxiliaryView({
    ...context,
    viewName: getRawValuesViewName(context.tableName),
  });
  await createJoinedParquetViews({
    ...context,
    columnReplacements,
    locationJoin,
    onViewCreated,
    projectionClauses,
  });
  await _createRawValuesView({ ...context, columnReplacements });
}

async function _prepareParquetSource(
  options: Readonly<LoadParquetInput>,
): Promise<void> {
  const dropOptions =
    options.locationJoin === undefined
      ? {
          tableOrViewName: options.tableName,
          datasetDuckDbLease: options.datasetDuckDbLease,
        }
      : {
          tableOrViewName: options.tableName,
          datasetDuckDbLease: options.datasetDuckDbLease,
          [PRESERVE_LOCATION_LOOKUP_FOR_RELOAD]: true as const,
        };
  await options.client.dropTableViewAndFile(dropOptions);
  const db = await options.client.getDb();
  await registerParquetFile({
    db,
    tableName: options.tableName,
    blob: options.blob,
  });
}

async function _populateRelationViews(
  options: Readonly<PopulateRelationViewsOptions>,
): Promise<void> {
  if (options.locationJoin !== undefined) {
    await _createJoinedRelationViews({
      ...options,
      locationJoin: options.locationJoin,
    });
    return;
  }
  if (hasTrackedLocationLookup(options.tableName)) {
    await dropTrackedLocationLookup(options);
  }
  await _createUnjoinedRelationViews(options);
}

async function _getParquetLoadResult(
  options: Readonly<{
    client: DuckDbClientOperations;
    tableName: string;
    datasetDuckDbLease: DatasetDuckDbLease;
  }>,
): Promise<DuckDbLoadParquetResult> {
  DatasetDuckDbCoordinator.markDatasetDuckDbTableValidForWorkspace(
    options.tableName,
  );
  const { columns, rowCount } = await getLoadedDuckDbTableShape(options);
  return {
    name: options.tableName,
    columns,
    id: uuid(),
    numRows: rowCount,
  };
}

type CleanupFailedParquetLoadOptions = {
  client: DuckDbClientOperations;
  conn: duckdb.AsyncDuckDBConnection | undefined;
  datasetDuckDbLease: DatasetDuckDbLease;
  hasCreatedAnyView: boolean;
  tableName: string;
};

async function _cleanupFailedParquetLoad(
  options: Readonly<CleanupFailedParquetLoadOptions>,
): Promise<void> {
  if (options.conn !== undefined && options.hasCreatedAnyView) {
    await _dropPartialViews({
      client: options.client,
      conn: options.conn,
      datasetDuckDbLease: options.datasetDuckDbLease,
      tableName: options.tableName,
    });
  }
  DatasetDuckDbCoordinator.markDatasetDuckDbTableInvalid(options.tableName);
}

/**
 * Registers a parquet blob and exposes it as the dataset's bare DuckDB view,
 * plus its `ava_rows_` and `ava_raw_` views, joining found locations when
 * `locationJoin` is provided.
 *
 * The caller must already hold the dataset's DuckDB lease.
 */
export async function loadParquetIntoDuckDb(
  options: Readonly<LoadParquetInput>,
): Promise<DuckDbLoadParquetResult> {
  const { client, tableName, columnReplacements, locationJoin } = options;
  let conn: duckdb.AsyncDuckDBConnection | undefined;
  let hasCreatedAnyView = false;
  try {
    await _prepareParquetSource(options);
    conn = await client.connect();
    await _populateRelationViews({
      client,
      conn,
      datasetDuckDbLease: options.datasetDuckDbLease,
      tableName,
      columnReplacements,
      locationJoin,
      onViewCreated: () => {
        hasCreatedAnyView = true;
      },
    });
    return await _getParquetLoadResult({
      client,
      tableName,
      datasetDuckDbLease: options.datasetDuckDbLease,
    });
  } catch (error) {
    await _cleanupFailedParquetLoad({
      client,
      conn,
      datasetDuckDbLease: options.datasetDuckDbLease,
      hasCreatedAnyView,
      tableName,
    });
    throw error;
  } finally {
    if (conn !== undefined) {
      await client.closeConnection(conn);
    }
  }
}
