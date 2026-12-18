import { expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { runDuckDbRawQuery } from "@/clients/DuckDbClient/duckDbRawQuery";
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
