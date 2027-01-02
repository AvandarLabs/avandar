import { describe, expect, it, vi } from "vitest";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { TRUSTED_INTERNAL_SQL } from "@/clients/DuckDbClient/duckDbClientOperations";
import { loadParquetIntoDuckDb } from "@/clients/DuckDbClient/duckDbParquetLoad";
import {
  SPINE_TABLE_NAME,
  createFakeClient,
} from "./duckDbParquetLoad.testFixtures";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";

describe("loadParquetIntoDuckDb", () => {
  // The loader reads back the view it just created. A concept spine's name is
  // no relation, so the fail-closed analyzer refuses that read unless it is
  // trusted internal SQL, and every non-empty concept query would fail.
  it("reads back the loaded view's schema and row count as trusted internal SQL", async () => {
    const { client, runRawQuery } = createFakeClient();

    const result = await loadParquetIntoDuckDb({
      client,
      datasetDuckDbLease: {} as DatasetDuckDbLease,
      tableName: SPINE_TABLE_NAME,
      blob: new Blob(),
    });

    const readBackCalls = runRawQuery.mock.calls.filter((call) => {
      const queryString = call[0] as string;
      return (
        queryString.startsWith("DESCRIBE") || queryString.includes("count(*)")
      );
    });
    expect(readBackCalls).toHaveLength(2);
    readBackCalls.forEach((call) => {
      expect(call[1]?.[TRUSTED_INTERNAL_SQL]).toBe(true);
      expect(call[1]?.params).toEqual({ tableName: SPINE_TABLE_NAME });
    });
    expect(result.numRows).toBe(3);
    expect(result.columns).toEqual([
      { column_name: "external_id", column_type: "VARCHAR" },
    ]);
  });

  it("drains the row count before retiring a cancelled Parquet view", async ({
    onTestFinished,
  }) => {
    const { client, runRawQuery } = createFakeClient();
    const controller = new AbortController();
    const reason = new Error("Grant revoked");
    const countStarted = Promise.withResolvers<void>();
    const finishCount = Promise.withResolvers<void>();
    const events: string[] = [];
    onTestFinished(() => {
      finishCount.resolve();
      DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(
        SPINE_TABLE_NAME,
      );
    });
    const run = runRawQuery.getMockImplementation()!;
    runRawQuery.mockImplementation(async (sql: string, options) => {
      if (sql.includes("count(*)")) {
        countStarted.resolve();
        await finishCount.promise;
        events.push("count finished");
      }
      if (sql.startsWith('DESCRIBE "$tableName$"')) {
        await countStarted.promise;
        controller.abort(reason);
      }
      return run(sql, options);
    });
    vi.mocked(client.dropTableViewAndFile).mockImplementation(async () => {
      if (controller.signal.aborted) {
        events.push("view retired");
      }
    });

    const loading = loadParquetIntoDuckDb({
      client,
      datasetDuckDbLease: {} as DatasetDuckDbLease,
      tableName: SPINE_TABLE_NAME,
      blob: new Blob(),
      signal: controller.signal,
    });
    const rejection = expect(loading).rejects.toBe(reason);
    await countStarted.promise;
    await new Promise<void>((resolve) => {
      return setTimeout(resolve, 0);
    });
    finishCount.resolve();
    await rejection;
    expect(events).toEqual(["count finished", "view retired"]);
  });

  it("uses configured physical replacements without inspecting Parquet headers", async () => {
    const { client, runRawQuery } = createFakeClient("amount");
    await loadParquetIntoDuckDb({
      client,
      datasetDuckDbLease: {} as DatasetDuckDbLease,
      tableName: "22222222-2222-4222-8222-222222222222",
      blob: new Blob(),
      columnReplacements: {
        raw_amount: { alias: "amount", dataType: "BIGINT" },
      },
    });

    const publicView = runRawQuery.mock.calls.find((call) => {
      return call[0].includes('CREATE VIEW IF NOT EXISTS "$tableName$"');
    });
    expect(publicView?.[1]?.params).toMatchObject({
      excludeClause: 'EXCLUDE ("raw_amount")',
      replaceClause: ', TRY_CAST("raw_amount" AS BIGINT) AS "amount"',
    });
    expect(
      runRawQuery.mock.calls.filter((call) => {
        return call[0].startsWith("DESCRIBE SELECT * FROM read_parquet");
      }),
    ).toEqual([]);
  });

  it("disables the external file cache ahead of Parquet header inspection", async () => {
    const { client, statements } = createFakeClient("amount");
    await loadParquetIntoDuckDb({
      client,
      datasetDuckDbLease: {} as DatasetDuckDbLease,
      tableName: "22222222-2222-4222-8222-222222222222",
      blob: new Blob(),
      filtersColumnReplacementsToFile: true,
      columnReplacements: { amount: { alias: "total", dataType: "BIGINT" } },
    });
    const disableIdx = statements.indexOf(
      "SET enable_external_file_cache = false",
    );
    const firstRead = statements.findIndex((sql) => {
      return sql.includes("read_parquet");
    });
    const enableIdx = statements.lastIndexOf(
      "SET enable_external_file_cache = true",
    );
    const lastView = statements.findLastIndex((sql) => {
      return sql.includes("CREATE VIEW");
    });
    expect(disableIdx).toBeGreaterThanOrEqual(0);
    expect(disableIdx).toBeLessThan(firstRead);
    expect(enableIdx).toBeGreaterThan(lastView);
  });

  it("re-enables the external file cache when view creation throws", async () => {
    const { client, runRawQuery, statements } = createFakeClient("amount");
    runRawQuery.mockImplementationOnce(async (sql: string) => {
      statements.push(sql);
      throw new Error("read failed");
    });
    await expect(
      loadParquetIntoDuckDb({
        client,
        datasetDuckDbLease: {} as DatasetDuckDbLease,
        tableName: "22222222-2222-4222-8222-222222222222",
        blob: new Blob(),
        filtersColumnReplacementsToFile: true,
        columnReplacements: { amount: { alias: "total", dataType: "BIGINT" } },
      }),
    ).rejects.toThrow("read failed");
    expect(statements).toContain("SET enable_external_file_cache = false");
    expect(statements).toContain("SET enable_external_file_cache = true");
  });
});

await vi.hoisted(async () => {
  await import("./duckDbParquetLoad.testFixtures");
});
