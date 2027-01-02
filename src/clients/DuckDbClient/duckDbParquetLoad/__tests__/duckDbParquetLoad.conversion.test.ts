import { describe, expect, it, vi } from "vitest";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { TRUSTED_INTERNAL_SQL } from "@/clients/DuckDbClient/duckDbClientOperations";
import { registerParquetFile } from "@/clients/DuckDbClient/duckDbFileRegistry";
import { loadParquetIntoDuckDb } from "@/clients/DuckDbClient/duckDbParquetLoad";
import { createFakeClient } from "./duckDbParquetLoad.testFixtures";
import type { ColumnConversion } from "$/models/dataDictionaries/ColumnConversion/ColumnConversion";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";

describe("loadParquetIntoDuckDb", () => {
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

    it.for([
      "registration",
      "interrupted registration",
      "header",
      "view setup",
      "count",
      "control",
    ] as const)(
      "guards every statement of a reader load after %s",
      async (pause, { onTestFinished }) => {
        const { client, runRawQuery, statements } = createFakeClient();
        const controller = new AbortController();
        const release = Promise.withResolvers<void>();
        onTestFinished(() => {
          release.resolve();
          DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(DATASET_ID);
        });
        const reached = vi.fn(() => {
          return release.promise;
        });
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
            (pause === "view setup" &&
              sql.startsWith("CREATE VIEW") &&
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
          expect(
            statements.some((sql) => {
              return sql.startsWith("SELECT DISTINCT kept_value");
            }),
          ).toBe(true);
          expect(
            runRawQuery.mock.calls.every((call) => {
              return call[1].signal === controller.signal;
            }),
          ).toBe(true);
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
        expect(result).toMatchObject({
          status: "rejected",
          reason: { name: "AbortError" },
        });
        expect(() => {
          return DatasetDuckDbCoordinator.assertWorkspaceDatasetTables([
            DATASET_ID,
          ]);
        }).toThrow("invalid table");
        expect(client.closeConnection).toHaveBeenCalledTimes(
          vi.mocked(client.connect).mock.calls.length,
        );
        if (pause !== "registration" && pause !== "interrupted registration") {
          expect(statements).toContain("SET enable_external_file_cache = true");
        }
      },
    );

    it("disables the external file cache ahead of kept enum value reads", async () => {
      const { client, statements } = createFakeClient();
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
      const { client, runRawQuery } = createFakeClient();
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

await vi.hoisted(async () => {
  await import("./duckDbParquetLoad.testFixtures");
});
