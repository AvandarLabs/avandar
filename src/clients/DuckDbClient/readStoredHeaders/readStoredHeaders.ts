import { quoteSqlLiteral } from "@avandar/utils/sql";
import {
  SANITIZE_RAW_QUERY_ERRORS,
  TRUSTED_INTERNAL_SQL,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbClientOperations,
  RawQueryOptions,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type * as duckdb from "@duckdb/duckdb-wasm";

/** Options for reading physical Parquet headers on an active connection. */
export type ReadStoredHeadersOptions = Readonly<{
  client: Pick<DuckDbClientOperations, "runRawQuery">;
  conn: duckdb.AsyncDuckDBConnection;
  tableName: string;
  datasetDuckDbLease: DatasetDuckDbLease;
  sanitizeErrors?: boolean;
}>;

/**
 * Reads the physical column headers of a registered Parquet file on an active
 * load connection using trusted `DESCRIBE SELECT * FROM read_parquet(...)`.
 *
 * Used by `loadParquetIntoDuckDb`, `createJoinedParquetViews`, and
 * `collectAddressChains` after Parquet registration so column replacements,
 * location joins, and address collection validate against the file's actual
 * headers before any ENUM scan, view statement, or address scan runs.
 */
export async function readStoredHeaders(
  options: ReadStoredHeadersOptions,
): Promise<string[]> {
  const quotedTableName = quoteSqlLiteral(options.tableName);
  const rawQueryOptions: RawQueryOptions & { returnType?: "js" } =
    options.sanitizeErrors === true
      ? {
          conn: options.conn,
          datasetDuckDbLease: options.datasetDuckDbLease,
          [TRUSTED_INTERNAL_SQL]: true,
          [SANITIZE_RAW_QUERY_ERRORS]: true,
        }
      : {
          conn: options.conn,
          datasetDuckDbLease: options.datasetDuckDbLease,
          [TRUSTED_INTERNAL_SQL]: true,
        };
  const { data } = await options.client.runRawQuery<{ column_name: string }>(
    `DESCRIBE SELECT * FROM read_parquet(${quotedTableName})`,
    rawQueryOptions,
  );
  return data.map((row) => {
    return row.column_name;
  });
}
