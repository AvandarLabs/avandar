import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DATASET_IDS,
  WORKSPACE_ID,
} from "@/clients/dashboards/DashboardClient/__tests__/dashboardTransitionConstants";
import {
  getLocatedDatasetBindings,
  getLocatedDatasetIds,
} from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/getLocatedDatasetIds";
import type { Workspace } from "$/models/Workspace/Workspace";

const OTHER_WORKSPACE_ID =
  "99999999-9999-4999-8999-999999999992" as Workspace.Id;

const { geocodingBindingGetAllMock } = vi.hoisted(() => {
  return { geocodingBindingGetAllMock: vi.fn() };
});

vi.mock(
  "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient",
  () => {
    return {
      DatasetGeocodingBindingClient: { getAll: geocodingBindingGetAllMock },
    };
  },
);

beforeEach(() => {
  vi.clearAllMocks();
  geocodingBindingGetAllMock.mockResolvedValue([]);
});

describe("getLocatedDatasetIds", () => {
  it("short-circuits without querying when datasetIds is empty", async () => {
    const locatedIds = await getLocatedDatasetIds({
      datasetIds: [],
      workspaceId: WORKSPACE_ID,
    });

    expect(locatedIds).toEqual([]);
    expect(geocodingBindingGetAllMock).not.toHaveBeenCalled();
  });

  it("queries fresh location settings scoped by workspace and dataset list", async () => {
    const candidateIds = [DATASET_IDS[0], DATASET_IDS[2]];
    geocodingBindingGetAllMock.mockResolvedValueOnce([
      { datasetId: DATASET_IDS[2] },
    ]);

    const locatedIds = await getLocatedDatasetIds({
      datasetIds: candidateIds,
      workspaceId: OTHER_WORKSPACE_ID,
    });

    expect(locatedIds).toEqual([DATASET_IDS[2]]);
    expect(geocodingBindingGetAllMock).toHaveBeenCalledWith({
      where: {
        dataset_id: { in: candidateIds },
        workspace_id: { eq: OTHER_WORKSPACE_ID },
      },
    });
  });

  it("deduplicates candidate dataset IDs before querying and in the result", async () => {
    geocodingBindingGetAllMock.mockResolvedValueOnce([
      { datasetId: DATASET_IDS[0] },
      { datasetId: DATASET_IDS[0] },
    ]);

    const locatedIds = await getLocatedDatasetIds({
      datasetIds: [DATASET_IDS[0], DATASET_IDS[1], DATASET_IDS[0]],
      workspaceId: WORKSPACE_ID,
    });

    expect(geocodingBindingGetAllMock).toHaveBeenCalledWith({
      where: {
        dataset_id: { in: [DATASET_IDS[0], DATASET_IDS[1]] },
        workspace_id: { eq: WORKSPACE_ID },
      },
    });
    expect(locatedIds).toEqual([DATASET_IDS[0]]);
  });

  it("propagates errors when location settings cannot be read", async () => {
    geocodingBindingGetAllMock.mockRejectedValueOnce(
      new Error("location settings lookup failed"),
    );

    await expect(
      getLocatedDatasetIds({
        datasetIds: [DATASET_IDS[0]],
        workspaceId: WORKSPACE_ID,
      }),
    ).rejects.toThrow("location settings lookup failed");
  });
});

describe("getLocatedDatasetBindings", () => {
  it("short-circuits without querying when datasetIds is empty", async () => {
    const bindings = await getLocatedDatasetBindings({
      datasetIds: [],
      workspaceId: WORKSPACE_ID,
    });

    expect(bindings).toEqual([]);
    expect(geocodingBindingGetAllMock).not.toHaveBeenCalled();
  });

  it("returns fresh binding rows scoped by workspace with deduplicated dataset IDs", async () => {
    const binding = { datasetId: DATASET_IDS[0], id: "binding-1" };
    geocodingBindingGetAllMock.mockResolvedValueOnce([binding]);

    const bindings = await getLocatedDatasetBindings({
      datasetIds: [DATASET_IDS[0], DATASET_IDS[1], DATASET_IDS[0]],
      workspaceId: OTHER_WORKSPACE_ID,
    });

    expect(bindings).toEqual([binding]);
    expect(geocodingBindingGetAllMock).toHaveBeenCalledWith({
      where: {
        dataset_id: { in: [DATASET_IDS[0], DATASET_IDS[1]] },
        workspace_id: { eq: OTHER_WORKSPACE_ID },
      },
    });
  });
});
