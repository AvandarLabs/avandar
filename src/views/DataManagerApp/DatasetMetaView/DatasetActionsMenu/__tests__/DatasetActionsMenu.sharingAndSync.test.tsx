import { modals } from "@mantine/modals";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import {
  ACTIONS_MENU_TEST_DATASET,
  ACTIONS_MENU_TEST_VIRTUAL_DATASET,
  resetDatasetActionsMenuPermissionState,
} from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/__tests__/DatasetActionsMenu.fixtures";
import { DatasetActionsMenu } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/DatasetActionsMenu";
import type { RoleLevel } from "$/models/Permissions/Permissions";
import type { DatasetCloudSyncControl } from "@/views/DataManagerApp/DatasetMetaView/useDatasetCloudSync/useDatasetCloudSync";

const { openModalMock, permissionState } = vi.hoisted(() => {
  return {
    openModalMock: vi.fn(),
    permissionState: {
      resourceRole: "admin" as RoleLevel | undefined,
      isLoadingResourceRole: false,
      canEditDictionaries: true,
      canViewDictionaries: true,
      canEditDataset: true,
      hasBindings: false,
      hasBindingsError: false,
      hasDictionaries: true,
      isLoadingDictionaries: false,
      hasDictionariesError: false,
      isLoadingLinkedDatasets: false,
      combiningCrosswalk: undefined as unknown,
      isLoadingCombiningCrosswalk: false,
      hasCombiningCrosswalkError: false,
      combiningCrosswalkOptions: undefined as unknown,
      deleteOptions: undefined as
        | { onError?: (error: Error) => void }
        | undefined,
    },
  };
});

vi.mock("@/hooks/permissions/useResourceRole/useResourceRole", () => {
  return {
    useResourceRole: () => {
      return [
        permissionState.resourceRole,
        permissionState.isLoadingResourceRole,
      ] as const;
    },
  };
});

vi.mock(
  "@/components/permissions/ShareResourceModal/ShareResourceModal",
  () => {
    return {
      ShareResourceModal: () => {
        return null;
      },
    };
  },
);

vi.mock("@mantine/modals", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mantine/modals")>();
  return {
    ...actual,
    modals: { ...actual.modals, open: openModalMock, closeAll: vi.fn() },
  };
});

vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: vi.fn(), notifySuccess: vi.fn() };
});

vi.mock("@/hooks/permissions/useHasPermission/useHasPermission", () => {
  return {
    useHasPermission: () => {
      return true;
    },
  };
});

vi.mock(
  "@/hooks/crosswalks/useCombiningCrosswalk/useCombiningCrosswalk",
  () => {
    return {
      useCombiningCrosswalk: () => {
        return { crosswalk: undefined, isLoading: false, isError: false };
      },
    };
  },
);

vi.mock("@/hooks/datasets/useCanEditDataset/useCanEditDataset", () => {
  return {
    useCanEditDataset: () => {
      return { canEdit: true, isLoading: false };
    },
  };
});

vi.mock("@/hooks/dataDictionaries/useDatasetHasBindings", () => {
  return {
    useDatasetHasBindings: () => {
      return { hasBindings: false, isLoading: false, isError: false };
    },
  };
});

vi.mock("@/hooks/dataDictionaries/useWorkspaceHasDictionaries", () => {
  return {
    useWorkspaceHasDictionaries: () => {
      return { hasDictionaries: true, isLoading: false, isError: false };
    },
  };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace-id", slug: "demo" };
    },
  };
});

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    useNavigate: () => {
      return vi.fn();
    },
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      useFullDelete: () => {
        return [vi.fn(), false];
      },
      QueryKeys: {
        getAll: () => {
          return ["DatasetClient", "getAll"];
        },
      },
    },
  };
});

vi.mock("@/hooks/datasets/useLinkedDatasets/useLinkedDatasets", () => {
  return {
    useLinkedDatasets: () => {
      return { linkedDatasets: [], isLoading: false };
    },
  };
});

vi.mock(
  "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/DatasetRefreshMenuItem",
  () => {
    return {
      DatasetRefreshMenuItem: () => {
        return null;
      },
    };
  },
);

describe("DatasetActionsMenu sharing and cloud sync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetDatasetActionsMenuPermissionState(permissionState);
  });

  it("opens the share modal for the dataset when a dataset admin clicks Share", async () => {
    render(<DatasetActionsMenu dataset={ACTIONS_MENU_TEST_DATASET} />);
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );
    fireEvent.click(await screen.findByRole("menuitem", { name: /^Share\b/ }));

    expect(modals.open).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Share “Kings line list”" }),
    );
  });

  it("disables Share and explains why when the user lacks admin access", async () => {
    permissionState.resourceRole = "editor";
    render(<DatasetActionsMenu dataset={ACTIONS_MENU_TEST_DATASET} />);
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );

    const shareItem = await screen.findByRole("menuitem", { name: /^Share\b/ });
    expect(shareItem).toHaveAttribute("aria-disabled", "true");

    fireEvent.click(shareItem);
    expect(modals.open).not.toHaveBeenCalled();

    act(() => {
      shareItem.focus();
    });
    await waitFor(() => {
      expect(screen.getByRole("tooltip")).toHaveTextContent(
        "You need admin access on this resource to manage sharing.",
      );
    });
  });

  it("offers Make offline-only for a synced dataset and triggers the toggle handler", async () => {
    const openToggleConfirm = vi.fn();
    const cloudSync: DatasetCloudSyncControl = {
      status: "synced_online",
      isInCloudStorage: true,
      isPending: false,
      isOfflineBlocked: false,
      openToggleConfirm,
    };

    render(
      <DatasetActionsMenu
        dataset={ACTIONS_MENU_TEST_DATASET}
        cloudSync={cloudSync}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );
    fireEvent.click(
      await screen.findByRole("menuitem", { name: /Make offline-only/ }),
    );

    expect(openToggleConfirm).toHaveBeenCalledTimes(1);
  });

  it("offers Sync online for an offline-only dataset and triggers the toggle handler", async () => {
    const openToggleConfirm = vi.fn();
    const cloudSync: DatasetCloudSyncControl = {
      status: "offline_only",
      isInCloudStorage: false,
      isPending: false,
      isOfflineBlocked: false,
      openToggleConfirm,
    };

    render(
      <DatasetActionsMenu
        dataset={ACTIONS_MENU_TEST_DATASET}
        cloudSync={cloudSync}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );
    fireEvent.click(
      await screen.findByRole("menuitem", { name: /Sync online/ }),
    );

    expect(openToggleConfirm).toHaveBeenCalledTimes(1);
  });

  it("omits cloud-sync actions when the dataset source cannot be offline-only", async () => {
    render(<DatasetActionsMenu dataset={ACTIONS_MENU_TEST_VIRTUAL_DATASET} />);
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );

    expect(
      await screen.findByRole("menuitem", { name: /^Share\b/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: /Make offline-only|Sync online/ }),
    ).toBeNull();
  });

  it("disables the cloud-sync item and ignores clicks while a sync change is pending", async () => {
    const openToggleConfirm = vi.fn();
    const cloudSync: DatasetCloudSyncControl = {
      status: "syncing_online",
      isInCloudStorage: false,
      isPending: true,
      isOfflineBlocked: false,
      openToggleConfirm,
    };

    render(
      <DatasetActionsMenu
        dataset={ACTIONS_MENU_TEST_DATASET}
        cloudSync={cloudSync}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );

    const syncItem = await screen.findByRole("menuitem", {
      name: /Sync online/,
    });
    expect(syncItem).toHaveAttribute("aria-disabled", "true");

    fireEvent.click(syncItem);
    expect(openToggleConfirm).not.toHaveBeenCalled();
  });

  it("blocks the cloud-sync item while the browser is offline", async () => {
    const openToggleConfirm = vi.fn();
    const cloudSync: DatasetCloudSyncControl = {
      status: "synced_online",
      isInCloudStorage: true,
      isPending: false,
      isOfflineBlocked: true,
      openToggleConfirm,
    };

    render(
      <DatasetActionsMenu
        dataset={ACTIONS_MENU_TEST_DATASET}
        cloudSync={cloudSync}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );

    const offlineItem = await screen.findByRole("menuitem", {
      name: /Make offline-only/,
    });
    expect(offlineItem).toHaveAttribute("aria-disabled", "true");

    fireEvent.click(offlineItem);
    expect(openToggleConfirm).not.toHaveBeenCalled();
  });
});
