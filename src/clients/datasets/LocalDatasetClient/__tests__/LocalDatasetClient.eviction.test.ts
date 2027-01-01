import "fake-indexeddb/auto";
import { propEq } from "@avandar/utils";
import { beforeEach, describe, expect, it } from "vitest";
import { openLocalDatasetRecords } from "@/clients/datasets/LocalDatasetClient/__tests__/openLocalDatasetRecords";
import { evictSourceCache } from "@/clients/datasets/LocalDatasetClient/localDatasetSourceCache";
import { LOCAL_STORE_HARNESSES } from "@/clients/localRecords/__tests__/LocalStoreHarnesses";
import type { DatasetId } from "$/models/datasets/Dataset/Dataset.types";
import type { UserId } from "$/models/User/User.types";
import type { WorkspaceId } from "$/models/Workspace/Workspace.types";
import type { LocalDataset } from "@/models/LocalDataset/LocalDataset.types";

const workspaceId = "22222222-2222-4222-8222-222222222222" as WorkspaceId;
const userId = "33333333-3333-4333-8333-333333333333" as UserId;

const MB = 1024 * 1024;

/**
 * A Blob-like stand-in sized without actually allocating the bytes. Dexie /
 * fake-indexeddb only inspect `.size` and `.type` for our purposes here, and
 * a genuine 400-900MiB Blob per row would make the suite slow and memory
 * heavy.
 */
function _fakeBlob(sizeBytes: number): Blob {
  return { size: sizeBytes, type: "application/octet-stream" } as Blob;
}

type RowOptions = {
  datasetId: string;
  sizeBytes: number;
  lastSourceAccessedAt: number;
  isSourcePinned?: boolean;
};

function _createRow(options: RowOptions): LocalDataset {
  return {
    datasetId: options.datasetId as DatasetId,
    workspaceId,
    userId,
    parquetData: undefined,
    parseStatus: "parsing",
    parseStartedAt: options.lastSourceAccessedAt,
    parseFailedReason: undefined,
    sourceBytes: _fakeBlob(options.sizeBytes),
    sourceFileName: `${options.datasetId}.bin`,
    sourceFileType: "pdf",
    sourceFileSize: options.sizeBytes,
    lastSourceAccessedAt: options.lastSourceAccessedAt,
    isSourcePinned: options.isSourcePinned,
    parseOptions: undefined,
  };
}

describe.each(LOCAL_STORE_HARNESSES)("evictSourceCache on $name", (harness) => {
  const putRow = (options: RowOptions) => {
    return harness.seed("LocalDataset", [_createRow(options)]);
  };
  const getRow = async (datasetId: string) => {
    return (await harness.getRows("LocalDataset")).find(
      propEq("datasetId", datasetId),
    );
  };
  const evict = (reservedBytes: number) => {
    return evictSourceCache({
      records: openLocalDatasetRecords(harness.open(userId)),
      reservedBytes,
    });
  };

  beforeEach(async () => {
    await harness.reset();
  });
  it("evicts the oldest unpinned rows first", async () => {
    await putRow({
      datasetId: "11111111-1111-4111-8111-111111111111",
      sizeBytes: 400 * MB,
      lastSourceAccessedAt: 1_000,
    });
    await putRow({
      datasetId: "22222222-2222-4222-8222-222222222222",
      sizeBytes: 400 * MB,
      lastSourceAccessedAt: 2_000,
    });

    // Reserving another 400MiB pushes the running total (800MiB + 400MiB)
    // over the 1GiB budget, so the older row must be evicted.
    await evict(400 * MB);

    const older = await getRow("11111111-1111-4111-8111-111111111111");
    const newer = await getRow("22222222-2222-4222-8222-222222222222");

    expect(older?.sourceBytes).toBeUndefined();
    expect(newer?.sourceBytes).toBeDefined();
  });

  it("never evicts a pinned row, even when it is the oldest and largest", async () => {
    await putRow({
      datasetId: "44444444-4444-4444-8444-444444444444",
      sizeBytes: 800 * MB,
      lastSourceAccessedAt: 1,
      isSourcePinned: true,
    });

    await evict(1024 * MB);

    const row = await getRow("44444444-4444-4444-8444-444444444444");
    expect(row?.sourceBytes).toBeDefined();
  });

  it("reclaims what it can and terminates when a pinned row alone blows the budget", async () => {
    await putRow({
      datasetId: "55555555-5555-4555-8555-555555555555",
      sizeBytes: 900 * MB,
      lastSourceAccessedAt: 1,
      isSourcePinned: true,
    });
    await putRow({
      datasetId: "66666666-6666-4666-8666-666666666666",
      sizeBytes: 200 * MB,
      lastSourceAccessedAt: 2,
    });

    // 900 (pinned) + 200 (unpinned) already exceeds 1GiB, and the pinned row
    // alone cannot be freed. The evictor must drop the unpinned row and then
    // stop, rather than looping forever trying to get under budget.
    await expect(evict(0)).resolves.toBeUndefined();

    const pinned = await getRow("55555555-5555-4555-8555-555555555555");
    const unpinned = await getRow("66666666-6666-4666-8666-666666666666");

    expect(pinned?.sourceBytes).toBeDefined();
    expect(unpinned?.sourceBytes).toBeUndefined();
  });
});
