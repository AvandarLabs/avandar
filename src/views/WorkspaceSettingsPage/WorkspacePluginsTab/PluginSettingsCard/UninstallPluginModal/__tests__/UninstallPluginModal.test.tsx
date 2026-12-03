import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@/test-utils";
import {
  checkUninstallDataset,
  createDefaultUninstallRows,
  renderUninstallModal,
} from "./UninstallPluginModal.testFixtures";
import type { UninstallRowStub } from "./UninstallPluginModal.testFixtures";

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
// The stand-in reports through the real context, as the real row does.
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

describe("UninstallPluginModal", () => {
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

  it("starts with every dataset kept", () => {
    renderUninstallModal(mocks.onClose);

    screen.getAllByRole("checkbox").forEach((checkbox) => {
      expect(checkbox).not.toBeChecked();
    });
    expect(screen.getByRole("button", { name: "Uninstall" })).toBeEnabled();
  });

  it("gives a dataset the user cannot delete no checkbox", () => {
    renderUninstallModal(mocks.onClose);

    expect(
      screen.queryByRole("checkbox", { name: "Delete Health facilities" }),
    ).not.toBeInTheDocument();
  });

  it("says why a dataset the user cannot delete is kept", () => {
    renderUninstallModal(mocks.onClose);

    expect(
      screen.getByText("Kept. Only a dataset admin can delete it."),
    ).toBeInTheDocument();
  });

  it("names the list of datasets by the heading above it", () => {
    renderUninstallModal(mocks.onClose);

    expect(
      screen.getByRole("group", { name: "Datasets it imported" }),
    ).toBeInTheDocument();
  });

  it("counts the datasets the user cannot see", () => {
    mocks.hiddenCount = 2;

    renderUninstallModal(mocks.onClose);

    expect(
      screen.getByText("2 more datasets you can't see stay."),
    ).toBeInTheDocument();
  });

  it("shows a loader and no list while the datasets load", () => {
    mocks.isLoading = true;

    renderUninstallModal(mocks.onClose);

    expect(
      screen.getByRole("status", { name: "Loading datasets" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("disables the confirm button while the datasets load", () => {
    mocks.isLoading = true;

    renderUninstallModal(mocks.onClose);

    expect(screen.getByRole("button", { name: "Uninstall" })).toBeDisabled();
  });

  it("leaves out the list when the plugin imported no datasets", () => {
    mocks.rows = [];

    renderUninstallModal(mocks.onClose);

    expect(screen.queryByRole("group")).not.toBeInTheDocument();
  });

  it("says unchecked datasets stay when one can be deleted", () => {
    renderUninstallModal(mocks.onClose);

    expect(
      screen.getByText("Unchecked datasets stay in Data Sources."),
    ).toBeInTheDocument();
  });

  it("leaves out the note that unchecked datasets stay when none can be deleted", () => {
    mocks.rows = [
      {
        datasetId: "dataset-facilities",
        name: "Health facilities",
        canDelete: false,
      },
    ];

    renderUninstallModal(mocks.onClose);

    expect(
      screen.queryByText("Unchecked datasets stay in Data Sources."),
    ).not.toBeInTheDocument();
  });

  it("hides what reads a dataset until it is checked", () => {
    renderUninstallModal(mocks.onClose);

    expect(
      screen.queryByText("dependents of dataset-districts"),
    ).not.toBeInTheDocument();
  });

  it("shows what reads a dataset once it is checked", () => {
    renderUninstallModal(mocks.onClose);

    checkUninstallDataset("Mozambique districts");

    expect(
      screen.getByText("dependents of dataset-districts"),
    ).toBeInTheDocument();
  });

  it("adds no empty element under a checked dataset that nothing reads", () => {
    mocks.hasDependents = false;
    renderUninstallModal(mocks.onClose);

    checkUninstallDataset("Mozambique districts");

    const checkboxRoot = screen
      .getByRole("checkbox", { name: "Delete Mozambique districts" })
      .closest(".mantine-Checkbox-root");
    expect(checkboxRoot?.parentElement?.children).toHaveLength(1);
  });

  it("names the number of checked datasets on the confirm button", () => {
    renderUninstallModal(mocks.onClose);

    checkUninstallDataset("Mozambique districts");

    expect(
      screen.getByRole("button", { name: "Uninstall and delete 1 dataset" }),
    ).toBeInTheDocument();
  });

  it("calls onClose when Cancel is pressed", () => {
    renderUninstallModal(mocks.onClose);

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(mocks.onClose).toHaveBeenCalledTimes(1);
  });

  it("deletes the checked datasets in the order shown", async () => {
    renderUninstallModal(mocks.onClose);
    checkUninstallDataset("Mozambique provinces");
    checkUninstallDataset("Mozambique districts");

    fireEvent.click(
      screen.getByRole("button", { name: "Uninstall and delete 2 datasets" }),
    );

    await waitFor(() => {
      expect(mocks.uninstall).toHaveBeenCalledWith({
        installationId: "installation-1",
        datasetIds: ["dataset-districts", "dataset-provinces"],
      });
    });
  });

  it("leaves out a dataset that was checked and then can no longer be deleted", async () => {
    renderUninstallModal(mocks.onClose);
    checkUninstallDataset("Mozambique districts");
    // The admin loses the right to delete it. The next render reads the row.
    mocks.rows = mocks.rows.map((row) => {
      return row.datasetId === "dataset-districts"
        ? { ...row, canDelete: false }
        : row;
    });
    checkUninstallDataset("Mozambique provinces");

    fireEvent.click(
      screen.getByRole("button", { name: "Uninstall and delete 1 dataset" }),
    );

    await waitFor(() => {
      expect(mocks.uninstall).toHaveBeenCalledWith({
        installationId: "installation-1",
        datasetIds: ["dataset-provinces"],
      });
    });
  });

  it("closes as cancelled on Cancel", () => {
    renderUninstallModal(mocks.onClose);

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(mocks.onClose).toHaveBeenLastCalledWith("cancelled");
  });

  it("closes as uninstalled once the uninstall finishes", async () => {
    renderUninstallModal(mocks.onClose);

    fireEvent.click(screen.getByRole("button", { name: "Uninstall" }));

    await waitFor(() => {
      expect(mocks.onClose).toHaveBeenLastCalledWith("uninstalled");
    });
  });

  it("closes the modal once the uninstall finishes", async () => {
    renderUninstallModal(mocks.onClose);

    fireEvent.click(screen.getByRole("button", { name: "Uninstall" }));

    await waitFor(() => {
      expect(mocks.onClose).toHaveBeenCalledTimes(1);
    });
  });
});
