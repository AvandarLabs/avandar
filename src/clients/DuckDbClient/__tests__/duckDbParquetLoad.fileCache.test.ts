import { describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { loadParquetIntoDuckDb } from "@/clients/DuckDbClient/duckDbParquetLoad";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { DuckDbClientOperations } from "@/clients/DuckDbClient/duckDbClientOperations";

vi.mock("@/clients/DuckDbClient/duckDbFileRegistry", () => {
  return { registerCsvFile: vi.fn(), registerParquetFile: vi.fn() };
});

const TURN_OFF_SQL = "SET enable_external_file_cache = false";
const TURN_ON_SQL = "SET enable_external_file_cache = true";

/**
 * Loads a file on a connection that loses the answer to `failingSql`. Any
 * connection opened after it works, and sets the same cache on or off.
 */
async function _loadWithLostAnswer(failingSql: string): Promise<{
  isFileCacheOn: boolean;
  load: PromiseSettledResult<unknown>;
  closeConnection: ReturnType<typeof vi.fn>;
}> {
  let isFileCacheOn = true;
  const answer = async (sql: string) => {
    if (sql === TURN_OFF_SQL || sql === TURN_ON_SQL) {
      isFileCacheOn = sql === TURN_ON_SQL;
    }
  };
  const loadConnection = {
    query: async (sql: string) => {
      if (sql !== failingSql) {
        return await answer(sql);
      }
      // Turning it off can still take effect when the answer is lost.
      isFileCacheOn = false;
      throw new Error("connection lost");
    },
  };
  const closeConnection = vi.fn(async () => {});
  const client = createPartialDoubleForTest<DuckDbClientOperations>({
    connect: vi
      .fn()
      .mockResolvedValueOnce(loadConnection)
      .mockResolvedValue({ query: answer }),
    closeConnection,
    dropTableViewAndFile: vi.fn(async () => {}),
    getDb: vi.fn(async () => {
      return { dropFile: vi.fn(async () => {}) };
    }),
    runRawQuery: vi.fn(async () => {
      return { data: [{ count: 3n }] };
    }),
  });
  const [load] = await Promise.allSettled([
    loadParquetIntoDuckDb({
      client,
      datasetDuckDbLease: {} as DatasetDuckDbLease,
      tableName: "22222222-2222-4222-8222-222222222222",
      blob: new Blob(),
    }),
  ]);
  return { isFileCacheOn, load, closeConnection };
}

describe("DuckDB's file cache, one setting for every connection", () => {
  it("is on again after the load's connection fails to turn it on", async () => {
    const { closeConnection, isFileCacheOn, load } =
      await _loadWithLostAnswer(TURN_ON_SQL);

    expect(isFileCacheOn).toBe(true);
    expect(load.status).toBe("fulfilled");
    expect(closeConnection).toHaveBeenCalledTimes(2);
  });

  it("is on again after the load fails to turn it off", async () => {
    const { isFileCacheOn, load } = await _loadWithLostAnswer(TURN_OFF_SQL);

    expect(isFileCacheOn).toBe(true);
    expect(load.status).toBe("rejected");
  });
});
