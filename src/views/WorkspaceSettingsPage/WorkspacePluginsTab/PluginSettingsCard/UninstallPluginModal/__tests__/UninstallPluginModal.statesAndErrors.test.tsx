import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@/test-utils";
import {
  checkUninstallDataset,
  createDefaultUninstallRows,
  renderUninstallModal,
} from "./UninstallPluginModal.testFixtures";
import type {
  UninstallOutcomeStub,
  UninstallRowStub,
} from "./UninstallPluginModal.testFixtures";

const mocks = vi.hoisted(() => {
  return {
    rows: [] as UninstallRowStub[],
    hiddenCount: 0,
    isLoading: false,
    hasFailed: false,
    isRetrying: false,
    retry: vi.fn(),
    hasDependents: true,
    isLoadingDependents: false,
    uninstall: vi.fn(),
    keepOpen: vi.fn(),
    notifySuccess: vi.fn(),
    notifyWarning: vi.fn(),
    notifyError: vi.fn(),
    onClose: vi.fn(),
  };
});

vi.mock(
  "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginSettingsCard/UninstallPluginModal/useUninstallContentRows/useUninstallContentRows",
  () => {
    return {
      useUninstallContentRows: () => {
        return {
          rows: mocks.rows,
          hiddenCount: mocks.hiddenCount,
          isLoading: mocks.isLoading,
          hasFailed: mocks.hasFailed,
          isRetrying: mocks.isRetrying,
          retry: mocks.retry,
        };
      },
    };
  },
);
vi.mock(
  "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginSettingsCard/UninstallPluginModal/UninstallDatasetDependents/UninstallDatasetDependents",
  async () => {
    const { useReportDependentsLoading } =
      await import("@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginSettingsCard/UninstallPluginModal/useDependentsLoading/useDependentsLoading");
    return {
      UninstallDatasetDependents: ({ datasetId }: { datasetId: string }) => {
        useReportDependentsLoading({
          datasetId: datasetId as never,
          isLoading: mocks.isLoadingDependents,
        });
        return mocks.hasDependents ? (
          <p>{`dependents of ${datasetId}`}</p>
        ) : null;
      },
    };
  },
);
vi.mock(
  "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginSettingsCard/UninstallPluginModal/uninstallPluginAndDeleteDatasets/uninstallPluginAndDeleteDatasets",
  () => {
    return { uninstallPluginAndDeleteDatasets: mocks.uninstall };
  },
);
vi.mock(
  "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/useKeepModalOpenWhile",
  () => {
    return { useKeepModalOpenWhile: mocks.keepOpen };
  },
);
vi.mock("@/utils/notifications/notify", () => {
  return {
    notifySuccess: mocks.notifySuccess,
    notifyWarning: mocks.notifyWarning,
    notifyError: mocks.notifyError,
  };
});

describe("UninstallPluginModal async and failure states", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rows = createDefaultUninstallRows();
    mocks.hiddenCount = 0;
    mocks.isLoading = false;
    mocks.hasFailed = false;
    mocks.isRetrying = false;
    mocks.hasDependents = true;
    mocks.isLoadingDependents = false;
    mocks.uninstall.mockImplementation(
      async ({ datasetIds }: { datasetIds: string[] }) => {
        return {
          deletedDatasetIds: datasetIds,
          refusedDatasetIds: [],
          incompleteDatasetIds: [],
          unreadDatasetIds: [],
        };
      },
    );
  });

  describe("while what reads a checked dataset loads", () => {
    beforeEach(() => {
      mocks.isLoadingDependents = true;
    });

    it("keeps the confirm button disabled", () => {
      renderUninstallModal(mocks.onClose);

      checkUninstallDataset("Mozambique districts");

      expect(
        screen.getByRole("button", { name: "Uninstall and delete 1 dataset" }),
      ).toBeDisabled();
    });

    it("enables the confirm button once it has loaded", () => {
      const { rerenderModal } = renderUninstallModal(mocks.onClose);
      checkUninstallDataset("Mozambique districts");

      mocks.isLoadingDependents = false;
      rerenderModal();

      expect(
        screen.getByRole("button", { name: "Uninstall and delete 1 dataset" }),
      ).toBeEnabled();
    });

    it("enables the confirm button when the dataset is unchecked", () => {
      renderUninstallModal(mocks.onClose);
      checkUninstallDataset("Mozambique districts");

      checkUninstallDataset("Mozambique districts");

      expect(screen.getByRole("button", { name: "Uninstall" })).toBeEnabled();
    });

    it("does not wait for a dataset that is not checked", () => {
      renderUninstallModal(mocks.onClose);

      expect(screen.getByRole("button", { name: "Uninstall" })).toBeEnabled();
    });
  });

  describe("when a lookup of the datasets failed", () => {
    beforeEach(() => {
      mocks.hasFailed = true;
      mocks.rows = [];
    });

    it("says the datasets could not be loaded, in an alert", () => {
      renderUninstallModal(mocks.onClose);

      expect(screen.getByRole("alert")).toHaveTextContent(
        "We could not load the datasets this plugin imported.",
      );
    });

    it("asks to look the datasets up again when Retry is pressed", () => {
      renderUninstallModal(mocks.onClose);

      fireEvent.click(screen.getByRole("button", { name: "Retry" }));

      expect(mocks.retry).toHaveBeenCalledTimes(1);
    });

    it("claims neither unseen datasets nor datasets only an admin can delete", () => {
      mocks.hiddenCount = 2;
      mocks.rows = [
        {
          datasetId: "dataset-facilities",
          name: "Health facilities",
          canDelete: false,
        },
      ];

      renderUninstallModal(mocks.onClose);

      expect(screen.queryByText(/you can't see/)).not.toBeInTheDocument();
      expect(
        screen.queryByText(/Only a dataset admin/),
      ).not.toBeInTheDocument();
      expect(screen.queryByRole("group")).not.toBeInTheDocument();
    });

    it("offers an enabled uninstall that keeps every dataset", () => {
      renderUninstallModal(mocks.onClose);

      expect(
        screen.getByRole("button", { name: "Uninstall and keep all datasets" }),
      ).toBeEnabled();
    });

    it("says every dataset stays in Data Sources", () => {
      renderUninstallModal(mocks.onClose);

      expect(
        screen.getByText("Every dataset it imported stays in Data Sources."),
      ).toBeInTheDocument();
    });

    it("leaves out the note about unchecked datasets", () => {
      renderUninstallModal(mocks.onClose);

      expect(
        screen.queryByText("Unchecked datasets stay in Data Sources."),
      ).not.toBeInTheDocument();
    });

    it("deletes no dataset on confirm, even for one that was checked before the failure", async () => {
      mocks.hasFailed = false;
      mocks.rows = [
        {
          datasetId: "dataset-districts",
          name: "Mozambique districts",
          canDelete: true,
        },
      ];
      const { rerenderModal } = renderUninstallModal(mocks.onClose);
      checkUninstallDataset("Mozambique districts");
      mocks.hasFailed = true;
      rerenderModal();

      fireEvent.click(
        screen.getByRole("button", { name: "Uninstall and keep all datasets" }),
      );

      await waitFor(() => {
        expect(mocks.uninstall).toHaveBeenCalledWith({
          installationId: "installation-1",
          datasetIds: [],
        });
      });
    });

    it("keeps the alert, a loading Retry and the keep-all confirm, disabled, while the retry runs", () => {
      mocks.isRetrying = true;
      mocks.hasFailed = false;
      mocks.isLoading = true;

      renderUninstallModal(mocks.onClose);

      expect(screen.getByRole("alert")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Retry" })).toHaveAttribute(
        "data-loading",
        "true",
      );
      expect(
        screen.getByRole("button", { name: "Uninstall and keep all datasets" }),
      ).toBeDisabled();
      expect(
        screen.queryByRole("status", { name: "Loading datasets" }),
      ).not.toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent(
        "Loading the datasets this plugin imported.",
      );
    });

    it("moves focus to the status when Retry is pressed, since the button is replaced", () => {
      renderUninstallModal(mocks.onClose);

      fireEvent.click(screen.getByRole("button", { name: "Retry" }));

      expect(screen.getByRole("status")).toHaveFocus();
    });

    it("shows the list again and announces it once the retry succeeds", () => {
      const { rerenderModal } = renderUninstallModal(mocks.onClose);
      mocks.hasFailed = false;
      mocks.isRetrying = true;
      mocks.isLoading = true;
      rerenderModal();

      mocks.isRetrying = false;
      mocks.isLoading = false;
      mocks.rows = [
        {
          datasetId: "dataset-districts",
          name: "Mozambique districts",
          canDelete: true,
        },
      ];
      rerenderModal();

      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(
        screen.getByRole("checkbox", { name: "Delete Mozambique districts" }),
      ).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Uninstall" })).toBeEnabled();
      expect(screen.getByRole("status")).toHaveTextContent(
        "The datasets this plugin imported are loaded.",
      );
    });
  });

  describe("when the uninstall fails and the modal stays open", () => {
    beforeEach(() => {
      mocks.uninstall.mockRejectedValue(new Error("rpc failed"));
    });

    it("returns focus to the confirm button, which was disabled while running", async () => {
      renderUninstallModal(mocks.onClose);

      fireEvent.click(screen.getByRole("button", { name: "Uninstall" }));

      await waitFor(() => {
        expect(mocks.notifyError).toHaveBeenCalled();
      });
      await waitFor(() => {
        expect(screen.getByRole("button", { name: "Uninstall" })).toHaveFocus();
      });
      expect(mocks.onClose).not.toHaveBeenCalled();
    });
  });

  describe("while the uninstall runs", () => {
    let finish: (value: UninstallOutcomeStub) => void = () => {};

    beforeEach(() => {
      mocks.uninstall.mockReturnValue(
        new Promise((resolve) => {
          finish = resolve;
        }),
      );
    });

    afterEach(async () => {
      finish({
        deletedDatasetIds: [],
        refusedDatasetIds: [],
        incompleteDatasetIds: [],
        unreadDatasetIds: [],
      });
      await waitFor(() => {
        expect(mocks.onClose).toHaveBeenCalled();
      });
    });

    it("keeps the modal open", async () => {
      renderUninstallModal(mocks.onClose);

      fireEvent.click(screen.getByRole("button", { name: "Uninstall" }));

      await waitFor(() => {
        expect(mocks.keepOpen).toHaveBeenLastCalledWith(true, "modal-1");
      });
    });

    it("disables Cancel", async () => {
      renderUninstallModal(mocks.onClose);

      fireEvent.click(screen.getByRole("button", { name: "Uninstall" }));

      await waitFor(() => {
        expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
      });
    });

    it("shows the confirm button loading and disabled", async () => {
      renderUninstallModal(mocks.onClose);

      fireEvent.click(screen.getByRole("button", { name: "Uninstall" }));

      await waitFor(() => {
        expect(
          screen.getByRole("button", { name: "Uninstall" }),
        ).toBeDisabled();
      });
      expect(screen.getByRole("button", { name: "Uninstall" })).toHaveAttribute(
        "data-loading",
        "true",
      );
    });

    it("disables the dataset checkboxes", async () => {
      renderUninstallModal(mocks.onClose);
      checkUninstallDataset("Mozambique districts");

      fireEvent.click(
        screen.getByRole("button", { name: "Uninstall and delete 1 dataset" }),
      );

      await waitFor(() => {
        expect(
          screen.getByRole("checkbox", { name: "Delete Mozambique provinces" }),
        ).toBeDisabled();
      });
    });
  });
});
