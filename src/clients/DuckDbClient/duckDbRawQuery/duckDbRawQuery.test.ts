import { AsyncDuckDBConnection, VoidLogger } from "@duckdb/duckdb-wasm";
import { tableFromArrays, tableToIPC } from "apache-arrow";
import { expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createDuckDbParquetMethods } from "@/clients/DuckDbClient/duckDbClientMethods";
import { runDuckDbRawQuery } from "@/clients/DuckDbClient/duckDbRawQuery/duckDbRawQuery";
import { Logger } from "@/utils/Logger";
import { DuckDbStatementErrors } from "./DuckDbStatementErrors";
import type { DuckDbClientOperations } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { AsyncDuckDB } from "@duckdb/duckdb-wasm";

it("closes a connection that opens after its query was cancelled", async () => {
  const connectionOpened = Promise.withResolvers<AsyncDuckDBConnection>();
  const controller = new AbortController();
  const closeConnection = vi.fn();
  const client: DuckDbClientOperations = {
    connect: vi.fn(() => {
      return connectionOpened.promise;
    }),
    closeConnection,
    logger: Logger,
    ensureExcel: vi.fn(),
    dropTableViewAndFile: vi.fn(),
    exportTableAsParquet: vi.fn(),
    getDb: vi.fn(),
    getTableRowCount: vi.fn(),
    getTableSchema: vi.fn(),
    loadParquet: vi.fn(),
    runRawQuery: vi.fn(),
    runStructuredQuery: vi.fn(),
  };
  const query = runDuckDbRawQuery({
    client,
    queryString: "SELECT 1",
    options: { signal: controller.signal },
  });
  await vi.waitFor(() => {
    expect(client.connect).toHaveBeenCalled();
  });
  const connection = { query: vi.fn() };

  controller.abort();
  connectionOpened.resolve(
    createPartialDoubleForTest<AsyncDuckDBConnection>(connection),
  );

  await expect(query).rejects.toMatchObject({ name: "AbortError" });
  expect(closeConnection).toHaveBeenCalledExactlyOnceWith(connection);
  expect(connection.query).not.toHaveBeenCalled();
});

it("cancels a pending SQL query before releasing its connection", async () => {
  const controller = new AbortController();
  const pending = Promise.withResolvers<never>();
  const cancellation = Promise.withResolvers<boolean>();
  const connection = {
    query: vi.fn(() => {
      return pending.promise;
    }),
    send: vi.fn(() => {
      return pending.promise;
    }),
    cancelSent: vi.fn(async () => {
      pending.reject(new Error("query was canceled"));
      return cancellation.promise;
    }),
  };
  const closeConnection = vi.fn();
  const client = createPartialDoubleForTest<DuckDbClientOperations>({
    connect: async () => {
      return createPartialDoubleForTest<AsyncDuckDBConnection>(connection);
    },
    closeConnection,
    logger: Logger,
  });
  const query = runDuckDbRawQuery({
    client,
    queryString: "SELECT 1",
    options: { signal: controller.signal },
  });
  const outcome = query.catch((error: unknown) => {
    return error;
  });
  await vi.waitFor(() => {
    return expect(
      connection.send.mock.calls.length + connection.query.mock.calls.length,
    ).toBe(1);
  });
  controller.abort();
  try {
    // Let the rejected query reach cleanup while cancelSent is still pending.
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
    expect(connection.send).toHaveBeenCalledWith("SELECT 1");
    expect(connection.cancelSent).toHaveBeenCalledOnce();
    expect(connection.query).not.toHaveBeenCalled();
    expect(closeConnection).not.toHaveBeenCalled();
  } finally {
    cancellation.resolve(true);
    pending.reject(new Error("query was canceled"));
    await outcome;
  }
  expect(await outcome).toMatchObject({ name: "AbortError" });
  expect(closeConnection).toHaveBeenCalledOnce();
});

it.each(["view creation", "export readiness"] as const)(
  "skips Parquet COPY when cancelled during %s and releases the temporary view",
  async (pause) => {
    const gate = Promise.withResolvers<void>();
    const controller = new AbortController();
    const connection = {
      query: vi.fn(async (sql: string) => {
        if (pause === "view creation" && sql.startsWith("CREATE TEMP VIEW")) {
          await gate.promise;
        }
      }),
      cancelSent: vi.fn().mockResolvedValue(true),
    };
    const db = {
      copyFileToBuffer: vi.fn().mockResolvedValue(new Uint8Array()),
      dropFile: vi.fn(),
    };
    const client: DuckDbClientOperations = createPartialDoubleForTest<DuckDbClientOperations>({
      connect: async () => connection,
      closeConnection: vi.fn(),
      getDb: vi.fn(async () => {
        if (pause === "export readiness") {
          await gate.promise;
        }
        return db;
      }),
      ...createDuckDbParquetMethods(() => client),
      runRawQuery: vi.fn(),
      logger: Logger,
    });
    const query = runDuckDbRawQuery({
      client,
      queryString: "SELECT 1",
      options: { returnType: "parquet", signal: controller.signal },
    });
    await vi.waitFor(() => {
      expect(pause === "view creation" ? connection.query : client.getDb).toHaveBeenCalledOnce();
    });
    const denied = new Error("Reader access withdrawn");
    controller.abort(denied);
    gate.resolve();
    const [result] = await Promise.allSettled([query]);

    expect(client.runRawQuery).not.toHaveBeenCalled();
    expect(db.copyFileToBuffer).not.toHaveBeenCalled();
    expect(db.dropFile).not.toHaveBeenCalled();
    const view = connection.query.mock.calls[0]![0].split('"')[1];
    expect(connection.query).toHaveBeenLastCalledWith(`DROP VIEW IF EXISTS "${view}"`);
    expect(client.closeConnection).toHaveBeenCalledExactlyOnceWith(connection);
    expect(result).toMatchObject({ status: "rejected", reason: denied });
  },
);

it("passes cancellation to Parquet COPY and cleans up a cancelled export", async () => {
  const controller = new AbortController();
  const copying = Promise.withResolvers<void>();
  const connection = {
    query: vi.fn(),
    cancelSent: vi.fn().mockResolvedValue(true),
  };
  const db = {
    copyFileToBuffer: vi.fn().mockResolvedValue(new Uint8Array()),
    dropFile: vi.fn(),
  };
  const runRawQuery = vi.fn(async (_sql: string, options: { signal?: AbortSignal }) => {
    await copying.promise;
    options.signal?.throwIfAborted();
  });
  const client: DuckDbClientOperations = createPartialDoubleForTest<DuckDbClientOperations>({
    closeConnection: vi.fn(),
    getDb: async () => db,
    ...createDuckDbParquetMethods(() => client),
    runRawQuery,
    logger: Logger,
  });
  const query = runDuckDbRawQuery({
    client,
    queryString: "SELECT 1",
    options: {
      returnType: "parquet",
      signal: controller.signal,
      conn: createPartialDoubleForTest<AsyncDuckDBConnection>(connection),
    },
  });
  await vi.waitFor(() => {
    expect(runRawQuery).toHaveBeenCalledOnce();
  });
  controller.abort();
  copying.resolve();
  const [result] = await Promise.allSettled([query]);
  expect(runRawQuery.mock.calls[0]![1].signal).toBe(controller.signal);
  expect(result).toMatchObject({ status: "rejected", reason: { name: "AbortError" } });
  expect(connection.cancelSent).not.toHaveBeenCalled();
  expect(db.copyFileToBuffer).not.toHaveBeenCalled();
  expect(db.dropFile).toHaveBeenCalledOnce();
  expect(connection.query).toHaveBeenLastCalledWith(expect.stringContaining("DROP VIEW IF EXISTS"));
  expect(client.closeConnection).not.toHaveBeenCalled();
});

it("exports Parquet and drops its file without a cancellation signal", async () => {
  const connection = { query: vi.fn() };
  const db = {
    copyFileToBuffer: vi.fn().mockResolvedValue(new Uint8Array([1, 2])),
    dropFile: vi.fn(),
  };
  const client: DuckDbClientOperations = createPartialDoubleForTest<DuckDbClientOperations>({
    connect: async () => connection,
    closeConnection: vi.fn(),
    getDb: async () => db,
    ...createDuckDbParquetMethods(() => client),
    runRawQuery: vi.fn(),
    logger: Logger,
  });
  const result = await runDuckDbRawQuery({
    client,
    queryString: "SELECT 1",
    options: { returnType: "parquet" },
  });
  expect(result).toMatchObject({ size: 2 });
  expect(client.runRawQuery).toHaveBeenCalledExactlyOnceWith(
    expect.stringContaining("COPY"),
    expect.objectContaining({ conn: connection }),
  );
  expect(db.dropFile).toHaveBeenCalledExactlyOnceWith(db.copyFileToBuffer.mock.calls[0]![0]);
  expect(client.closeConnection).toHaveBeenCalledExactlyOnceWith(connection);
});

it("identifies a native statement diagnostic only for its exact SQL", async () => {
  const cause = new Error(
    JSON.stringify({
      exception_type: "Binder",
      exception_message: "missing",
    }),
  );
  const runQuery = vi
    .fn()
    .mockResolvedValueOnce(tableToIPC(tableFromArrays({}), "file"))
    .mockRejectedValueOnce(cause);
  const connection = new AsyncDuckDBConnection(
    createPartialDoubleForTest<AsyncDuckDB>({
      runQuery,
      logger: new VoidLogger(),
    }),
    17,
  );
  const client = createPartialDoubleForTest<DuckDbClientOperations>({
    connect: async () => {
      return connection;
    },
    closeConnection: vi.fn(),
    logger: Logger,
  });
  const sql = "SELECT missing";
  await expect(
    runDuckDbRawQuery({
      client,
      queryString: sql,
      options: { includeStatementDiagnostics: true },
    }),
  ).rejects.toBe(cause);
  expect(DuckDbStatementErrors.getMessage(cause, sql)).toBe(
    "Binder Error: missing",
  );
  expect(DuckDbStatementErrors.getMessage(cause, "SELECT 1")).toBeUndefined();
  expect(DuckDbStatementErrors.getMessage(cause, `${sql} `)).toBeUndefined();
  expect(
    DuckDbStatementErrors.getMessage(new Error("transport"), sql),
  ).toBeUndefined();
  expect(runQuery.mock.calls).toEqual([
    [17, "SET errors_as_json = true"],
    [17, sql],
  ]);
  expect(client.closeConnection).toHaveBeenCalledExactlyOnceWith(connection);
});

it.each([
  ["transport", new Error("Binder Error: worker transport failed")],
  [
    "native-looking transport envelope",
    new TypeError(
      JSON.stringify({
        exception_type: "Binder",
        exception_message: "private worker details",
      }),
    ),
  ],
  ["malformed native envelope", new Error('{"exception_type":"Binder"}')],
  [
    "native IO",
    new Error(
      JSON.stringify({
        exception_type: "IO",
        exception_message: "private transport details",
      }),
    ),
  ],
  ["Arrow decode", new TextEncoder().encode("ARROW1 broken IPC footer ARROW1")],
] as const)(
  "does not identify a %s failure as a statement diagnostic",
  async (_kind, outcome) => {
    const runQuery = vi.fn(async (_connectionId: number, sql: string) => {
      if (sql === "SET errors_as_json = true") {
        return tableToIPC(tableFromArrays({}), "file");
      }
      if (outcome instanceof Error) {
        throw outcome;
      }
      return outcome;
    });
    const connection = new AsyncDuckDBConnection(
      createPartialDoubleForTest<AsyncDuckDB>({
        runQuery,
        logger: new VoidLogger(),
      }),
      17,
    );
    const client = createPartialDoubleForTest<DuckDbClientOperations>({
      connect: async () => {
        return connection;
      },
      closeConnection: vi.fn(),
      logger: Logger,
    });
    const error = await runDuckDbRawQuery({
      client,
      queryString: "SELECT missing",
      options: { includeStatementDiagnostics: true },
    }).catch((cause: unknown) => {
      return cause;
    });
    expect(error).toBeInstanceOf(Error);
    if (outcome instanceof Error) {
      expect(error).toBe(outcome);
    }
    expect(
      DuckDbStatementErrors.getMessage(error, "SELECT missing"),
    ).toBeUndefined();
    expect(client.closeConnection).toHaveBeenCalledExactlyOnceWith(connection);
  },
);

it("does not expose an error from configuring native diagnostics", async () => {
  const cause = new Error(
    JSON.stringify({
      exception_type: "Catalog",
      exception_message: "private setting",
    }),
  );
  const runQuery = vi.fn().mockRejectedValue(cause);
  const connection = new AsyncDuckDBConnection(
    createPartialDoubleForTest<AsyncDuckDB>({
      runQuery,
      logger: new VoidLogger(),
    }),
    17,
  );
  const client = createPartialDoubleForTest<DuckDbClientOperations>({
    connect: async () => {
      return connection;
    },
    closeConnection: vi.fn(),
    logger: Logger,
  });
  await expect(
    runDuckDbRawQuery({
      client,
      queryString: "SELECT missing",
      options: { includeStatementDiagnostics: true },
    }),
  ).rejects.toBe(cause);
  expect(
    DuckDbStatementErrors.getMessage(cause, "SELECT missing"),
  ).toBeUndefined();
  expect(runQuery.mock.calls).toEqual([[17, "SET errors_as_json = true"]]);
});

it.each([false, true])(
  "keeps GROUP BY ALL results with statement diagnostics set to %s",
  async (includeStatementDiagnostics) => {
    const sql = "SELECT 'county' AS county, count(*) AS n GROUP BY ALL";
    const runQuery = vi.fn(async (_connectionId: number, text: string) => {
      return tableToIPC(
        tableFromArrays(text === sql ? { county: ["county"], n: [1] } : {}),
        "file",
      );
    });
    const connection = new AsyncDuckDBConnection(
      createPartialDoubleForTest<AsyncDuckDB>({
        runQuery,
        logger: new VoidLogger(),
      }),
      17,
    );
    const client = createPartialDoubleForTest<DuckDbClientOperations>({
      connect: async () => {
        return connection;
      },
      closeConnection: vi.fn(),
      logger: Logger,
    });
    await expect(
      runDuckDbRawQuery({
        client,
        queryString: sql,
        options: { includeStatementDiagnostics },
      }),
    ).resolves.toMatchObject({
      data: [{ county: "county", n: 1 }],
      numRows: 1,
    });
    expect(runQuery.mock.calls).toEqual(
      includeStatementDiagnostics
        ? [
            [17, "SET errors_as_json = true"],
            [17, sql],
          ]
        : [[17, sql]],
    );
  },
);

it.each(["default", "borrowed"] as const)(
  "leaves %s connection errors unchanged without granting diagnostic provenance",
  async (kind) => {
    const cause = new Error("Binder Error: missing");
    const runQuery = vi.fn().mockRejectedValue(cause);
    const connection = new AsyncDuckDBConnection(
      createPartialDoubleForTest<AsyncDuckDB>({
        runQuery,
        logger: new VoidLogger(),
      }),
      17,
    );
    const client = createPartialDoubleForTest<DuckDbClientOperations>({
      connect: async () => {
        return connection;
      },
      closeConnection: vi.fn(),
      logger: Logger,
    });
    await expect(
      runDuckDbRawQuery({
        client,
        queryString: "SELECT missing",
        options:
          kind === "borrowed"
            ? { conn: connection, includeStatementDiagnostics: true }
            : {},
      }),
    ).rejects.toBe(cause);
    expect(
      DuckDbStatementErrors.getMessage(cause, "SELECT missing"),
    ).toBeUndefined();
    expect(runQuery.mock.calls).toEqual([[17, "SELECT missing"]]);
    expect(client.closeConnection).toHaveBeenCalledTimes(
      kind === "borrowed" ? 0 : 1,
    );
  },
);
