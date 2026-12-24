import { makeArrayWithLength, sleep } from "@avandar/utils";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { act, renderHook } from "@/test-utils";
import { Logger } from "@/utils/Logger";
import { useSyncLocalDatasets } from "./useSyncLocalDatasets";

const { bulkDelete, cachedDatasets, getServerDatasets, localStore } =
  vi.hoisted(() => {
    const store: { datasets: Array<{ datasetId: string }> } = {
      datasets: [],
    };
    return {
      bulkDelete: vi.fn(),
      cachedDatasets: [{ id: "listed" }],
      getServerDatasets: vi.fn(),
      localStore: store,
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
        return [localStore.datasets];
      },
    },
  };
});

vi.mock(
  "@/views/DataManagerApp/ResyncDatasetsBlock/ResyncDatasetsBlock",
  () => {
    return {
      ResyncDatasetsBlock: () => {
        return null;
      },
    };
  },
);

function _makeLocalDatasets(
  ids: readonly string[],
): Array<{ datasetId: string }> {
  return ids.map((datasetId) => {
    return { datasetId };
  });
}

async function _flush(): Promise<void> {
  await act(async () => {
    await sleep(0);
  });
}

/**
 * Renders the hook and returns a way to hand it a reloaded local dataset list,
 * which runs the cleanup again unless it has stopped.
 */
async function _renderSync(): Promise<{
  reloadLocalDatasets: () => Promise<void>;
}> {
  const queryClient = new QueryClient();
  const { rerender } = renderHook(
    () => {
      useSyncLocalDatasets();
    },
    {
      wrapper: ({ children }) => {
        return (
          <QueryClientProvider client={queryClient}>
            {children}
          </QueryClientProvider>
        );
      },
    },
  );
  await _flush();
  return {
    reloadLocalDatasets: async () => {
      localStore.datasets = [...localStore.datasets];
      rerender();
      await _flush();
    },
  };
}

describe("useSyncLocalDatasets", () => {
  beforeEach(() => {
    bulkDelete.mockReset().mockResolvedValue(undefined);
    getServerDatasets.mockReset();
    localStore.datasets = _makeLocalDatasets([
      "listed",
      "saved-but-unlisted",
      "leftover",
    ]);
  });

  it("asks the server about only the unlisted ids of this workspace", async () => {
    getServerDatasets.mockResolvedValue([]);

    await _renderSync();

    expect(getServerDatasets.mock.calls).toEqual([
      [
        {
          where: {
            workspace_id: { eq: "workspace" },
            id: { in: ["saved-but-unlisted", "leftover"] },
          },
        },
      ],
    ]);
  });

  it("deletes only the unlisted local datasets the server does not hold", async () => {
    getServerDatasets.mockResolvedValue([{ id: "saved-but-unlisted" }]);

    await _renderSync();

    expect(bulkDelete.mock.calls).toEqual([[{ ids: ["leftover"] }]]);
  });

  it("stops cleaning up after a deletion", async () => {
    getServerDatasets.mockResolvedValue([]);
    const { reloadLocalDatasets } = await _renderSync();

    await reloadLocalDatasets();

    expect(getServerDatasets).toHaveBeenCalledTimes(1);
  });

  it("stops cleaning up, deleting nothing, when the server holds every unlisted dataset", async () => {
    getServerDatasets.mockResolvedValue([
      { id: "saved-but-unlisted" },
      { id: "leftover" },
    ]);
    const { reloadLocalDatasets } = await _renderSync();

    await reloadLocalDatasets();

    expect(getServerDatasets).toHaveBeenCalledTimes(1);
    expect(bulkDelete).not.toHaveBeenCalled();
  });

  it("deletes nothing when the server cannot be read", async () => {
    const warn = vi.spyOn(Logger, "warn").mockImplementation(() => {});
    onTestFinished(() => {
      warn.mockRestore();
    });
    getServerDatasets.mockRejectedValue(new TypeError("Failed to fetch"));
    const { reloadLocalDatasets } = await _renderSync();

    await reloadLocalDatasets();

    expect(bulkDelete).not.toHaveBeenCalled();
  });

  it("warns with the error when the server cannot be read", async () => {
    const error = new TypeError("Failed to fetch");
    const warn = vi.spyOn(Logger, "warn").mockImplementation(() => {});
    onTestFinished(() => {
      warn.mockRestore();
    });
    getServerDatasets.mockRejectedValue(error);

    await _renderSync();

    expect(warn.mock.calls).toEqual([
      ["Could not clean up leftover local datasets", { error }],
    ]);
  });

  it("reads the server again on the next reload after a failed read", async () => {
    const warn = vi.spyOn(Logger, "warn").mockImplementation(() => {});
    onTestFinished(() => {
      warn.mockRestore();
    });
    getServerDatasets.mockRejectedValue(new TypeError("Failed to fetch"));
    const { reloadLocalDatasets } = await _renderSync();

    await reloadLocalDatasets();

    expect(getServerDatasets).toHaveBeenCalledTimes(2);
  });

  it("asks about at most 100 ids per read", async () => {
    const ids = makeArrayWithLength(250).map((index) => {
      return `leftover-${index}`;
    });
    localStore.datasets = _makeLocalDatasets(ids);
    getServerDatasets.mockResolvedValue([]);

    await _renderSync();

    expect(
      getServerDatasets.mock.calls.map(([params]) => {
        return params.where.id.in;
      }),
    ).toEqual([ids.slice(0, 100), ids.slice(100, 200), ids.slice(200)]);
  });

  it("deletes the leftover datasets found across all reads", async () => {
    const ids = makeArrayWithLength(250).map((index) => {
      return `leftover-${index}`;
    });
    localStore.datasets = _makeLocalDatasets(ids);
    getServerDatasets.mockResolvedValue([]);

    await _renderSync();

    expect(bulkDelete.mock.calls).toEqual([[{ ids }]]);
  });

  it("deletes nothing when any one of several reads fails", async () => {
    localStore.datasets = _makeLocalDatasets(
      makeArrayWithLength(250).map((index) => {
        return `leftover-${index}`;
      }),
    );
    const warn = vi.spyOn(Logger, "warn").mockImplementation(() => {});
    onTestFinished(() => {
      warn.mockRestore();
    });
    getServerDatasets
      .mockResolvedValue([])
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new TypeError("Failed to fetch"));

    await _renderSync();

    expect(bulkDelete).not.toHaveBeenCalled();
  });
});
