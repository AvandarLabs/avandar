import { uuid } from "$/lib/uuid";
import { createJoinedParquetViews } from "@/clients/DuckDbClient/createJoinedParquetViews";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { PRESERVE_LOCATION_LOOKUP_FOR_RELOAD } from "@/clients/DuckDbClient/duckDbClientOperations";
import { registerParquetFile } from "@/clients/DuckDbClient/duckDbFileRegistry";
import {
  getParquetProjectionClauses,
  getRawValuesViewName,
  getRowNumberedViewName,
} from "@/clients/DuckDbClient/duckDbSqlText";
import { getLoadedDuckDbTableShape } from "@/clients/DuckDbClient/duckDbTableIntrospection";
import {
  dropTrackedLocationLookup,
  hasTrackedLocationLookup,
} from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import { ParquetLoadContext } from "@/clients/DuckDbClient/ParquetLoadContext/ParquetLoadContext";
import {
  createAuxiliaryParquetView,
  createParquetView,
  createRawValuesParquetView,
  dropAuxiliaryParquetView,
  dropPartialParquetViews,
  hasMissingRequiredHeaders,
  narrowColumnReplacementsToHeaders,
  readKeptEnumValuesForParquet,
} from "@/clients/DuckDbClient/parquetViewHelpers";
import { readStoredHeaders } from "@/clients/DuckDbClient/readStoredHeaders/readStoredHeaders";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbLoadParquetResult,
  DuckDbLocationLoadStatus,
} from "@/clients/DuckDbClient/DuckDbClient.types";
import type {
  DuckDbClientOperations,
  DuckDbLoadParquetOptions,
  DuckDbLocationJoin,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { LocationLookupLoadContext } from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import type { ParquetViewLoadContext } from "@/clients/DuckDbClient/parquetViewHelpers";
import type * as duckdb from "@duckdb/duckdb-wasm";

export { replaceLocationLookup } from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";

type LoadParquetInput = DuckDbLoadParquetOptions & {
  client: DuckDbClientOperations;
  datasetDuckDbLease: DatasetDuckDbLease;
};

type PopulateRelationViewsOptions = LocationLookupLoadContext & {
  columnReplacements: DuckDbLoadParquetOptions["columnReplacements"];
  locationJoin?: DuckDbLocationJoin;
  onViewCreated: () => void;
};

type CreateJoinedRelationViewsOptions = LocationLookupLoadContext & {
  columnReplacements: DuckDbLoadParquetOptions["columnReplacements"];
  locationJoin: DuckDbLocationJoin;
  onViewCreated: () => void;
  storedHeaders: readonly string[];
};

type CleanupFailedParquetLoadOptions = {
  client: DuckDbClientOperations;
  conn: duckdb.AsyncDuckDBConnection | undefined;
  datasetDuckDbLease: DatasetDuckDbLease;
  hasCreatedAnyView: boolean;
  tableName: string;
};

type FileCacheOptions = {
  client: DuckDbClientOperations;
  conn: duckdb.AsyncDuckDBConnection;
};

async function _createUnjoinedRelationViews(
  options: ParquetViewLoadContext &
    Readonly<{
      columnReplacements: DuckDbLoadParquetOptions["columnReplacements"];
      onViewCreated: () => void;
    }>,
): Promise<void> {
  const { columnReplacements, onViewCreated, ...context } = options;
  const keptValuesByColumn = await readKeptEnumValuesForParquet({
    ...context,
    columnReplacements,
  });
  const projectionClauses = getParquetProjectionClauses(columnReplacements, {
    keptValuesByColumn,
  });
  await createParquetView({ ...context, ...projectionClauses });
  onViewCreated();
  const rowsViewName = getRowNumberedViewName(context.tableName);
  await dropAuxiliaryParquetView({ ...context, viewName: rowsViewName });
  await createAuxiliaryParquetView({
    ...context,
    ...projectionClauses,
    viewName: rowsViewName,
    readParquetOptions: ", file_row_number = true",
  });
  await dropAuxiliaryParquetView({
    ...context,
    viewName: getRawValuesViewName(context.tableName),
  });
  await createRawValuesParquetView({ ...context, columnReplacements });
}

async function _createJoinedRelationViews(
  options: Readonly<CreateJoinedRelationViewsOptions>,
): Promise<void> {
  const {
    columnReplacements,
    locationJoin,
    onViewCreated,
    storedHeaders,
    ...context
  } = options;
  const keptValuesByColumn = await readKeptEnumValuesForParquet({
    ...context,
    columnReplacements,
  });
  const projectionClauses = getParquetProjectionClauses(columnReplacements, {
    keptValuesByColumn,
  });
  await dropAuxiliaryParquetView({
    ...context,
    viewName: getRowNumberedViewName(context.tableName),
  });
  await dropAuxiliaryParquetView({
    ...context,
    viewName: getRawValuesViewName(context.tableName),
  });
  await createJoinedParquetViews({
    ...context,
    columnReplacements,
    locationJoin,
    onViewCreated,
    projectionClauses,
    storedColumnNames: storedHeaders,
  });
  await createRawValuesParquetView({ ...context, columnReplacements });
}

async function _createFallbackUnjoinedViews(
  options: ParquetViewLoadContext &
    Readonly<{
      columnReplacements: DuckDbLoadParquetOptions["columnReplacements"];
      onViewCreated: () => void;
    }>,
): Promise<DuckDbLocationLoadStatus> {
  options.client.logger?.warn(
    "Skipping dataset location join due to missing physical input columns",
    { tableName: options.tableName, status: "missing-inputs" },
  );
  if (hasTrackedLocationLookup(options.tableName)) {
    await dropTrackedLocationLookup(options);
  }
  await _createUnjoinedRelationViews(options);
  return "missing-inputs";
}

/**
 * Turns DuckDB's file cache on. The setting belongs to the whole database, so
 * when the load's own connection fails to set it, a new one is asked. Left
 * off, every later query would read its files again.
 */
async function _turnOnFileCache(
  options: Readonly<FileCacheOptions>,
): Promise<void> {
  const { client, conn } = options;
  const turnOnSql = "SET enable_external_file_cache = true";
  try {
    await conn.query(turnOnSql);
  } catch {
    const newConn = await client.connect();
    try {
      await newConn.query(turnOnSql);
    } finally {
      await client.closeConnection(newConn);
    }
  }
}

/**
 * Makes DuckDB forget the file bytes it kept, which turning its cache off
 * does. It keeps them by file name, and a browser gives every registered file
 * the same date, so a replaced file would be read with the old file's bytes.
 * Called before anything reads the file this load registered.
 */
async function _forgetCachedFileBytes(
  options: Readonly<FileCacheOptions>,
): Promise<void> {
  try {
    await options.conn.query("SET enable_external_file_cache = false");
  } finally {
    await _turnOnFileCache(options);
  }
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

async function _populateUnjoinedViews(
  options: Readonly<PopulateRelationViewsOptions>,
): Promise<undefined> {
  if (hasTrackedLocationLookup(options.tableName)) {
    await dropTrackedLocationLookup(options);
  }
  await _createUnjoinedRelationViews(options);
  return undefined;
}

async function _populateWithStoredHeaders(
  options: Readonly<
    PopulateRelationViewsOptions & {
      requiredLocationInputColumns: readonly string[] | undefined;
      storedHeaders: readonly string[];
    }
  >,
): Promise<DuckDbLocationLoadStatus | undefined> {
  const narrowedReplacements = narrowColumnReplacementsToHeaders({
    columnReplacements: options.columnReplacements,
    storedHeaders: options.storedHeaders,
  });
  if (options.locationJoin === undefined) {
    return await _populateUnjoinedViews({
      ...options,
      columnReplacements: narrowedReplacements,
    });
  }
  if (
    hasMissingRequiredHeaders({
      requiredHeaders: options.requiredLocationInputColumns,
      storedHeaders: options.storedHeaders,
    })
  ) {
    return await _createFallbackUnjoinedViews({
      ...options,
      columnReplacements: narrowedReplacements,
    });
  }
  await _createJoinedRelationViews({
    ...options,
    columnReplacements: narrowedReplacements,
    locationJoin: options.locationJoin,
    storedHeaders: options.storedHeaders,
  });
  return "joined";
}

async function _populateRelationViews(
  options: Readonly<PopulateRelationViewsOptions>,
): Promise<DuckDbLocationLoadStatus | undefined> {
  const loadContext = ParquetLoadContext.get({
    datasetDuckDbLease: options.datasetDuckDbLease,
    tableName: options.tableName,
  });
  const shouldReadHeaders =
    options.locationJoin !== undefined ||
    loadContext?.checkStoredHeaders === true;
  if (!shouldReadHeaders) {
    return await _populateUnjoinedViews(options);
  }
  const storedHeaders = await readStoredHeaders({
    client: options.client,
    conn: options.conn,
    tableName: options.tableName,
    datasetDuckDbLease: options.datasetDuckDbLease,
  });
  return await _populateWithStoredHeaders({
    ...options,
    requiredLocationInputColumns: loadContext?.requiredLocationInputColumns,
    storedHeaders,
  });
}

async function _getParquetLoadResult(
  options: Readonly<{
    client: DuckDbClientOperations;
    tableName: string;
    datasetDuckDbLease: DatasetDuckDbLease;
    locationLoadStatus: DuckDbLocationLoadStatus | undefined;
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
    ...(options.locationLoadStatus === undefined
      ? {}
      : { locationLoadStatus: options.locationLoadStatus }),
  };
}

async function _cleanupFailedParquetLoad(
  options: Readonly<CleanupFailedParquetLoadOptions>,
): Promise<void> {
  if (options.conn !== undefined && options.hasCreatedAnyView) {
    await dropPartialParquetViews({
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
 * `locationJoin` is provided and physical stored inputs are present.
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
    await _forgetCachedFileBytes({ client, conn });
    const locationLoadStatus = await _populateRelationViews({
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
      locationLoadStatus,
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
