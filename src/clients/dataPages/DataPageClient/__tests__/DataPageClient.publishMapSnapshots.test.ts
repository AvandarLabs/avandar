import { beforeEach, describe, expect, it } from "vitest";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import {
  DataPageClient,
  dbUpdateMock,
  operationLog,
  persistedVisibilityState,
  prepareMapSnapshotsMock,
  reconcileSnapshotsMock,
  savePublishSettingsMock,
  uploadDatasetMock,
  uploadMapSnapshotsMock,
} from "@/clients/dataPages/DataPageClient/__tests__/DataPageClient.transitions.fixtures";
import {
  DATA_PAGE_ID,
  SNAPSHOT_REVISION,
} from "@/clients/dataPages/DataPageClient/__tests__/dataPageTransitionConstants";
import {
  makePublishSettings,
  setUpDataPageTransitionMocks,
} from "@/clients/dataPages/DataPageClient/__tests__/dataPageTransitionScenarios";
import { MapSnapshotPublishError } from "@/clients/maps/MapSnapshot/MapSnapshotPublishError";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { MapSnapshot } from "@/clients/maps/MapSnapshot/MapSnapshot.types";

const MAP_ID = "00000000-0000-4000-8000-0000000000f5" as AvaMap.Id;
const MAP_SNAPSHOT: MapSnapshot = {
  version: 1,
  mapId: MAP_ID,
  mapName: "Coverage risk",
  config: AvaMapConfig.makeEmpty(),
  layers: [],
};

beforeEach(() => {
  setUpDataPageTransitionMocks();
});

describe("DataPageClient.publishDataPage map snapshots", () => {
  it("stages each map snapshot in the claimed public generation before reconciling", async () => {
    prepareMapSnapshotsMock.mockResolvedValueOnce([MAP_SNAPSHOT]);
    uploadMapSnapshotsMock.mockImplementationOnce(async () => {
      operationLog.push("upload-maps:published");
    });

    await DataPageClient.publishDataPage({
      dataPageId: DATA_PAGE_ID,
      visibility: "public",
      publishSettings: {
        settings: makePublishSettings(),
        expectedUpdatedAt: undefined,
      },
    });

    expect(prepareMapSnapshotsMock).toHaveBeenCalledWith(
      expect.objectContaining({ visibility: "public" }),
    );
    expect(uploadMapSnapshotsMock).toHaveBeenCalledWith({
      bucket: "published",
      dataPageId: DATA_PAGE_ID,
      snapshotRevision: SNAPSHOT_REVISION,
      mapSnapshots: [MAP_SNAPSHOT],
    });
    expect(operationLog.indexOf("upload-maps:published")).toBeLessThan(
      operationLog.indexOf("reconcile:published"),
    );
  });

  it("writes and claims nothing when a map cannot be published", async () => {
    const publishError = new MapSnapshotPublishError({
      reason: "filtersNoLongerApply",
      mapId: MAP_ID,
      mapName: "Coverage risk",
      layerNames: ["Cases"],
    });
    prepareMapSnapshotsMock.mockRejectedValueOnce(publishError);

    await expect(
      DataPageClient.publishDataPage({
        dataPageId: DATA_PAGE_ID,
        visibility: "public",
        publishSettings: {
          settings: makePublishSettings(),
          expectedUpdatedAt: undefined,
        },
      }),
    ).rejects.toBe(publishError);

    expect(uploadDatasetMock).not.toHaveBeenCalled();
    expect(uploadMapSnapshotsMock).not.toHaveBeenCalled();
    expect(dbUpdateMock).not.toHaveBeenCalled();
    expect(savePublishSettingsMock).not.toHaveBeenCalled();
  });

  it("aborts the claimed generation when a map snapshot fails to upload", async () => {
    uploadMapSnapshotsMock.mockRejectedValueOnce(new Error("upload failed"));

    await expect(
      DataPageClient.publishDataPage({
        dataPageId: DATA_PAGE_ID,
        visibility: "public",
        publishSettings: {
          settings: makePublishSettings(),
          expectedUpdatedAt: undefined,
        },
      }),
    ).rejects.toThrow("upload failed");

    expect(reconcileSnapshotsMock).not.toHaveBeenCalled();
    expect(persistedVisibilityState.current).toBe("draft");
    expect(persistedVisibilityState.snapshotTransitionKind).toBeUndefined();
  });
});
