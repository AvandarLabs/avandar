import { quoteSqlLiteral } from "@avandar/utils/sql";
import { TRUSTED_INTERNAL_SQL } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { DuckDbClientOperations } from "@/clients/DuckDbClient/duckDbClientOperations";
import type * as duckdb from "@duckdb/duckdb-wasm";

/**
 * Reads the physical column headers of a registered Parquet file on an active
 * load connection using trusted `DESCRIBE SELECT * FROM read_parquet(...)`.
 *
 * Used by `loadParquetIntoDuckDb` and `createJoinedParquetViews` after Parquet
 * registration so column replacements and location joins validate against the
 * file's actual headers before any ENUM scan or view statement runs.
 */
export async function readStoredHeaders(
  options: Readonly<{
    client: Pick<DuckDbClientOperations, "runRawQuery">;
    conn: duckdb.AsyncDuckDBConnection;
    tableName: string;
    datasetDuckDbLease: DatasetDuckDbLease;
  }>,
): Promise<string[]> {
  const quotedTableName = quoteSqlLiteral(options.tableName);
  const { data } = await options.client.runRawQuery<{ column_name: string }>(
    `DESCRIBE SELECT * FROM read_parquet(${quotedTableName})`,
    {
      conn: options.conn,
      datasetDuckDbLease: options.datasetDuckDbLease,
      [TRUSTED_INTERNAL_SQL]: true,
    },
  );
  return data.map((row) => {
    return row.column_name;
  });
}
