import * as duckdb from "@duckdb/duckdb-wasm";
import { buildManualDuckDbBundles } from "@/clients/DuckDbClient/duckDbManualBundles";
import { shouldLoadDuckDbExtension } from "@/clients/DuckDbClient/shouldLoadDuckDbExtension/shouldLoadDuckDbExtension";
import { FeatureFlag, isFlagEnabled } from "@/config/FeatureFlagConfig";
import type { DuckDbSpatialAvailabilityStore } from "@/clients/DuckDbClient/DuckDbSpatialAvailability/DuckDbSpatialAvailability";
import type { DuckDbNetworkExtension } from "@/clients/DuckDbClient/shouldLoadDuckDbExtension/shouldLoadDuckDbExtension";
import type { ILogger } from "@avandar/logger";

/** Lazily starts DuckDB-WASM and tracks the connections handed out. */
export type DuckDbConnectionManager = {
  /** Closes a connection and stops tracking it. */
  closeConnection: (conn: duckdb.AsyncDuckDBConnection) => Promise<void>;
  /** Opens a tracked connection to the shared database. */
  connect: () => Promise<duckdb.AsyncDuckDBConnection>;
  /** Returns the shared database, starting it on first use. */
  getDb: () => Promise<duckdb.AsyncDuckDB>;
  /**
   * Tracking open connections. This is useful for debugging if we ever need to
   * know if we forgot to close any connections.
   */
  openConnections: Set<duckdb.AsyncDuckDBConnection>;
  /**
   * Loads DuckDB Spatial if it is not loaded yet, and reports whether GIS
   * queries can run. Safe to call on every render: the fetch happens once.
   */
  ensureSpatial: () => Promise<boolean>;
  /**
   * Loads the `excel` extension `read_xlsx` needs, and reports whether it is
   * ready. Fetched once, but a failed fetch is tried again on the next call.
   */
  ensureExcel: () => Promise<boolean>;
  /**
   * Probes the shared database and resets it in place when DuckDB has been
   * invalidated. Returns `true` if a reset ran, or `false` if the database
   * has not started or is still healthy.
   */
  recoverDb: () => Promise<boolean>;
};

type DbRecoveryContext = {
  clearExtensions: () => void;
  logger: ILogger;
  openConnections: Set<duckdb.AsyncDuckDBConnection>;
  spatialAvailability: DuckDbSpatialAvailabilityStore;
};

type DbLifecycleOptions = DbRecoveryContext & {
  onBundleSelected: (hasPthreadWorker: boolean) => void;
};

function _formatDuckDbWorkerError(event: ErrorEvent): string {
  if (event.message) {
    return event.message;
  }
  if (event.error instanceof Error && event.error.message) {
    return event.error.message;
  }
  const details: string[] = [];
  if (event.filename) {
    details.push(`worker script: ${event.filename}`);
  }
  if (event.lineno > 0) {
    details.push(`line ${event.lineno}`);
  }
  if (event.colno > 0) {
    details.push(`column ${event.colno}`);
  }
  if (details.length > 0) {
    return `DuckDB worker failed to start (${details.join(", ")})`;
  }
  return "DuckDB worker failed to start";
}

/**
 * DuckDB-WASM clears pending requests on worker `error` without rejecting
 * `instantiate()`, which leaves dataset imports spinning forever.
 */
function _waitForDuckDbWorkerFailure(worker: Worker): Promise<never> {
  return new Promise((_resolve, reject) => {
    worker.addEventListener(
      "error",
      (event: ErrorEvent) => {
        reject(
          new Error(
            `${_formatDuckDbWorkerError(event)}. ` +
              "If this persists after a hard refresh, restart the dev server.",
          ),
        );
      },
      { once: true },
    );
    worker.addEventListener(
      "messageerror",
      () => {
        reject(
          new Error(
            "DuckDB worker failed to start (message deserialization error). " +
              "If this persists after a hard refresh, restart the dev server.",
          ),
        );
      },
      { once: true },
    );
  });
}

async function _disposeDuckDbInstance({
  db,
  worker,
}: {
  db: duckdb.AsyncDuckDB;
  worker: Worker;
}): Promise<void> {
  worker.terminate();
  await db.terminate().catch(() => {});
}

/**
 * Loads what every query needs, and nothing that only some do.
 *
 * `parquet` is unconditional because every dataset is parquet. Do not add
 * `spatial` or `excel` here: each is fetched from `extensions.duckdb.org` on
 * **every** fresh AsyncDuckDB init, since DuckDB-WASM cannot persist
 * extensions across page loads and the CDN sends no `cache-control`, so
 * loading them here costs every page load ~1.2s and ~6.2MB over the wire
 * (~23MB once decompressed) of third-party traffic for capabilities most
 * sessions never use, and puts that CDN in the critical path of opening any
 * dataset at all. They load through `ensureExtension` at the point of use:
 * see `ensureSpatial` and `ensureExcel`.
 */
async function _loadRequiredDuckDbExtensions(
  conn: duckdb.AsyncDuckDBConnection,
): Promise<void> {
  await conn.query("LOAD parquet;");
}

async function _initializeDuckDb(
  onBundleSelected: (hasPthreadWorker: boolean) => void,
): Promise<duckdb.AsyncDuckDB> {
  const bundle = await duckdb.selectBundle(buildManualDuckDbBundles());
  onBundleSelected(bundle.pthreadWorker != null);

  const worker = new Worker(bundle.mainWorker!);
  const duckDbLogger = new duckdb.ConsoleLogger();
  const db = new duckdb.AsyncDuckDB(duckDbLogger, worker);
  try {
    await Promise.race([
      db.instantiate(bundle.mainModule, bundle.pthreadWorker),
      _waitForDuckDbWorkerFailure(worker),
    ]);
  } catch (error) {
    await _disposeDuckDbInstance({ db, worker });
    throw error;
  }

  const conn = await db.connect();
  await _loadRequiredDuckDbExtensions(conn);
  await conn.close();

  return db;
}

async function _loadOptionalDuckDbExtension(
  options: Readonly<{
    getDb: () => Promise<duckdb.AsyncDuckDB>;
    hasPthreadWorker: () => boolean;
    logger: ILogger;
    name: DuckDbNetworkExtension;
  }>,
): Promise<boolean> {
  const db = await options.getDb();
  if (
    !shouldLoadDuckDbExtension({
      extensionName: options.name,
      isDisableDuckDbSpatialFlagEnabled: isFlagEnabled(
        FeatureFlag.DisableDuckDbSpatial,
      ),
      hasPthreadWorker: options.hasPthreadWorker(),
    })
  ) {
    return false;
  }
  const conn = await db.connect();
  try {
    await conn.query(`LOAD ${options.name};`);
    return true;
  } catch (error) {
    options.logger.warn(
      `DuckDB extension "${options.name}" failed to load (likely offline); ` +
        "queries that need it will fail.",
      { error },
    );
    return false;
  } finally {
    await conn.close();
  }
}

/**
 * Builds a memoized loader for optional extensions (once per page load).
 *
 * The promise is memoized rather than the boolean so concurrent callers
 * share a single fetch instead of racing four of them. A `spatial` failure is
 * memoized too: every map render asks for it, so retrying per call would
 * stall each one in turn. An `excel` failure is forgotten, because a person
 * asks for it by choosing a file and expects a second try to work.
 */
function _makeExtensionLoader(
  options: Readonly<{
    getDb: () => Promise<duckdb.AsyncDuckDB>;
    hasPthreadWorker: () => boolean;
    logger: ILogger;
  }>,
): {
  ensureExtension: (name: DuckDbNetworkExtension) => Promise<boolean>;
  clearExtensions: () => void;
} {
  const extensionPromises = new Map<DuckDbNetworkExtension, Promise<boolean>>();

  return {
    clearExtensions: () => {
      extensionPromises.clear();
    },
    ensureExtension: (name): Promise<boolean> => {
      const existing = extensionPromises.get(name);
      if (existing) {
        return existing;
      }
      const loading = _loadOptionalDuckDbExtension({ ...options, name });
      extensionPromises.set(name, loading);
      if (name === "excel") {
        const forget = () => {
          if (extensionPromises.get(name) === loading) {
            extensionPromises.delete(name);
          }
        };
        void loading.then((isLoaded) => {
          if (!isLoaded) {
            forget();
          }
        }, forget);
      }
      return loading;
    },
  };
}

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
  }>,
): Promise<void> {
  const { context, db } = options;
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
    await _loadRequiredDuckDbExtensions(conn);
  } finally {
    try {
      await conn.close();
    } catch {
      // Ignore close errors on the temporary recovery connection.
    }
  }
}

async function _runDbRecovery(
  options: Readonly<{
    activeDbPromise: Promise<duckdb.AsyncDuckDB>;
    context: Readonly<DbRecoveryContext>;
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
  await _resetInvalidatedDb({ context: options.context, db });
  return true;
}

function _createDbLifecycle(options: Readonly<DbLifecycleOptions>): {
  getDb: () => Promise<duckdb.AsyncDuckDB>;
  recoverDb: () => Promise<boolean>;
} {
  let dbPromise: Promise<duckdb.AsyncDuckDB> | undefined;
  let recoveryPromise: Promise<boolean> | undefined;

  const getDb = async (): Promise<duckdb.AsyncDuckDB> => {
    if (recoveryPromise) {
      await recoveryPromise.catch(() => {});
    }
    dbPromise ??= _initializeDuckDb(options.onBundleSelected).catch(
      (error: unknown) => {
        dbPromise = undefined;
        options.spatialAvailability.set("unavailable");
        throw error;
      },
    );
    return dbPromise;
  };

  const recoverDb = (): Promise<boolean> => {
    if (recoveryPromise) {
      return recoveryPromise;
    }
    if (!dbPromise) {
      return Promise.resolve(false);
    }
    const running = _runDbRecovery({
      activeDbPromise: dbPromise,
      context: options,
    }).finally(() => {
      if (recoveryPromise === running) {
        recoveryPromise = undefined;
      }
    });
    recoveryPromise = running;
    return running;
  };

  return { getDb, recoverDb };
}

/** Creates the lazily started DuckDB instance and its connection tracker. */
export function makeDuckDbConnectionManager(options: {
  logger: ILogger;
  spatialAvailability: DuckDbSpatialAvailabilityStore;
}): DuckDbConnectionManager {
  const { logger, spatialAvailability } = options;
  const openConnections = new Set<duckdb.AsyncDuckDBConnection>();
  let hasPthreadWorker = false;
  let clearExtensions = () => {};

  const { getDb, recoverDb } = _createDbLifecycle({
    clearExtensions: () => {
      clearExtensions();
    },
    logger,
    onBundleSelected: (selectedHasPthreadWorker) => {
      hasPthreadWorker = selectedHasPthreadWorker;
    },
    openConnections,
    spatialAvailability,
  });

  const extensions = _makeExtensionLoader({
    getDb,
    hasPthreadWorker: () => {
      return hasPthreadWorker;
    },
    logger,
  });
  clearExtensions = extensions.clearExtensions;

  return {
    ensureExcel: () => {
      return extensions.ensureExtension("excel");
    },
    ensureSpatial: async () => {
      const isAvailable = await extensions.ensureExtension("spatial");
      spatialAvailability.set(isAvailable ? "available" : "unavailable");
      return isAvailable;
    },
    closeConnection: async (conn) => {
      if (!openConnections.delete(conn)) {
        return;
      }
      await conn.close();
    },
    connect: async () => {
      const db = await getDb();
      const conn = await db.connect();
      openConnections.add(conn);
      return conn;
    },
    getDb,
    openConnections,
    recoverDb,
  };
}
