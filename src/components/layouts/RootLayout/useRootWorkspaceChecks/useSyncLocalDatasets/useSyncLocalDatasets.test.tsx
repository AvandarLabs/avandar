import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@/test-utils";
import { useSyncLocalDatasets } from "./useSyncLocalDatasets";
import type { ReactNode } from "react";

const { bulkDelete, cachedDatasets, getServerDatasets, localDatasets } =
  vi.hoisted(() => {
    return {
      bulkDelete: vi.fn(),
      cachedDatasets: [{ id: "listed" }],
      getServerDatasets: vi.fn(),
      localDatasets: [
        { datasetId: "listed" },
        { datasetId: "saved-but-unlisted" },
        { datasetId: "leftover" },
      ],
    };
  });

vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: () => {
      return { id: "user" };
    },
  };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace" };
    },
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      getAll: getServerDatasets,
      useGetAll: () => {
        return [cachedDatasets];
      },
    },
  };
});

vi.mock("@/clients/datasets/LocalDatasetClient/LocalDatasetClient", () => {
  return {
    LocalDatasetClient: {
      bulkDelete,
      getById: vi.fn().mockResolvedValue({}),
      useGetAll: () => {
        return [localDatasets];
      },
    },
  };
});

vi.mock("@/views/DataManagerApp/ResyncDatasetsBlock/ResyncDatasetsBlock", () => {
  return {
    ResyncDatasetsBlock: () => {
      return null;
    },
  };
});

async function renderSync(): Promise<void> {
  const queryClient = new QueryClient();
  renderHook(
    () => {
      useSyncLocalDatasets();
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => {
        return (
          <QueryClientProvider client={queryClient}>
            {children}
          </QueryClientProvider>
        );
      },
    },
  );
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  });
}

describe("useSyncLocalDatasets", () => {
  beforeEach(() => {
    bulkDelete.mockReset().mockResolvedValue(undefined);
    getServerDatasets.mockReset();
  });

  it("deletes only the unlisted local datasets the server does not hold", async () => {
    getServerDatasets.mockResolvedValue([
      { id: "listed" },
      { id: "saved-but-unlisted" },
    ]);

    await renderSync();

    expect(bulkDelete.mock.calls).toEqual([[{ ids: ["leftover"] }]]);
  });

  it("deletes nothing when the server cannot be read", async () => {
    getServerDatasets.mockRejectedValue(new TypeError("Failed to fetch"));

    await renderSync();

    expect(bulkDelete).not.toHaveBeenCalled();
  });
});
