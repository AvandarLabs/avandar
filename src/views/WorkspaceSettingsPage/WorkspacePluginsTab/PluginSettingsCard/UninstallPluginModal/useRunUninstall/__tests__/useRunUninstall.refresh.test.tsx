import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { PluginContentImportClient } from "@/clients/plugins/PluginContentImportClient/PluginContentImportClient";
import { PluginDataSlotBindingClient } from "@/clients/plugins/PluginDataSlotBindingClient/PluginDataSlotBindingClient";
import { PluginInstallationClient } from "@/clients/plugins/PluginInstallationClient/PluginInstallationClient";
import { act, renderHook } from "@/test-utils";
import { Logger } from "@/utils/Logger";
import { useRunUninstall } from "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginSettingsCard/UninstallPluginModal/useRunUninstall/useRunUninstall";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { PluginInstallation } from "$/models/PluginInstallation/PluginInstallation";
import type { UninstallContentRow } from "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginSettingsCard/UninstallPluginModal/useUninstallContentRows/useUninstallContentRows";
import type { ReactNode } from "react";

const mocks = vi.hoisted(() => {
  return {
    uninstall: vi.fn(),
    notifySuccess: vi.fn(),
    notifyWarning: vi.fn(),
    notifyError: vi.fn(),
    onDone: vi.fn(),
  };
});

vi.mock(
  "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginSettingsCard/UninstallPluginModal/uninstallPluginAndDeleteDatasets/uninstallPluginAndDeleteDatasets",
  () => {
    return { uninstallPluginAndDeleteDatasets: mocks.uninstall };
  },
);
vi.mock("@/utils/notifications/notify", () => {
  return {
    notifySuccess: mocks.notifySuccess,
    notifyWarning: mocks.notifyWarning,
    notifyError: mocks.notifyError,
  };
});

const loggerError = vi.spyOn(Logger, "error");
const INSTALLATION_ID = "installation-1" as PluginInstallation.Id;
const ROWS: UninstallContentRow[] = [
  {
    datasetId: "dataset-districts" as Dataset.Id,
    name: "Mozambique districts",
    canDelete: true,
  },
];

function _renderRunUninstall(): {
  queryClient: QueryClient;
  run: (datasetIds?: readonly Dataset.Id[]) => Promise<void>;
} {
  const queryClient = new QueryClient();
  const { result } = renderHook(
    () => {
      return useRunUninstall({
        pluginName: "Mozambique",
        installationId: INSTALLATION_ID,
        rows: ROWS,
        onDone: mocks.onDone,
      });
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => {
        return (
          <I18nProvider i18n={i18n}>
            <QueryClientProvider client={queryClient}>
              {children}
            </QueryClientProvider>
          </I18nProvider>
        );
      },
    },
  );
  return {
    queryClient,
    run: async (datasetIds: readonly Dataset.Id[] = []) => {
      await act(async () => {
        await result.current.run(datasetIds);
      });
    },
  };
}

describe("useRunUninstall query refresh", () => {
  const expectedQueryKeys = [
    PluginInstallationClient.QueryKeys.getAll(),
    PluginContentImportClient.QueryKeys.getAll(),
    PluginDataSlotBindingClient.QueryKeys.getAll(),
    DatasetClient.QueryKeys.getAll(),
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    loggerError.mockImplementation(() => {});
    mocks.uninstall.mockImplementation(
      async ({ datasetIds }: { datasetIds: Dataset.Id[] }) => {
        return {
          deletedDatasetIds: datasetIds,
          refusedDatasetIds: [],
          incompleteDatasetIds: [],
          unreadDatasetIds: [],
        };
      },
    );
  });

  it("invalidates the plugin and dataset lists after a successful run", async () => {
    const { queryClient, run } = _renderRunUninstall();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");

    await run();

    expectedQueryKeys.forEach((queryKey) => {
      expect(invalidate).toHaveBeenCalledWith({ queryKey });
    });
  });

  it("finishes the uninstall when refreshing the lists rejects", async () => {
    const { queryClient, run } = _renderRunUninstall();
    vi.spyOn(queryClient, "invalidateQueries").mockRejectedValue(
      new Error("refetch failed"),
    );

    await run();

    expect(mocks.onDone).toHaveBeenCalledTimes(1);
  });

  it("logs a refresh that rejects", async () => {
    const { queryClient, run } = _renderRunUninstall();
    const refreshError = new Error("refetch failed");
    vi.spyOn(queryClient, "invalidateQueries").mockRejectedValue(refreshError);

    await run();

    expect(loggerError).toHaveBeenCalledWith(
      "Could not refresh the lists after an uninstall",
      { error: refreshError },
    );
  });

  it("still reports the uninstall error when refreshing the lists also rejects", async () => {
    mocks.uninstall.mockRejectedValue(new Error("network down"));
    const { queryClient, run } = _renderRunUninstall();
    vi.spyOn(queryClient, "invalidateQueries").mockRejectedValue(
      new Error("refetch failed"),
    );

    await run();

    expect(mocks.notifyError).toHaveBeenCalledWith({
      title: "Could not update Mozambique",
      message: "Something went wrong while uninstalling. Try again.",
    });
  });

  it("waits for the refreshed lists before it calls onDone", async () => {
    const { queryClient, run } = _renderRunUninstall();
    let finishRefresh: () => void = () => {};
    vi.spyOn(queryClient, "invalidateQueries").mockReturnValue(
      new Promise<void>((resolve) => {
        finishRefresh = resolve;
      }),
    );

    const running = run();
    await vi.waitFor(() => {
      expect(queryClient.invalidateQueries).toHaveBeenCalled();
    });
    expect(mocks.onDone).not.toHaveBeenCalled();

    finishRefresh();
    await running;

    expect(mocks.onDone).toHaveBeenCalledTimes(1);
  });

  it("invalidates them when the uninstall fails, so a deleted install is not shown", async () => {
    mocks.uninstall.mockRejectedValue(new Error("could not verify"));
    const { queryClient, run } = _renderRunUninstall();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");

    await run();

    expectedQueryKeys.forEach((queryKey) => {
      expect(invalidate).toHaveBeenCalledWith({ queryKey });
    });
  });
});
