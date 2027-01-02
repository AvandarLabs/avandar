import { expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createDuckDbParquetMethods } from "@/clients/DuckDbClient/duckDbClientMethods";
import { runDuckDbRawQuery } from "@/clients/DuckDbClient/duckDbRawQuery/duckDbRawQuery";
import { Logger } from "@/utils/Logger";
import type { DuckDbClientOperations } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { AsyncDuckDBConnection } from "@duckdb/duckdb-wasm";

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
    const client: DuckDbClientOperations =
      createPartialDoubleForTest<DuckDbClientOperations>({
        connect: async () => {
          return connection;
        },
        closeConnection: vi.fn(),
        getDb: vi.fn(async () => {
          if (pause === "export readiness") {
            await gate.promise;
          }
          return db;
        }),
        ...createDuckDbParquetMethods(() => {
          return client;
        }),
        runRawQuery: vi.fn(),
        logger: Logger,
      });
    const query = runDuckDbRawQuery({
      client,
      queryString: "SELECT 1",
      options: { returnType: "parquet", signal: controller.signal },
    });
    await vi.waitFor(() => {
      expect(
        pause === "view creation" ? connection.query : client.getDb,
      ).toHaveBeenCalledOnce();
    });
    const denied = new Error("Reader access withdrawn");
    controller.abort(denied);
    gate.resolve();
    const [result] = await Promise.allSettled([query]);

    expect(client.runRawQuery).not.toHaveBeenCalled();
    expect(db.copyFileToBuffer).not.toHaveBeenCalled();
    expect(db.dropFile).not.toHaveBeenCalled();
    const view = connection.query.mock.calls[0]![0].split('"')[1];
    expect(connection.query).toHaveBeenLastCalledWith(
      `DROP VIEW IF EXISTS "${view}"`,
    );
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
  const runRawQuery = vi.fn(
    async (_sql: string, options: { signal?: AbortSignal }) => {
      await copying.promise;
      options.signal?.throwIfAborted();
    },
  );
  const client: DuckDbClientOperations =
    createPartialDoubleForTest<DuckDbClientOperations>({
      closeConnection: vi.fn(),
      getDb: async () => {
        return db;
      },
      ...createDuckDbParquetMethods(() => {
        return client;
      }),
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
  expect(result).toMatchObject({
    status: "rejected",
    reason: { name: "AbortError" },
  });
  expect(connection.cancelSent).not.toHaveBeenCalled();
  expect(db.copyFileToBuffer).not.toHaveBeenCalled();
  expect(db.dropFile).toHaveBeenCalledOnce();
  expect(connection.query).toHaveBeenLastCalledWith(
    expect.stringContaining("DROP VIEW IF EXISTS"),
  );
  expect(client.closeConnection).not.toHaveBeenCalled();
});

it("exports Parquet and drops its file without a cancellation signal", async () => {
  const connection = { query: vi.fn() };
  const db = {
    copyFileToBuffer: vi.fn().mockResolvedValue(new Uint8Array([1, 2])),
    dropFile: vi.fn(),
  };
  const client: DuckDbClientOperations =
    createPartialDoubleForTest<DuckDbClientOperations>({
      connect: async () => {
        return connection;
      },
      closeConnection: vi.fn(),
      getDb: async () => {
        return db;
      },
      ...createDuckDbParquetMethods(() => {
        return client;
      }),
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
  expect(db.dropFile).toHaveBeenCalledExactlyOnceWith(
    db.copyFileToBuffer.mock.calls[0]![0],
  );
  expect(client.closeConnection).toHaveBeenCalledExactlyOnceWith(connection);
});
