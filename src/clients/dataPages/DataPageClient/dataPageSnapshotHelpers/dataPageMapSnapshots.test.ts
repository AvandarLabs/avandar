import { beforeEach, describe, expect, it, vi } from "vitest";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { DATA_PAGE } from "@/clients/dataPages/DataPageClient/__tests__/dataPageTransitionConstants";
import {
  prepareMapSnapshots,
  uploadMapSnapshots,
} from "@/clients/dataPages/DataPageClient/dataPageSnapshotHelpers/dataPageMapSnapshots";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { MapSnapshot } from "@/clients/maps/MapSnapshot/MapSnapshot.types";

const { createMapSnapshotMock, uploadMapSnapshotMock } = vi.hoisted(() => {
  return {
    createMapSnapshotMock: vi.fn(),
    uploadMapSnapshotMock: vi.fn(),
  };
});

vi.mock(
  "@/clients/maps/MapSnapshot/createMapSnapshotFromMapId/createMapSnapshotFromMapId",
  () => {
    return { createMapSnapshotFromMapId: createMapSnapshotMock };
  },
);
vi.mock(
  "@/clients/storage/PublicMapSnapshotStorageClient/PublicMapSnapshotStorageClient",
  () => {
    return {
      PublicMapSnapshotStorageClient: {
        uploadMapSnapshot: uploadMapSnapshotMock,
      },
    };
  },
);

const MAP_ID = "00000000-0000-4000-8000-0000000000f5" as AvaMap.Id;
const MAP_DATA_PAGE = {
  ...DATA_PAGE,
  config: {
    root: { props: { title: "Coverage" } },
    content: [
      { type: "Map", props: { id: "Map-1", mapId: MAP_ID } },
      { type: "Map", props: { id: "Map-2", mapId: MAP_ID } },
    ],
  },
};
const SNAPSHOT: MapSnapshot = {
  version: 1,
  mapId: MAP_ID,
  mapName: "Coverage risk",
  config: AvaMapConfig.makeEmpty(),
  layers: [],
};
const SNAPSHOT_REVISION = "44444444-4444-4444-8444-444444444444";

describe("dataPageMapSnapshots", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createMapSnapshotMock.mockResolvedValue(SNAPSHOT);
  });

  it("compiles each map once for a public publish", async () => {
    const snapshots = await prepareMapSnapshots({
      dataPage: MAP_DATA_PAGE,
      visibility: "public",
    });

    expect(snapshots).toEqual([SNAPSHOT]);
    expect(createMapSnapshotMock).toHaveBeenCalledTimes(1);
    expect(createMapSnapshotMock).toHaveBeenCalledWith({
      mapId: MAP_ID,
      workspaceId: DATA_PAGE.workspaceId,
    });
  });

  it("compiles nothing for a workspace publish, whose maps stay live", async () => {
    await expect(
      prepareMapSnapshots({
        dataPage: MAP_DATA_PAGE,
        visibility: "workspace",
      }),
    ).resolves.toEqual([]);
    expect(createMapSnapshotMock).not.toHaveBeenCalled();
  });

  it("rejects the whole publish when any map cannot be compiled", async () => {
    createMapSnapshotMock.mockRejectedValueOnce(new Error("map failed"));

    await expect(
      prepareMapSnapshots({ dataPage: MAP_DATA_PAGE, visibility: "public" }),
    ).rejects.toThrow("map failed");
  });

  it("uploads every snapshot into the staged generation", async () => {
    await uploadMapSnapshots({
      bucket: "published",
      dataPageId: DATA_PAGE.id,
      snapshotRevision: SNAPSHOT_REVISION,
      mapSnapshots: [SNAPSHOT],
    });

    expect(uploadMapSnapshotMock).toHaveBeenCalledWith({
      bucket: "published",
      dataPageId: DATA_PAGE.id,
      snapshotRevision: SNAPSHOT_REVISION,
      snapshot: SNAPSHOT,
    });
  });

  it("waits for every upload to settle before rejecting with the first failure", async () => {
    const uploadFailure = new Error("upload failed");
    let resolveSlowUpload: () => void = () => {};
    let hasSlowUploadSettled = false;
    uploadMapSnapshotMock
      .mockRejectedValueOnce(uploadFailure)
      .mockImplementationOnce(() => {
        return new Promise<void>((resolve) => {
          resolveSlowUpload = () => {
            hasSlowUploadSettled = true;
            resolve();
          };
        });
      });

    const uploadPromise = uploadMapSnapshots({
      bucket: "published",
      dataPageId: DATA_PAGE.id,
      snapshotRevision: SNAPSHOT_REVISION,
      mapSnapshots: [SNAPSHOT, { ...SNAPSHOT, mapName: "Second map" }],
    });
    let hasUploadRejected = false;
    uploadPromise.catch(() => {
      hasUploadRejected = true;
    });
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
    expect(hasUploadRejected).toBe(false);

    resolveSlowUpload();
    await expect(uploadPromise).rejects.toBe(uploadFailure);
    expect(hasSlowUploadSettled).toBe(true);
  });
});

it("returns an empty list without invalidating catalog queries when a dashboard has no maps", async () => {
  const invalidation = vi.spyOn(AvaQueryClient, "invalidateQueries");
  const reads = vi.spyOn(VirtualDatasetClient, "getAll");
  try {
    expect(
      await prepareMapSnapshots({
        dataPage: { ...DATA_PAGE, config: { content: [] } },
        visibility: "public",
      }),
    ).toEqual([]);
    expect(invalidation).not.toHaveBeenCalled();
    expect(reads).not.toHaveBeenCalled();
  } finally {
    vi.restoreAllMocks();
  }
});
