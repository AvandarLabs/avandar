import { beforeEach, describe, expect, it, vi } from "vitest";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import {
  DashboardClient,
  dbUpdateMock,
  operationLog,
  persistedVisibilityState,
  prepareMapSnapshotsMock,
  reconcileSnapshotsMock,
  savePublishSettingsMock,
  uploadDatasetMock,
  uploadMapSnapshotsMock,
} from "@/clients/dashboards/DashboardClient/__tests__/DashboardClient.transitions.fixtures";
import {
  DASHBOARD_ID,
  DATASET_IDS,
  SNAPSHOT_REVISION,
} from "@/clients/dashboards/DashboardClient/__tests__/dashboardTransitionConstants";
import {
  makePublishSettings,
  setUpDashboardTransitionMocks,
} from "@/clients/dashboards/DashboardClient/__tests__/dashboardTransitionScenarios";
import { getDatasetIdsFromDashboardConfig } from "@/clients/dashboards/getDatasetIdsFromDashboardConfig/getDatasetIdsFromDashboardConfig";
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
  setUpDashboardTransitionMocks();
  vi.mocked(getDatasetIdsFromDashboardConfig).mockReturnValue([...DATASET_IDS]);
});

/** Publishes the dashboard at a public URL with its stored choices. */
async function _publishPublicly(): Promise<void> {
  await DashboardClient.publishDashboard({
    dashboardId: DASHBOARD_ID,
    visibility: "public",
    publishSettings: {
      settings: makePublishSettings(),
      expectedUpdatedAt: undefined,
    },
  });
}

/** The next publish compiles one map that read locations. */
function _compileMapWithSourceCheck(assertSourcesCurrent: () => void): void {
  prepareMapSnapshotsMock.mockImplementationOnce(
    async ({ onLocationSourcesRead }) => {
      onLocationSourcesRead?.(assertSourcesCurrent);
      return [MAP_SNAPSHOT];
    },
  );
}

describe("DashboardClient.publishDashboard map snapshots", () => {
  it("stages each map snapshot in the claimed public generation before reconciling", async () => {
    prepareMapSnapshotsMock.mockResolvedValueOnce([MAP_SNAPSHOT]);
    uploadMapSnapshotsMock.mockImplementationOnce(async () => {
      operationLog.push("upload-maps:published");
    });

    await DashboardClient.publishDashboard({
      dashboardId: DASHBOARD_ID,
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
      dashboardId: DASHBOARD_ID,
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
      DashboardClient.publishDashboard({
        dashboardId: DASHBOARD_ID,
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

  it("checks each map's location sources before claiming and again before the first upload", async () => {
    const checkSources = vi.fn(() => {
      operationLog.push("check-map-sources");
    });
    _compileMapWithSourceCheck(checkSources);

    await _publishPublicly();

    const firstUpload = operationLog.indexOf("upload:published");
    expect(operationLog.indexOf("check-map-sources")).toBeLessThan(
      operationLog.indexOf("saveSettings"),
    );
    expect(operationLog[firstUpload - 1]).toBe("check-map-sources");
    expect(checkSources).toHaveBeenCalledTimes(2);
  });

  it("claims and saves nothing when a map's location sources changed while it compiled", async () => {
    const sourceChange = new Error("The location settings changed");
    _compileMapWithSourceCheck(() => {
      throw sourceChange;
    });

    await expect(_publishPublicly()).rejects.toBe(sourceChange);

    expect(dbUpdateMock).not.toHaveBeenCalled();
    expect(savePublishSettingsMock).not.toHaveBeenCalled();
    expect(uploadDatasetMock).not.toHaveBeenCalled();
    expect(uploadMapSnapshotsMock).not.toHaveBeenCalled();
  });

  it.each([
    { content: "only maps", hasDatasets: false },
    { content: "maps and datasets", hasDatasets: true },
  ])(
    "uploads nothing from a page of $content once a map's location sources changed after the claim",
    async ({ hasDatasets }) => {
      const sourceChange = new Error("The location settings changed");
      if (!hasDatasets) {
        vi.mocked(getDatasetIdsFromDashboardConfig).mockReturnValue([]);
      }
      _compileMapWithSourceCheck(() => {
        if (dbUpdateMock.mock.calls.length > 0) {
          throw sourceChange;
        }
      });

      await expect(_publishPublicly()).rejects.toBe(sourceChange);

      expect(uploadDatasetMock).not.toHaveBeenCalled();
      expect(uploadMapSnapshotsMock).not.toHaveBeenCalled();
      expect(reconcileSnapshotsMock).not.toHaveBeenCalled();
      expect(persistedVisibilityState.current).toBe("draft");
      expect(persistedVisibilityState.snapshotTransitionKind).toBeUndefined();
    },
  );

  it("starts a retry from the checks of its own maps", async () => {
    const sourceChange = new Error("The location settings changed");
    _compileMapWithSourceCheck(() => {
      throw sourceChange;
    });
    await expect(_publishPublicly()).rejects.toBe(sourceChange);

    _compileMapWithSourceCheck(vi.fn());
    await _publishPublicly();

    expect(uploadMapSnapshotsMock).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ mapSnapshots: [MAP_SNAPSHOT] }),
    );
  });

  it("aborts the claimed generation when a map snapshot fails to upload", async () => {
    uploadMapSnapshotsMock.mockRejectedValueOnce(new Error("upload failed"));

    await expect(
      DashboardClient.publishDashboard({
        dashboardId: DASHBOARD_ID,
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
