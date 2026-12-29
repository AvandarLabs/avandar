import { QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { act, renderHook, TestProviders, waitFor } from "@/test-utils";
import { useSaveOverDataset } from "@/views/DataExplorerApp/DataExplorerSaveMenu/useSaveOverDataset/useSaveOverDataset";
import type { SaveOverDatasetOptions } from "@/views/DataExplorerApp/DataExplorerSaveMenu/useSaveOverDataset/useSaveOverDataset";
import type { ReactNode } from "react";

const mocks = vi.hoisted(() => {
  return {
    update: vi.fn(),
    clearVirtualDatasetCaches: vi.fn(),
    notifyError: vi.fn(),
    notifySuccess: vi.fn(),
    loggerError: vi.fn(),
    online: true,
    desktop: false,
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      QueryKeys: {
        getAll: () => {
          return ["DatasetClient", "getAll"];
        },
      },
    },
  };
});
vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return { VirtualDatasetClient: { update: mocks.update } };
});
vi.mock(
  "@/lib/datasets/clearVirtualDatasetCaches/clearVirtualDatasetCaches",
  () => {
    return { clearVirtualDatasetCaches: mocks.clearVirtualDatasetCaches };
  },
);
vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: () => {
      return { id: "user-1" };
    },
  };
});
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace-1" };
    },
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
vi.mock("@/utils/Logger", () => {
  return { Logger: { error: mocks.loggerError } };
});
vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: mocks.notifyError, notifySuccess: mocks.notifySuccess };
});

const OPTIONS = {
  datasetId: "dataset-1",
  datasetName: "Clinics by county",
  virtualDatasetId: "virtual-1",
  rawSql: "SELECT 1 AS n",
} as SaveOverDatasetOptions;

function _Providers({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <QueryClientProvider client={AvaQueryClient}>
      <TestProviders>{children}</TestProviders>
    </QueryClientProvider>
  );
}

function _save(): void {
  const { result } = renderHook(useSaveOverDataset, { wrapper: _Providers });
  act(() => {
    result.current[0](OPTIONS);
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.update.mockResolvedValue({ id: "virtual-1" });
  mocks.clearVirtualDatasetCaches.mockResolvedValue(undefined);
  mocks.online = true;
  mocks.desktop = false;
});

const UNCONFIRMED_TITLE =
  "We could not confirm that Clinics by county was saved";

const RETRY_MESSAGE =
  "Your changes may not have been saved. Try choosing Save: Clinics by county from the Save menu again in a moment. This updates the same dataset, so it will not create a copy.";

describe("useSaveOverDataset", () => {
  it("saves the SQL, then clears the cached rows", async () => {
    _save();
    await waitFor(() => {
      expect(mocks.notifySuccess).toHaveBeenCalledWith("Dataset saved.");
    });
    expect(mocks.update).toHaveBeenCalledWith({
      id: "virtual-1",
      data: { rawSql: "SELECT 1 AS n" },
    });
    const [clearOptions] = mocks.clearVirtualDatasetCaches.mock.calls[0]!;
    expect(clearOptions).toMatchObject({
      datasetId: "dataset-1",
      userId: "user-1",
      workspaceId: "workspace-1",
    });
    // Identity, not equality: any two query clients compare as deeply equal.
    expect(clearOptions.queryClient).toBe(AvaQueryClient);
    expect(mocks.update.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.clearVirtualDatasetCaches.mock.invocationCallOrder[0]!,
    );
    expect(mocks.notifyError).not.toHaveBeenCalled();
  });

  it("reports a save as done when only the clearing fails", async () => {
    mocks.clearVirtualDatasetCaches.mockRejectedValue(new Error("offline"));
    _save();
    await waitFor(() => {
      expect(mocks.notifySuccess).toHaveBeenCalledWith("Dataset saved.");
    });
    expect(mocks.notifyError).toHaveBeenCalledWith(
      "Clinics by county was saved, but this device may still show its old rows. Reload the page to refresh them.",
    );
  });

  it("clears nothing when the save itself fails", async () => {
    mocks.update.mockRejectedValue(new Error("no access"));
    _save();
    await waitFor(() => {
      expect(mocks.notifyError).toHaveBeenCalled();
    });
    expect(mocks.clearVirtualDatasetCaches).not.toHaveBeenCalled();
    expect(mocks.notifySuccess).not.toHaveBeenCalled();
  });

  it("logs the original error when the save fails", async () => {
    const saveError = new Error("TypeError: Failed to fetch");
    mocks.update.mockRejectedValue(saveError);
    _save();
    await waitFor(() => {
      expect(mocks.loggerError).toHaveBeenCalledWith(saveError, {
        devMsg: "Saving over a dataset failed",
      });
    });
  });

  it.each(["PGRST116", "42501"])(
    "says the dataset was not saved and who can help when the database answers %s",
    async (code) => {
      const saveError = { code, message: "database error text" };
      mocks.update.mockRejectedValue(saveError);
      _save();
      await waitFor(() => {
        expect(mocks.notifyError).toHaveBeenCalledWith({
          title: "Clinics by county was not saved",
          message:
            "You may not have permission to edit this dataset, or it may have been deleted. If it is still in Data Sources, ask a workspace admin for edit access.",
        });
      });
      expect(mocks.loggerError).toHaveBeenCalledWith(saveError, {
        devMsg: "Saving over a dataset failed",
      });
    },
  );

  it("tells an offline web user to reconnect, then save again", async () => {
    mocks.online = false;
    mocks.update.mockRejectedValue(new Error("TypeError: Failed to fetch"));
    _save();
    await waitFor(() => {
      expect(mocks.notifyError).toHaveBeenCalledWith({
        title: UNCONFIRMED_TITLE,
        message:
          "You're offline. Reconnect to the internet, then choose Save: Clinics by county from the Save menu again. This updates the same dataset, so it will not create a copy.",
      });
    });
  });

  it("names no cause when an online web save fails without a known code", async () => {
    mocks.update.mockRejectedValue(
      Object.assign(new Error("database error text"), { code: "XX000" }),
    );
    _save();
    await waitFor(() => {
      expect(mocks.notifyError).toHaveBeenCalledWith({
        title: UNCONFIRMED_TITLE,
        message: RETRY_MESSAGE,
      });
    });
  });

  it("does not mention the internet when an offline desktop save fails", async () => {
    mocks.desktop = true;
    mocks.online = false;
    mocks.update.mockRejectedValue(new Error("update found no row"));
    _save();
    await waitFor(() => {
      expect(mocks.notifyError).toHaveBeenCalledWith({
        title: UNCONFIRMED_TITLE,
        message: RETRY_MESSAGE,
      });
    });
  });
});
