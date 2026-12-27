import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearVirtualDatasetCaches } from "@/lib/datasets/clearVirtualDatasetCaches/clearVirtualDatasetCaches";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

const mocks = vi.hoisted(() => {
  return {
    getAll: vi.fn(),
    online: true,
    desktop: false,
    clearCachedDatasetRows: vi.fn(),
    invalidateDatasetRowQueries: vi.fn(),
  };
});

vi.mock("@avandar/browser-utils", async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import("@avandar/browser-utils")>()),
    getIsOnline: () => {
      return mocks.online;
    },
  };
});
vi.mock("$/platform/isDesktop", () => {
  return {
    isDesktop: () => {
      return mocks.desktop;
    },
  };
});
vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return {
    VirtualDatasetClient: {
      getAll: mocks.getAll,
      getClientName: () => {
        return "VirtualDatasetClient";
      },
    },
  };
});
vi.mock("@/views/DataManagerApp/DatasetMetaView/clearCachedDatasetRows", () => {
  return { clearCachedDatasetRows: mocks.clearCachedDatasetRows };
});
vi.mock(
  "@/views/DataManagerApp/DatasetMetaView/invalidateDatasetRowQueries/invalidateDatasetRowQueries",
  () => {
    return { invalidateDatasetRowQueries: mocks.invalidateDatasetRowQueries };
  },
);

const VIRTUAL_KEY = ["VirtualDatasetClient", "getAll", { where: {} }];
const SAVED = "11111111-1111-4111-8111-111111111111" as Dataset.Id;
const BUILT = "22222222-2222-4222-8222-222222222222" as Dataset.Id;
const OPTIONS = {
  datasetId: SAVED,
  userId: "44444444-4444-4444-8444-444444444444" as User.Id,
  workspaceId: "33333333-3333-4333-8333-333333333333" as Workspace.Id,
};
const MAP_KEY = [OPTIONS.workspaceId, "mapLayerData", "layer-1"];

function _seedQueryClient(): QueryClient {
  const queryClient = new QueryClient();
  queryClient.setQueryData(VIRTUAL_KEY, [{ rawSql: "old" }]);
  queryClient.setQueryData(MAP_KEY, { type: "rows" });
  queryClient.setQueryData(["DashboardClient", "getAll"], []);
  return queryClient;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.online = true;
  mocks.desktop = false;
  mocks.getAll.mockResolvedValue([
    { datasetId: SAVED, rawSql: "SELECT 1 AS n" },
    { datasetId: BUILT, rawSql: `SELECT * FROM "${SAVED}"` },
  ]);
});

describe("clearVirtualDatasetCaches", () => {
  it("clears the dataset's rows and the rows of what is built from it", async () => {
    await clearVirtualDatasetCaches({
      queryClient: _seedQueryClient(),
      ...OPTIONS,
    });
    expect(mocks.getAll).toHaveBeenCalledWith({
      where: { workspace_id: { eq: OPTIONS.workspaceId } },
    });
    expect(mocks.clearCachedDatasetRows).toHaveBeenCalledWith({
      ...OPTIONS,
      derivedDatasetIds: [BUILT],
    });
  });

  it("refreshes cached SQL after a desktop save while offline", async () => {
    mocks.online = false;
    mocks.desktop = true;
    const queryClient = _seedQueryClient();
    await clearVirtualDatasetCaches({ queryClient, ...OPTIONS });
    expect(
      await queryClient.ensureQueryData({
        queryKey: VIRTUAL_KEY,
        queryFn: async () => {
          return [{ rawSql: "saved" }];
        },
      }),
    ).toEqual([{ rawSql: "saved" }]);
  });

  it("keeps cached SQL after a browser save while offline", async () => {
    mocks.online = false;
    const queryClient = _seedQueryClient();
    await clearVirtualDatasetCaches({ queryClient, ...OPTIONS });
    expect(queryClient.getQueryData(VIRTUAL_KEY)).toEqual([{ rawSql: "old" }]);
  });

  it("forgets the cached SQL before it clears any rows", async () => {
    const queryClient = _seedQueryClient();
    mocks.clearCachedDatasetRows.mockImplementation(async () => {
      expect(queryClient.getQueryData(VIRTUAL_KEY)).toBeUndefined();
    });
    await clearVirtualDatasetCaches({ queryClient, ...OPTIONS });
    expect(mocks.clearCachedDatasetRows).toHaveBeenCalledOnce();
  });

  it("marks row and map layer queries stale and leaves the others alone", async () => {
    const queryClient = _seedQueryClient();
    await clearVirtualDatasetCaches({ queryClient, ...OPTIONS });
    expect(mocks.invalidateDatasetRowQueries).toHaveBeenCalledWith(queryClient);
    expect(queryClient.getQueryState(MAP_KEY)?.isInvalidated).toBe(true);
    expect(
      queryClient.getQueryState(["DashboardClient", "getAll"])?.isInvalidated,
    ).toBe(false);
  });

  it("still clears the dataset's own rows when the others cannot be read", async () => {
    mocks.getAll.mockRejectedValue(new Error("offline"));
    await expect(
      clearVirtualDatasetCaches({
        queryClient: _seedQueryClient(),
        ...OPTIONS,
      }),
    ).rejects.toThrow("offline");
    expect(mocks.clearCachedDatasetRows).toHaveBeenCalledWith({
      ...OPTIONS,
      derivedDatasetIds: [],
    });
    expect(mocks.invalidateDatasetRowQueries).toHaveBeenCalledOnce();
  });
});
