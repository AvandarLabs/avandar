import { beforeEach, describe, expect, it, vi } from "vitest";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { createMapPublicationFixture } from "@/clients/__tests__/mapPublication.fixtures";
import { DASHBOARD } from "@/clients/dashboards/DashboardClient/__tests__/dashboardTransitionConstants";
import {
  prepareMapSnapshots,
  uploadMapSnapshots,
} from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapSnapshots";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { LoadedMapQueryInputs } from "@/clients/maps/MapSnapshot/MapQueryInputsLoader/MapQueryInputsLoader";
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
const MAP_DASHBOARD = {
  ...DASHBOARD,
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

/** A map captured with its metadata before the dashboard was planned. */
function _makeCapturedMap(mapId: AvaMap.Id): LoadedMapQueryInputs {
  const { map, dataset, datasetColumns } = createMapPublicationFixture();
  return {
    avaMap: { ...map, id: mapId },
    inputs: {
      config: map.config,
      datasets: [dataset],
      datasetColumns,
      conceptAttributes: [],
      placesDatasetIds: new Set(),
      virtualSqlByDatasetId: new Map(),
      assertLocationSourcesCurrent: vi.fn(),
    },
  };
}

describe("dashboardMapSnapshots", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createMapSnapshotMock.mockResolvedValue(SNAPSHOT);
  });

  it("compiles each map once for a public publish, from complete locations", async () => {
    const onLocationSourcesRead = vi.fn();
    const snapshots = await prepareMapSnapshots({
      dashboard: MAP_DASHBOARD,
      visibility: "public",
      onLocationSourcesRead,
    });

    expect(snapshots).toEqual([SNAPSHOT]);
    expect(createMapSnapshotMock).toHaveBeenCalledTimes(1);
    expect(createMapSnapshotMock).toHaveBeenCalledWith({
      mapId: MAP_ID,
      workspaceId: DASHBOARD.workspaceId,
      requireCompleteLocationSources: true,
      onLocationSourcesRead,
    });
  });

  it("requires complete locations of every map, whether or not the page has limits", async () => {
    const secondMapId = "00000000-0000-4000-8000-0000000000f6" as AvaMap.Id;
    const dashboard = {
      ...MAP_DASHBOARD,
      config: {
        ...MAP_DASHBOARD.config,
        content: [
          { type: "Map", props: { id: "Map-1", mapId: MAP_ID } },
          { type: "Map", props: { id: "Map-2", mapId: secondMapId } },
        ],
      },
    };
    const inputsByMapId = new Map(
      [MAP_ID, secondMapId].map((mapId) => {
        return [mapId, _makeCapturedMap(mapId)] as const;
      }),
    );
    const onLocationSourcesRead = vi.fn();
    const publish = { dashboard, visibility: "public" as const };

    await prepareMapSnapshots({ ...publish, onLocationSourcesRead });
    await prepareMapSnapshots({
      ...publish,
      onLocationSourcesRead,
      inputsByMapId,
      publishSettings: { version: 1, slices: {} },
    });

    const calls = createMapSnapshotMock.mock.calls.map(([options]) => {
      return options;
    });
    expect(calls).toHaveLength(4);
    calls.forEach((options) => {
      expect(options.requireCompleteLocationSources).toBe(true);
      expect(options.onLocationSourcesRead).toBe(onLocationSourcesRead);
    });
    expect(
      calls.map((options) => {
        return options.assertQueryRelations !== undefined;
      }),
    ).toEqual([false, false, true, true]);
    expect(calls[3]!.loadedMap).toBe(inputsByMapId.get(secondMapId));
  });

  it("compiles nothing for a workspace publish, whose maps stay live", async () => {
    await expect(
      prepareMapSnapshots({
        dashboard: MAP_DASHBOARD,
        visibility: "workspace",
        onLocationSourcesRead: vi.fn(),
      }),
    ).resolves.toEqual([]);
    expect(createMapSnapshotMock).not.toHaveBeenCalled();
  });

  it("rejects the whole publish when any map cannot be compiled", async () => {
    createMapSnapshotMock.mockRejectedValueOnce(new Error("map failed"));

    await expect(
      prepareMapSnapshots({
        dashboard: MAP_DASHBOARD,
        visibility: "public",
        onLocationSourcesRead: vi.fn(),
      }),
    ).rejects.toThrow("map failed");
  });

  it("uploads every snapshot into the staged generation", async () => {
    await uploadMapSnapshots({
      bucket: "published",
      dashboardId: DASHBOARD.id,
      snapshotRevision: SNAPSHOT_REVISION,
      mapSnapshots: [SNAPSHOT],
    });

    expect(uploadMapSnapshotMock).toHaveBeenCalledWith({
      bucket: "published",
      dashboardId: DASHBOARD.id,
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
      dashboardId: DASHBOARD.id,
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
