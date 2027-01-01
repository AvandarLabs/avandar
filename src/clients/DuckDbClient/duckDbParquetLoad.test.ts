import { describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { registerParquetFile } from "@/clients/DuckDbClient/duckDbFileRegistry";
import { TRUSTED_INTERNAL_SQL } from "@/clients/DuckDbClient/duckDbClientOperations";
import { loadParquetIntoDuckDb } from "@/clients/DuckDbClient/duckDbParquetLoad";
import type { ColumnConversion } from "$/models/dataDictionaries/ColumnConversion/ColumnConversion";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { DuckDbClientOperations } from "@/clients/DuckDbClient/duckDbClientOperations";

vi.mock("@/clients/DuckDbClient/duckDbFileRegistry", () => {
  return { registerParquetFile: vi.fn(async () => {}) };
});

/** A concept spine's table name, which resolves to no relation. */
const SPINE_TABLE_NAME =
  "concept_d6dddc05-d87a-4ee5-9395-ea3ff9ad1227__individuals";

function _createFakeClient(fileColumnName = "SES"): {
  client: DuckDbClientOperations;
  runRawQuery: ReturnType<typeof vi.fn>;
  statements: string[];
} {
  const statements: string[] = [];
  const runRawQuery = vi.fn(async (queryString: string) => {
    statements.push(queryString);
    if (queryString.startsWith("SELECT DISTINCT kept_value")) {
      return { data: [{ kept_value: "7" }] };
    }
    if (queryString.startsWith("DESCRIBE SELECT * FROM read_parquet")) {
      return {
        data: [{ column_name: fileColumnName, column_type: "VARCHAR" }],
      };
    }
    return {
      data: queryString.startsWith("DESCRIBE")
        ? [{ column_name: "external_id", column_type: "VARCHAR" }]
        : [{ count: 3n }],
    };
  });
  const client = createPartialDoubleForTest<DuckDbClientOperations>({
    connect: vi.fn(async () => {
      return {
        query: vi.fn(async (sql: string) => {
          statements.push(sql);
        }),
      };
    }),
    closeConnection: vi.fn(async () => {}),
    dropTableViewAndFile: vi.fn(async () => {}),
    getDb: vi.fn(async () => {
      return {};
    }),
    runRawQuery,
  });
  return { client, runRawQuery, statements };
}

describe("loadParquetIntoDuckDb", () => {
  // The loader reads back the view it just created. A concept spine's name is
  // no relation, so the fail-closed analyzer refuses that read unless it is
  // trusted internal SQL, and every non-empty concept query would fail.
  it("reads back the loaded view's schema and row count as trusted internal SQL", async () => {
    const { client, runRawQuery } = _createFakeClient();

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

  it("drains the row count before retiring a cancelled Parquet view", async ({ onTestFinished }) => {
    const { client, runRawQuery } = _createFakeClient();
    const controller = new AbortController();
    const reason = new Error("Grant revoked");
    const countStarted = Promise.withResolvers<void>();
    const finishCount = Promise.withResolvers<void>();
    const events: string[] = [];
    onTestFinished(() => {
      finishCount.resolve();
      DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(SPINE_TABLE_NAME);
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
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    finishCount.resolve();
    await rejection;
    expect(events).toEqual(["count finished", "view retired"]);
  });

  it("uses configured physical replacements without inspecting Parquet headers", async () => {
    const { client, runRawQuery } = _createFakeClient("amount");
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
    const { client, statements } = _createFakeClient("amount");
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
    const { client, runRawQuery, statements } = _createFakeClient("amount");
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

  describe("a dataset with an ordered conversion", () => {
    const DATASET_ID = "22222222-2222-4222-8222-222222222222";
    const SES_CONVERSION: ColumnConversion.T = {
      datasetColumnId: "col-ses",
      direction: "decode",
      pairs: [
        { code: "1", label: "Low", acceptedSpellings: [], isMissing: false },
        { code: "2", label: "High", acceptedSpellings: [], isMissing: false },
      ],
      isOrdered: true,
      overrides: [],
      keepsOriginalAs: undefined,
      outputDataType: "varchar",
      inputDataType: undefined,
    };

    it.for(["registration", "interrupted registration", "header", "view setup", "count", "control"] as const)(
      "guards every statement of a reader load after %s",
      async (pause, { onTestFinished }) => {
        const { client, runRawQuery, statements } = _createFakeClient();
        const controller = new AbortController();
        const release = Promise.withResolvers<void>();
        onTestFinished(() => {
          release.resolve();
          DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(DATASET_ID);
        });
        const reached = vi.fn(() => release.promise);
        if (pause === "registration" || pause === "interrupted registration") {
          vi.mocked(registerParquetFile).mockImplementationOnce(async () => {
            await reached();
            if (pause === "interrupted registration") {
              throw new Error("File registration interrupted");
            }
          });
        }
        const run = runRawQuery.getMockImplementation()!;
        runRawQuery.mockImplementation(async (sql: string, options) => {
          if (
            (pause === "header" && sql.startsWith("DESCRIBE SELECT")) ||
            (pause === "view setup" && sql.startsWith("CREATE VIEW") &&
              options.params.viewName === `ava_raw_${DATASET_ID}`) ||
            (pause === "count" && sql.includes("count(*)"))
          ) {
            await reached();
          }
          return run(sql, options);
        });
        const loading = loadParquetIntoDuckDb({
          client,
          datasetDuckDbLease: {} as DatasetDuckDbLease,
          tableName: DATASET_ID,
          blob: new Blob(),
          filtersColumnReplacementsToFile: true,
          columnReplacements: {
            SES: { alias: "ses_level", valueMapping: SES_CONVERSION },
          },
          signal: controller.signal,
        });
        if (pause === "control") {
          expect((await loading).numRows).toBe(3);
          expect(statements.some((sql) => sql.startsWith("SELECT DISTINCT kept_value"))).toBe(true);
          expect(runRawQuery.mock.calls.every((call) => call[1].signal === controller.signal)).toBe(true);
          return;
        }
        await vi.waitFor(() => {
          expect(reached).toHaveBeenCalled();
        });
        const calls = runRawQuery.mock.calls.length;
        controller.abort();
        release.resolve();
        const [result] = await Promise.allSettled([loading]);
        expect(runRawQuery).toHaveBeenCalledTimes(calls);
        expect(result).toMatchObject({ status: "rejected", reason: { name: "AbortError" } });
        expect(() => DatasetDuckDbCoordinator.assertWorkspaceDatasetTables([DATASET_ID])).toThrow("invalid table");
        expect(client.closeConnection).toHaveBeenCalledTimes(vi.mocked(client.connect).mock.calls.length);
        if (pause !== "registration" && pause !== "interrupted registration") {
          expect(statements).toContain("SET enable_external_file_cache = true");
        }
      },
    );

    it("disables the external file cache ahead of kept enum value reads", async () => {
      const { client, statements } = _createFakeClient();
      await loadParquetIntoDuckDb({
        client,
        datasetDuckDbLease: {} as DatasetDuckDbLease,
        tableName: DATASET_ID,
        blob: new Blob(),
        columnReplacements: {
          SES: { alias: "ses_level", valueMapping: SES_CONVERSION },
        },
      });
      const disableIdx = statements.indexOf(
        "SET enable_external_file_cache = false",
      );
      const keptIdx = statements.findIndex((sql) => {
        return sql.startsWith("SELECT DISTINCT kept_value");
      });
      expect(disableIdx).toBeGreaterThanOrEqual(0);
      expect(disableIdx).toBeLessThan(keptIdx);
    });

    async function _load(): Promise<ReturnType<typeof vi.fn>> {
      const { client, runRawQuery } = _createFakeClient();
      await loadParquetIntoDuckDb({
        client,
        datasetDuckDbLease: {} as DatasetDuckDbLease,
        tableName: DATASET_ID,
        blob: new Blob(),
        columnReplacements: {
          SES: { alias: "ses_level", valueMapping: SES_CONVERSION },
        },
      });
      return runRawQuery;
    }

    function _findCall({
      runRawQuery,
      predicate,
    }: {
      runRawQuery: ReturnType<typeof vi.fn>;
      predicate: (queryString: string, viewName: unknown) => boolean;
    }): unknown[] | undefined {
      return runRawQuery.mock.calls.find((call) => {
        return predicate(call[0] as string, call[1]?.params?.viewName);
      });
    }

    it("reads the kept values from the file first, as trusted internal SQL", async () => {
      const runRawQuery = await _load();
      const queries = runRawQuery.mock.calls.map((call) => {
        return call[0] as string;
      });
      const keptIndex = queries.findIndex((queryString) => {
        return queryString.startsWith("SELECT DISTINCT kept_value");
      });

      expect(queries[keptIndex]).toContain(
        `FROM read_parquet("${DATASET_ID}")`,
      );
      expect(
        runRawQuery.mock.calls[keptIndex]?.[1]?.[TRUSTED_INTERNAL_SQL],
      ).toBe(true);
      expect(
        queries.findIndex((queryString) => {
          return queryString.startsWith("CREATE VIEW");
        }),
      ).toBeGreaterThan(keptIndex);
    });

    it("casts the public view's ordered column to an ENUM that ends with the kept values", async () => {
      const runRawQuery = await _load();
      const publicView = _findCall({
        runRawQuery,
        predicate: (queryString, viewName) => {
          return (
            queryString.includes('CREATE VIEW IF NOT EXISTS "$tableName$"') &&
            viewName === undefined
          );
        },
      });

      expect(
        (publicView![1] as { params: { replaceClause: string } }).params
          .replaceClause,
      ).toContain(`AS ENUM('Low', 'High', '7')) AS "ses_level"`);
    });

    it("drops and recreates the raw-values view with the rename and no conversion", async () => {
      const runRawQuery = await _load();
      const rawViewName = `ava_raw_${DATASET_ID}`;
      const drop = _findCall({
        runRawQuery,
        predicate: (queryString, viewName) => {
          return (
            queryString.startsWith("DROP VIEW") && viewName === rawViewName
          );
        },
      });
      const create = _findCall({
        runRawQuery,
        predicate: (queryString, viewName) => {
          return (
            queryString.startsWith("CREATE VIEW") && viewName === rawViewName
          );
        },
      });

      expect(drop).toBeDefined();
      expect(runRawQuery.mock.calls.indexOf(create!)).toBeGreaterThan(
        runRawQuery.mock.calls.indexOf(drop!),
      );
      expect(
        (create![1] as { params: Record<string, string> }).params,
      ).toMatchObject({
        excludeClause: 'EXCLUDE ("SES")',
        replaceClause: ', "SES" AS "ses_level"',
        readParquetOptions: "",
      });
    });
  });
});
