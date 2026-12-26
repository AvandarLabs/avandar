import { expect, it, vi } from "vitest";
import { prepareXlsx } from "@/workers/xlsxSniff/prepareXlsx/prepareXlsx";
import { withDuckDb } from "../../../../../tests/integration/queries/executedDuckDb";
import {
  IDS,
  mocks,
  makeWorkbookFile,
  makeLoadedResult,
} from "./xlsxRecovery.fixtures";
import type { DuckDBConnection } from "@duckdb/node-api";

const { AvaDexie } = await import("@/db/dexie/AvaDexie");
const { LocalDatasetSourceCache } = await import("../LocalDatasetSourceCache");
const { runBackgroundParquetTranscoding } =
  await import("../runBackgroundParquetTranscoding/runBackgroundParquetTranscoding");
const { probeRelationCache } =
  await import("@/clients/qetl/QueryMediator/getRelationSources");
const { DatasetDuckDbCoordinator } =
  await import("@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator");

const TABLE = `"${IDS.datasetId}"`;
type Failure = "owner changed" | "owner read rejected" | "cleanup rejected";

function _bindDuckDb({
  connection,
  failure,
}: {
  connection: DuckDBConnection;
  failure: Failure;
}): void {
  mocks.getNames.mockImplementation(async () => {
    const rows = await connection.runAndReadAll(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'main'",
    );
    return rows.getRows().map(([name]) => {
      return String(name);
    });
  });
  mocks.drop.mockImplementation(async () => {
    if (failure === "cleanup rejected") {
      throw new Error("failed cleanup");
    }
    await connection.run(`DROP VIEW IF EXISTS ${TABLE}`);
    DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(IDS.datasetId);
  });
}

async function _registerWorkbook({
  connection,
  value,
  afterLoad,
}: {
  connection: DuckDBConnection;
  value: number;
  afterLoad?: () => Promise<void>;
}) {
  const file = makeWorkbookFile();
  const options = { type: "xlsx" as const, sheet: "Todas", rowsToSkip: 2 };
  const prepared = prepareXlsx({
    bytes: await file.arrayBuffer(),
    maxPreviewRows: 0,
    ...options,
  });
  const owner = await LocalDatasetSourceCache.putParsingDataset({
    ...IDS,
    file,
    sourceFileType: "xlsx",
    parseOptions: options,
  });
  mocks.loadPrepared.mockImplementationOnce(async () => {
    await connection.run(
      `CREATE OR REPLACE VIEW ${TABLE} AS SELECT ${value} AS cases`,
    );
    DatasetDuckDbCoordinator.markDatasetDuckDbTableValidForWorkspace(
      IDS.datasetId,
    );
    await afterLoad?.();
    return makeLoadedResult(prepared);
  });
  return runBackgroundParquetTranscoding({
    ...IDS,
    source: { kind: "xlsx", file, options, prepared, owner },
  });
}

async function _verifyFailedRegistration({
  connection,
  failure,
}: {
  connection: DuckDBConnection;
  failure: Failure;
}): Promise<void> {
  const get = vi.spyOn(AvaDexie.DB.LocalDataset, "get");
  try {
    await expect(
      _registerWorkbook({
        connection,
        value: 42,
        afterLoad: async () => {
          if (failure === "owner changed") {
            await AvaDexie.DB.LocalDataset.update(IDS.datasetId, {
              importOwner: "replacement-owner",
              sourceBytes: new Blob(["replacement"]),
            });
          } else {
            get.mockRejectedValue(new Error("owner read failed"));
          }
        },
      }),
    ).rejects.toThrow();
    expect(await probeRelationCache([IDS.datasetId])).toEqual([IDS.datasetId]);
    if (failure !== "cleanup rejected") {
      await expect(connection.run(`SELECT * FROM ${TABLE}`)).rejects.toThrow();
    } else {
      expect(() => {
        return DatasetDuckDbCoordinator.assertWorkspaceDatasetTables([
          IDS.datasetId,
        ]);
      }).toThrow();
    }
  } finally {
    get.mockRestore();
  }
}

it.each(["owner changed", "owner read rejected", "cleanup rejected"] as const)(
  "excludes the failed public registration from cache hits (%s)",
  async (failure) => {
    await withDuckDb(async (connection) => {
      _bindDuckDb({ connection, failure });
      try {
        await _verifyFailedRegistration({ connection, failure });
        await _registerWorkbook({ connection, value: 99 });
        expect(
          (await AvaDexie.DB.LocalDataset.get(IDS.datasetId))?.parseStatus,
        ).toBe("ready");
        expect(await probeRelationCache([IDS.datasetId])).toEqual([]);
        const rows = await connection.runAndReadAll(
          `SELECT cases FROM ${TABLE}`,
        );
        expect(rows.getRows()).toEqual([[99]]);
      } finally {
        DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(IDS.datasetId);
        mocks.drop.mockReset().mockResolvedValue(undefined);
      }
    });
  },
);
