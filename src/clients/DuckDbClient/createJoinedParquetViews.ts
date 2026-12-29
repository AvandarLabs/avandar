import { quoteSqlIdentifier, quoteSqlLiteral } from "@avandar/utils/sql";
import { TRUSTED_INTERNAL_SQL } from "@/clients/DuckDbClient/duckDbClientOperations";
import {
  getLocationLookupTableName,
  getRowNumberedViewName,
} from "@/clients/DuckDbClient/duckDbSqlText";
import { replaceLocationLookup } from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import { LocationJoinSql } from "@/clients/DuckDbClient/LocationJoinSql/LocationJoinSql";
import type {
  DuckDbLoadParquetOptions,
  DuckDbLocationJoin,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { LocationLookupLoadContext } from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";

type ProjectionClauses = Readonly<{
  excludeClause: string;
  replaceClause: string;
}>;

/** Inputs for `createJoinedParquetViews`. */
export type CreateJoinedParquetViewsOptions = LocationLookupLoadContext & {
  columnReplacements: DuckDbLoadParquetOptions["columnReplacements"];
  locationJoin: DuckDbLocationJoin;
  onViewCreated: () => void;
  projectionClauses: ProjectionClauses;
};

type CreateJoinedViewOptions = LocationLookupLoadContext & {
  disableExternalFileCache?: boolean;
  joinedSelectSql: string;
  viewName: string;
};

type BuildJoinedViewPairOptions = LocationLookupLoadContext & {
  locationJoin: DuckDbLocationJoin;
  onViewCreated: () => void;
  projectionClauses: ProjectionClauses;
  reservedNames: readonly string[];
};

async function _readStoredColumnNames(
  context: Readonly<LocationLookupLoadContext>,
): Promise<string[]> {
  const { data } = await context.client.runRawQuery<{ column_name: string }>(
    `DESCRIBE SELECT * FROM read_parquet(${quoteSqlLiteral(context.tableName)})`,
    {
      conn: context.conn,
      datasetDuckDbLease: context.datasetDuckDbLease,
      [TRUSTED_INTERNAL_SQL]: true,
    },
  );
  return data.map((row) => {
    return row.column_name;
  });
}

function _buildReservedColumnNames(
  options: Readonly<{
    storedColumnNames: readonly string[];
    columnReplacements: DuckDbLoadParquetOptions["columnReplacements"];
  }>,
): string[] {
  const replacementNames = Object.values(
    options.columnReplacements ?? {},
  ).flatMap((replacement) => {
    const names: string[] = [];
    if (replacement.alias !== undefined) {
      names.push(replacement.alias);
    }
    if (replacement.valueMapping?.keepsOriginalAs !== undefined) {
      names.push(replacement.valueMapping.keepsOriginalAs);
    }
    return names;
  });
  return [...options.storedColumnNames, ...replacementNames];
}

async function _createJoinedView(
  options: Readonly<CreateJoinedViewOptions>,
): Promise<void> {
  const createSql = `CREATE VIEW IF NOT EXISTS ${quoteSqlIdentifier(options.viewName)} AS\n${options.joinedSelectSql}`;
  const runCreate = async (): Promise<void> => {
    await options.client.runRawQuery(createSql, {
      conn: options.conn,
      datasetDuckDbLease: options.datasetDuckDbLease,
      [TRUSTED_INTERNAL_SQL]: true,
    });
  };
  if (!options.disableExternalFileCache) {
    await runCreate();
    return;
  }
  await options.conn.query("SET enable_external_file_cache = false");
  try {
    await runCreate();
  } finally {
    await options.conn.query("SET enable_external_file_cache = true");
  }
}

async function _createJoinedViewPair(
  options: Readonly<BuildJoinedViewPairOptions>,
): Promise<void> {
  const { locationJoin, onViewCreated, projectionClauses, reservedNames } =
    options;
  const lookupTableName = getLocationLookupTableName(options.tableName);
  const quotedParquet = quoteSqlLiteral(options.tableName);
  await _createJoinedView({
    client: options.client,
    conn: options.conn,
    datasetDuckDbLease: options.datasetDuckDbLease,
    tableName: options.tableName,
    viewName: options.tableName,
    joinedSelectSql: LocationJoinSql.buildJoinedSelect({
      sourceSql: `read_parquet(${quotedParquet})`,
      projectionClauses,
      lookupTableName,
      locationJoin,
      reservedNames,
    }),
    disableExternalFileCache: true,
  });
  onViewCreated();
  await _createJoinedView({
    client: options.client,
    conn: options.conn,
    datasetDuckDbLease: options.datasetDuckDbLease,
    tableName: options.tableName,
    viewName: getRowNumberedViewName(options.tableName),
    joinedSelectSql: LocationJoinSql.buildJoinedSelect({
      sourceSql: `read_parquet(${quotedParquet}, file_row_number = true)`,
      projectionClauses,
      lookupTableName,
      locationJoin,
      reservedNames,
    }),
  });
}

/**
 * Replaces a dataset's private found-location lookup table on the active load
 * connection and creates its joined public and row-numbered views.
 *
 * Called by `loadParquetIntoDuckDb` after old dependent views have been
 * dropped and before the unjoined raw-values view is created.
 */
export async function createJoinedParquetViews(
  options: Readonly<CreateJoinedParquetViewsOptions>,
): Promise<void> {
  const context: LocationLookupLoadContext = {
    client: options.client,
    conn: options.conn,
    datasetDuckDbLease: options.datasetDuckDbLease,
    tableName: options.tableName,
  };
  const storedColumnNames = await _readStoredColumnNames(context);
  await replaceLocationLookup({
    ...context,
    locationJoin: options.locationJoin,
  });
  await _createJoinedViewPair({
    ...context,
    locationJoin: options.locationJoin,
    onViewCreated: options.onViewCreated,
    projectionClauses: options.projectionClauses,
    reservedNames: _buildReservedColumnNames({
      storedColumnNames,
      columnReplacements: options.columnReplacements,
    }),
  });
}
