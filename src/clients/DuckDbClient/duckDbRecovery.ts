import type { DuckDbSpatialAvailabilityStore } from "@/clients/DuckDbClient/DuckDbSpatialAvailability/DuckDbSpatialAvailability";
import type { ILogger } from "@avandar/logger";
import type * as duckdb from "@duckdb/duckdb-wasm";

/** Dependencies needed to reset an invalidated DuckDB instance in place. */
export type DbRecoveryContext = {
  clearExtensions: () => void;
  logger: ILogger;
  openConnections: Set<duckdb.AsyncDuckDBConnection>;
  spatialAvailability: DuckDbSpatialAvailabilityStore;
};

async function _isDbHealthy(db: duckdb.AsyncDuckDB): Promise<boolean> {
  let probe: duckdb.AsyncDuckDBConnection | undefined;
  try {
    probe = await db.connect();
    await probe.query("SELECT 1");
    return true;
  } catch {
    return false;
  } finally {
    try {
      await probe?.close();
    } catch {
      // Ignore close errors on an invalidated probe connection.
    }
  }
}

async function _resetInvalidatedDb(
  options: Readonly<{
    context: Readonly<DbRecoveryContext>;
    db: duckdb.AsyncDuckDB;
    loadRequiredExtensions: (
      conn: duckdb.AsyncDuckDBConnection,
    ) => Promise<void>;
  }>,
): Promise<void> {
  const { context, db, loadRequiredExtensions } = options;
  const { clearExtensions, logger, openConnections, spatialAvailability } =
    context;
  logger.warn(
    "DuckDB instance was invalidated; resetting in place and reloading parquet.",
  );
  openConnections.clear();
  clearExtensions();
  if (spatialAvailability.getSnapshot() === "available") {
    spatialAvailability.set("loading");
  }
  await db.reset();
  const conn = await db.connect();
  try {
    await loadRequiredExtensions(conn);
  } finally {
    try {
      await conn.close();
    } catch {
      // Ignore close errors on the temporary recovery connection.
    }
  }
}

/** Probes the active DuckDB instance and resets it in place if invalidated. */
export async function runDuckDbRecovery(
  options: Readonly<{
    activeDbPromise: Promise<duckdb.AsyncDuckDB>;
    context: Readonly<DbRecoveryContext>;
    loadRequiredExtensions: (
      conn: duckdb.AsyncDuckDBConnection,
    ) => Promise<void>;
  }>,
): Promise<boolean> {
  let db: duckdb.AsyncDuckDB;
  try {
    db = await options.activeDbPromise;
  } catch {
    return false;
  }
  if (await _isDbHealthy(db)) {
    return false;
  }
  await _resetInvalidatedDb({
    context: options.context,
    db,
    loadRequiredExtensions: options.loadRequiredExtensions,
  });
  return true;
}
