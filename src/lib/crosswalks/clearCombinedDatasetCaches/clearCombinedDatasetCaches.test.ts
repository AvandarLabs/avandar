import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

const mocks = vi.hoisted(() => {
  return {
    clearVirtualDatasetCaches: vi.fn(),
    invalidateCrosswalkQueries: vi.fn(() => {
      return Promise.resolve();
    }),
  };
});

function _named(name: string) {
  return {
    getClientName: () => {
      return name;
    },
  };
}

vi.mock(
  "@/lib/datasets/clearVirtualDatasetCaches/clearVirtualDatasetCaches",
  () => {
    return { clearVirtualDatasetCaches: mocks.clearVirtualDatasetCaches };
  },
);
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: _named("DatasetClient") };
});
vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return { DatasetColumnClient: _named("DatasetColumnClient") };
});
vi.mock("@/clients/dataDictionaries/DictionaryBindingClient", () => {
  return { DictionaryBindingClient: _named("DictionaryBindingClient") };
});
vi.mock(
  "@/views/DataManagerApp/CrosswalkView/invalidateCrosswalkQueries",
  () => {
    return { invalidateCrosswalkQueries: mocks.invalidateCrosswalkQueries };
  },
);

const { clearCombinedDatasetCaches } =
  await import("@/lib/crosswalks/clearCombinedDatasetCaches/clearCombinedDatasetCaches");

const OPTIONS = {
  datasetId: "11111111-1111-4111-8111-111111111111" as Dataset.Id,
  userId: "44444444-4444-4444-8444-444444444444" as User.Id,
  workspaceId: "33333333-3333-4333-8333-333333333333" as Workspace.Id,
};

function _seedQueryClient(): QueryClient {
  const queryClient = new QueryClient();
  [
    "DatasetClient",
    "DatasetColumnClient",
    "DictionaryBindingClient",
    "DashboardClient",
  ].forEach((name) => {
    queryClient.setQueryData([name, "getAll"], []);
  });
  return queryClient;
}

describe("clearCombinedDatasetCaches", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("clears the rows of the combined dataset and of what is built from it", async () => {
    const queryClient = _seedQueryClient();
    await clearCombinedDatasetCaches({ queryClient, ...OPTIONS });

    expect(mocks.clearVirtualDatasetCaches).toHaveBeenCalledWith({
      queryClient,
      ...OPTIONS,
    });
  });

  it("marks the dataset, its columns, its bindings, and the crosswalks stale", async () => {
    const queryClient = _seedQueryClient();
    await clearCombinedDatasetCaches({ queryClient, ...OPTIONS });

    ["DatasetClient", "DatasetColumnClient", "DictionaryBindingClient"].forEach(
      (name) => {
        expect(queryClient.getQueryState([name, "getAll"])?.isInvalidated).toBe(
          true,
        );
      },
    );
    expect(
      queryClient.getQueryState(["DashboardClient", "getAll"])?.isInvalidated,
    ).toBe(false);
    expect(mocks.invalidateCrosswalkQueries).toHaveBeenCalledWith(queryClient);
  });

  it("still marks them stale when the rows cannot be cleared", async () => {
    mocks.clearVirtualDatasetCaches.mockRejectedValueOnce(new Error("offline"));
    const queryClient = _seedQueryClient();
    await expect(
      clearCombinedDatasetCaches({ queryClient, ...OPTIONS }),
    ).rejects.toThrow("offline");
    expect(
      queryClient.getQueryState(["DatasetClient", "getAll"])?.isInvalidated,
    ).toBe(true);
    expect(mocks.invalidateCrosswalkQueries).toHaveBeenCalledWith(queryClient);
  });
});
