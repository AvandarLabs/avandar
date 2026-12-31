import { where } from "@avandar/utils";
import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { clearVirtualDatasetCaches } from "@/lib/datasets/clearVirtualDatasetCaches/clearVirtualDatasetCaches";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

const mocks = vi.hoisted(() => {
  return {
    getAll: vi.fn(),
    datasets: vi.fn(),
    persistedIds: vi.fn(),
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
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      QueryKeys: {
        getAll: (params: unknown) => {
          return ["DatasetClient", "getAll", params];
        },
      },
      withCache: () => {
        return {
          withEnsureQueryData: () => {
            return { getAll: mocks.datasets };
          },
        };
      },
    },
  };
});
vi.mock(
  "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCacheEviction/DexieRelationCacheEviction",
  () => {
    return {
      DexieRelationCacheEviction: {
        getVirtualDatasetIdsFromPrincipal: mocks.persistedIds,
      },
    };
  },
);
vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return {
    VirtualDatasetClient: {
      QueryKeys: {
        getAll: (params: unknown) => {
          return ["VirtualDatasetClient", "getAll", params];
        },
      },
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
const PERSISTED = "55555555-5555-4555-8555-555555555555" as Dataset.Id;
const PHYSICAL = "66666666-6666-4666-8666-666666666666" as Dataset.Id;
const DATASET_KEY = [
  "DatasetClient",
  "getAll",
  { where: { workspace_id: { eq: OPTIONS.workspaceId } } },
];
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
  mocks.datasets.mockReset();
  mocks.persistedIds.mockReset();
  mocks.persistedIds.mockResolvedValue([PERSISTED]);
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

  it("clears workspace and persisted virtual dataset IDs when reading virtual SQL fails", async () => {
    mocks.getAll.mockRejectedValue(new Error("offline"));
    const queryClient = _seedQueryClient();
    queryClient.setQueryData(DATASET_KEY, [
      { id: PHYSICAL, sourceType: "csv" },
      { id: SAVED, sourceType: "virtual" },
      { id: BUILT, sourceType: "virtual" },
    ]);
    await expect(
      clearVirtualDatasetCaches({ queryClient, ...OPTIONS }),
    ).resolves.toBeUndefined();
    expect(mocks.clearCachedDatasetRows).toHaveBeenCalledWith({
      ...OPTIONS,
      derivedDatasetIds: [BUILT, PERSISTED],
    });
    expect(mocks.invalidateDatasetRowQueries).toHaveBeenCalledWith(queryClient);
    expect(queryClient.getQueryState(MAP_KEY)?.isInvalidated).toBe(true);
  });

  it("clears persisted virtual dataset IDs and rejects when both SQL and dataset list reads fail", async () => {
    const error = new Error("SQL failed");
    mocks.getAll.mockRejectedValue(error);
    mocks.datasets.mockRejectedValue(new Error("list failed"));
    const queryClient = _seedQueryClient();
    await expect(
      clearVirtualDatasetCaches({ queryClient, ...OPTIONS }),
    ).rejects.toBe(error);
    expect(mocks.clearCachedDatasetRows).toHaveBeenCalledWith({
      ...OPTIONS,
      derivedDatasetIds: [PERSISTED],
    });
    expect(mocks.invalidateDatasetRowQueries).toHaveBeenCalledWith(queryClient);
    expect(queryClient.getQueryState(MAP_KEY)?.isInvalidated).toBe(true);
  });

  it("clears persisted virtual dataset IDs when the workspace list is unavailable offline", async () => {
    mocks.online = false;
    mocks.getAll.mockRejectedValue(new Error("offline"));
    const queryClient = _seedQueryClient();
    await expect(
      clearVirtualDatasetCaches({ queryClient, ...OPTIONS }),
    ).rejects.toThrow("offline");
    expect(mocks.datasets).not.toHaveBeenCalled();
    expect(mocks.clearCachedDatasetRows).toHaveBeenCalledWith({
      ...OPTIONS,
      derivedDatasetIds: [PERSISTED],
    });
  });
  it("clears persisted virtual dataset IDs when the workspace query is paused", async () => {
    const error = new Error("SQL failed");
    mocks.getAll.mockRejectedValue(error);
    const queryClient = _seedQueryClient();
    const query = queryClient.getQueryCache().build(queryClient, {
      queryKey: DATASET_KEY,
      queryFn: mocks.datasets,
    });
    query.setState({ fetchStatus: "paused" });
    await expect(
      clearVirtualDatasetCaches({ queryClient, ...OPTIONS }),
    ).rejects.toBe(error);
    expect(mocks.datasets).not.toHaveBeenCalled();
    expect(mocks.clearCachedDatasetRows).toHaveBeenCalledWith({
      ...OPTIONS,
      derivedDatasetIds: [PERSISTED],
    });
    expect(queryClient.getQueryState(MAP_KEY)?.isInvalidated).toBe(true);
  });
});

it.each([
  [
    "updates a paused query from the fresh workspace read when it succeeds",
    false,
  ],
  [
    "updates a paused query from the saved virtual record when the workspace read fails",
    true,
  ],
])("%s", async (_, failsWorkspaceRead) => {
  const queryClient = _seedQueryClient();
  const key = VirtualDatasetClient.QueryKeys.getAll(
    where("dataset_id", "in", [SAVED]),
  );
  queryClient.setQueryData(key, [
    { datasetId: SAVED, rawSql: "SELECT 0 AS n" },
  ]);
  const query = queryClient
    .getQueryCache()
    .find({ queryKey: key, exact: true })!;
  query.setState({ fetchStatus: "paused" });
  const savedVirtualDataset = createPartialDoubleForTest<VirtualDataset.T>({
    datasetId: SAVED,
    rawSql: "SELECT 2 AS n",
  });
  if (failsWorkspaceRead) {
    mocks.getAll.mockRejectedValue(new Error("SQL failed"));
    queryClient.setQueryData(DATASET_KEY, [
      { id: SAVED, sourceType: "virtual" },
      { id: BUILT, sourceType: "virtual" },
    ]);
  }
  await clearVirtualDatasetCaches({
    queryClient,
    ...OPTIONS,
    ...(failsWorkspaceRead ? { savedVirtualDataset } : {}),
  });
  expect(queryClient.getQueryData(key)).toEqual([
    {
      datasetId: SAVED,
      rawSql: failsWorkspaceRead ? "SELECT 2 AS n" : "SELECT 1 AS n",
    },
  ]);
  expect(query.state.fetchStatus).toBe("paused");
});

it("rejects a clear with a paused SQL record and no saved record", async () => {
  const queryClient = _seedQueryClient();
  const key = VirtualDatasetClient.QueryKeys.getAll(
    where("dataset_id", "in", [SAVED]),
  );
  queryClient.setQueryData(key, [
    { datasetId: SAVED, rawSql: "SELECT 0 AS n" },
  ]);
  queryClient
    .getQueryCache()
    .find({ queryKey: key, exact: true })!
    .setState({ fetchStatus: "paused" });
  mocks.getAll.mockResolvedValue([]);
  await expect(
    clearVirtualDatasetCaches({ queryClient, ...OPTIONS }),
  ).rejects.toThrow();
  expect(mocks.clearCachedDatasetRows).toHaveBeenCalledOnce();
});
