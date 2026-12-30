import { expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DuckDbStatementErrors } from "./DuckDbStatementErrors";
import { runDuckDbRawQuery } from "@/clients/DuckDbClient/duckDbRawQuery/duckDbRawQuery";
import { Logger } from "@/utils/Logger";
import type { DuckDbClientOperations } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { AsyncDuckDBConnection } from "@duckdb/duckdb-wasm";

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

it("identifies an execution error only for the SQL that produced it", async () => {
  const cause = new Error("Binder Error: missing");
  const client = createPartialDoubleForTest<DuckDbClientOperations>({
    connect: async () => createPartialDoubleForTest<AsyncDuckDBConnection>({
      query: vi.fn().mockRejectedValue(cause),
    }),
    closeConnection: vi.fn(),
    logger: Logger,
  });
  const sql = "SELECT missing";
  await expect(runDuckDbRawQuery({ client, queryString: sql, options: {} })).rejects.toBe(cause);
  expect(DuckDbStatementErrors.getMessage(cause, sql)).toBe(cause.message);
  expect(DuckDbStatementErrors.getMessage(cause, "SELECT 1")).toBeUndefined();
  expect(DuckDbStatementErrors.getMessage(new Error("transport"), sql)).toBeUndefined();
});
