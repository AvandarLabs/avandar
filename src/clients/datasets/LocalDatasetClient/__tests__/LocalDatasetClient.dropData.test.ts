import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { openLocalDatasetRecords } from "@/clients/datasets/LocalDatasetClient/__tests__/openLocalDatasetRecords";
import { dropLocalDatasetData } from "@/clients/datasets/LocalDatasetClient/localDatasetSourceCache";
import { LOCAL_STORE_HARNESSES } from "@/clients/localRecords/__tests__/LocalStoreHarnesses";
import type { DatasetId } from "$/models/datasets/Dataset/Dataset.types";
import type { UserId } from "$/models/User/User.types";
import type { WorkspaceId } from "$/models/Workspace/Workspace.types";
import type { LocalDataset } from "@/models/LocalDataset/LocalDataset.types";

const datasetId = "77777777-7777-4777-8777-777777777777" as DatasetId;
const workspaceId = "22222222-2222-4222-8222-222222222222" as WorkspaceId;
const userId = "33333333-3333-4333-8333-333333333333" as UserId;

function _createRow(overrides: Partial<LocalDataset> = {}): LocalDataset {
  return {
    datasetId,
    workspaceId,
    userId,
    parquetData: new Blob(["parquet"]),
    parseStatus: "ready",
    parseStartedAt: undefined,
    parseFailedReason: undefined,
    sourceBytes: new Blob([new Uint8Array(16)]),
    sourceFileName: "contract.pdf",
    sourceFileType: "pdf",
    sourceFileSize: 16,
    lastSourceAccessedAt: 1_000,
    isSourcePinned: true,
    parseOptions: undefined,
    ...overrides,
  };
}

describe.each(LOCAL_STORE_HARNESSES)(
  "dropLocalDatasetData on $name",
  (harness) => {
    const putRow = (overrides?: Partial<LocalDataset>) => {
      return harness.seed("LocalDataset", [_createRow(overrides)]);
    };
    const getRow = async () => {
      return (await harness.getRows("LocalDataset"))[0];
    };
    const drop = () => {
      return dropLocalDatasetData({
        records: openLocalDatasetRecords(harness.open(userId)),
        datasetId,
      });
    };

    beforeEach(async () => {
      await harness.reset();
    });
    it("keeps a pinned row's retained original and the metadata needed to rebuild from it", async () => {
      await putRow();

      // This is the cache-bust that fires on something as innocuous as editing
      // a column description. For an offline-only PDF the pinned bytes are the
      // only copy of the user's document in existence, so it must survive.
      const result = await drop();

      const row = await getRow();
      expect(result.retainedOriginal).toBe(true);
      expect(row).toBeDefined();
      expect(row?.sourceBytes).toBeDefined();
      expect(row?.sourceFileName).toBe("contract.pdf");
      expect(row?.sourceFileType).toBe("pdf");
      expect(row?.sourceFileSize).toBe(16);
      expect(row?.isSourcePinned).toBe(true);
    });

    it("clears a pinned row's derived data so it re-materializes", async () => {
      await putRow();

      await drop();

      const row = await getRow();
      expect(row?.parquetData).toBeUndefined();
      expect(row?.parseStatus).toBe("parsing");
    });

    it("fully drops an unpinned row", async () => {
      // CSV / XLSX source bytes are only ever a resume cache and the parquet
      // can be re-downloaded or re-uploaded, so losing the row is a recoverable
      // cache miss, and the whole row must still be dropped.
      await putRow({
        sourceFileName: "sales.csv",
        sourceFileType: "csv",
        isSourcePinned: undefined,
      });

      const result = await drop();

      expect(result.retainedOriginal).toBe(false);
      await expect(getRow()).resolves.toBeUndefined();
    });

    it("fully drops a pinned row whose bytes are already gone", async () => {
      // Nothing left to protect, so there's no reason to keep a husk of a row
      // around blocking a re-fetch.
      await putRow({ sourceBytes: undefined });

      const result = await drop();

      expect(result.retainedOriginal).toBe(false);
      await expect(getRow()).resolves.toBeUndefined();
    });
  },
);
