import { rmSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import {
  createDuckDB,
  NODE_RUNTIME,
  VoidLogger,
} from "@duckdb/duckdb-wasm/blocking";
import { tableFromIPC } from "apache-arrow";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { runDuckDbRawQuery } from "@/clients/DuckDbClient/duckDbRawQuery/duckDbRawQuery";
import type {
  DuckDbClientOperations,
  DuckDbRunRawQuery,
  RawQueryOptions,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { ILogger } from "@avandar/logger";
import type * as duckdb from "@duckdb/duckdb-wasm";
import type { DuckDBBindings } from "@duckdb/duckdb-wasm/blocking";
import type * as arrow from "apache-arrow";

/** The engine the browser app ships, running in Node. */
export type DuckDbWasm = {
  /** Client operations that run on the engine through `runDuckDbRawQuery`. */
  client: DuckDbClientOperations;
  /** Runs SQL directly and returns its rows. */
  query: (sql: string) => Array<Record<string, unknown>>;
  /** The files registered with the engine and not dropped yet. */
  registeredFiles: ReadonlySet<string>;
};

const NODE_REQUIRE = createRequire(import.meta.url);
const WASM_DIST = dirname(NODE_REQUIRE.resolve("@duckdb/duckdb-wasm"));
const CJS_ARROW = NODE_REQUIRE("apache-arrow") as typeof arrow;

function _getBundle(platform: "eh" | "mvp") {
  return {
    mainModule: join(WASM_DIST, `duckdb-${platform}.wasm`),
    mainWorker: join(WASM_DIST, `duckdb-node-${platform}.worker.cjs`),
  };
}

/** Gives the engine's file functions the promises they return in a browser. */
function _makeAsyncDb({
  db,
  registeredFiles,
}: {
  db: DuckDBBindings;
  registeredFiles: Set<string>;
}): duckdb.AsyncDuckDB {
  return createPartialDoubleForTest<duckdb.AsyncDuckDB>({
    registerFileBuffer: async (name: string, bytes: Uint8Array) => {
      db.registerFileBuffer(name, bytes);
      registeredFiles.add(name);
    },
    copyFileToBuffer: async (name: string) => {
      return db.copyFileToBuffer(name);
    },
    dropFile: async (name: string) => {
      try {
        db.dropFile(name);
        registeredFiles.delete(name);
      } finally {
        // Node writes COPY to disk. A browser keeps it in engine memory.
        rmSync(name, { force: true });
      }
    },
  });
}

function _makeAsyncConnection(
  db: DuckDBBindings,
): duckdb.AsyncDuckDBConnection {
  const connection = db.connect();
  return createPartialDoubleForTest<duckdb.AsyncDuckDBConnection>({
    query: async (sql: string) => {
      return connection.query(sql);
    },
    send: async (sql: string) => {
      const reader = await connection.send(sql);
      // Convert CJS Arrow batches from the blocking bundle to ESM batches.
      return {
        readAll: async () => {
          const batches = reader.readAll();
          if (batches.length === 0) {
            return [];
          }
          return tableFromIPC(
            CJS_ARROW.tableToIPC(new CJS_ARROW.Table(batches)),
          ).batches;
        },
      };
    },
    cancelSent: async () => {
      return connection.cancelSent();
    },
    close: async () => {
      connection.close();
    },
  });
}

async function _startEngine(): Promise<DuckDBBindings> {
  const db = await createDuckDB(
    { mvp: _getBundle("mvp"), eh: _getBundle("eh") },
    new VoidLogger(),
    NODE_RUNTIME,
  );
  await db.instantiate(() => {});
  db.open({});
  return db;
}

function _isEngineHealthy(db: DuckDBBindings): boolean {
  let probe: ReturnType<DuckDBBindings["connect"]> | undefined;
  try {
    probe = db.connect();
    probe.query("SELECT 1");
    return true;
  } catch {
    return false;
  } finally {
    try {
      probe?.close();
    } catch {
      // Ignore close errors on an invalidated probe connection.
    }
  }
}

function _makeWasmLifecycle({
  db,
  openConnections,
  getMain,
  resetMain,
}: {
  db: DuckDBBindings;
  openConnections: Set<duckdb.AsyncDuckDBConnection>;
  getMain: () => ReturnType<DuckDBBindings["connect"]>;
  resetMain: () => void;
}): Pick<DuckDbClientOperations, "ensureExcel" | "recoverDb"> {
  let isExcelLoaded = true;
  return {
    ensureExcel: async () => {
      if (!isExcelLoaded) {
        getMain().query("LOAD excel;");
        isExcelLoaded = true;
      }
      return true;
    },
    recoverDb: async () => {
      if (_isEngineHealthy(db)) {
        return false;
      }
      openConnections.clear();
      db.reset();
      resetMain();
      getMain().query("LOAD parquet;");
      isExcelLoaded = false;
      return true;
    },
  };
}

function _makeWasmClient({
  db,
  asyncDb,
  getMain,
  resetMain,
}: {
  db: DuckDBBindings;
  asyncDb: duckdb.AsyncDuckDB;
  getMain: () => ReturnType<DuckDBBindings["connect"]>;
  resetMain: () => void;
}): DuckDbClientOperations {
  const openConnections = new Set<duckdb.AsyncDuckDBConnection>();
  const client = createPartialDoubleForTest<DuckDbClientOperations>({
    ..._makeWasmLifecycle({ db, openConnections, getMain, resetMain }),
    connect: async () => {
      const connection = _makeAsyncConnection(db);
      openConnections.add(connection);
      return connection;
    },
    closeConnection: async (connection: duckdb.AsyncDuckDBConnection) => {
      if (openConnections.delete(connection)) {
        await connection.close();
      }
    },
    getDb: async () => {
      return asyncDb;
    },
    logger: createPartialDoubleForTest<ILogger>({
      error: () => {},
      log: () => {},
      warn: () => {},
    }),
    runRawQuery: (async (
      queryString: string,
      options: RawQueryOptions = {},
    ) => {
      return runDuckDbRawQuery({ client, queryString, options });
    }) as DuckDbRunRawQuery,
  });
  return client;
}

/**
 * Starts DuckDB-WASM in Node, with the `excel` extension loaded, for tests
 * that must run on the engine version the browser uses rather than on the
 * newer `@duckdb/node-api`. Starting takes a few seconds, so share one engine
 * across a test file with `beforeAll`.
 */
export async function startDuckDbWasm(): Promise<DuckDbWasm> {
  const db = await _startEngine();
  let main = db.connect();
  main.query("INSTALL excel; LOAD excel;");

  const registeredFiles = new Set<string>();
  const asyncDb = _makeAsyncDb({ db, registeredFiles });
  const client = _makeWasmClient({
    db,
    asyncDb,
    getMain: () => {
      return main;
    },
    resetMain: () => {
      main = db.connect();
    },
  });
  return {
    client,
    registeredFiles,
    query: (sql) => {
      return main
        .query(sql)
        .toArray()
        .map((row) => {
          return row.toJSON();
        });
    },
  };
}
