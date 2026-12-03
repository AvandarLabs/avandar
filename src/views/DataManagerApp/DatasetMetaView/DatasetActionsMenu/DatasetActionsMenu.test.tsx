import { Model } from "@avandar/models";
import { modals } from "@mantine/modals";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DatasetDeleteError } from "@/clients/datasets/DatasetClient/DatasetDeleteError";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { DatasetActionsMenu } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/DatasetActionsMenu";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { RoleLevel } from "$/models/Permissions/Permissions";
import type { DatasetCloudSyncControl } from "@/views/DataManagerApp/DatasetMetaView/useDatasetCloudSync/useDatasetCloudSync";

const { navigateMock, notifyErrorMock, openModalMock, permissionState } =
  vi.hoisted(() => {
    return {
      navigateMock: vi.fn(),
      notifyErrorMock: vi.fn(),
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
    modals: {
      ...actual.modals,
      open: openModalMock,
      closeAll: vi.fn(),
    },
  };
});

vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: notifyErrorMock, notifySuccess: vi.fn() };
});

vi.mock("@/hooks/permissions/useHasPermission/useHasPermission", () => {
  return {
    useHasPermission: (permission: string) => {
      return permission === "data_sources__can_edit_dictionaries"
        ? permissionState.canEditDictionaries
        : permissionState.canViewDictionaries;
    },
  };
});

vi.mock(
  "@/hooks/crosswalks/useCombiningCrosswalk/useCombiningCrosswalk",
  () => {
    return {
      useCombiningCrosswalk: (_datasetId: string, options: unknown) => {
        permissionState.combiningCrosswalkOptions = options;
        return {
          crosswalk: permissionState.combiningCrosswalk,
          isLoading: permissionState.isLoadingCombiningCrosswalk,
          isError: permissionState.hasCombiningCrosswalkError,
        };
      },
    };
  },
);

vi.mock("@/hooks/datasets/useCanEditDataset/useCanEditDataset", () => {
  return {
    useCanEditDataset: () => {
      return { canEdit: permissionState.canEditDataset, isLoading: false };
    },
  };
});

vi.mock("@/hooks/dataDictionaries/useDatasetHasBindings", () => {
  return {
    useDatasetHasBindings: () => {
      return {
        hasBindings: permissionState.hasBindings,
        isLoading: false,
        isError: permissionState.hasBindingsError,
      };
    },
  };
});

vi.mock("@/hooks/dataDictionaries/useWorkspaceHasDictionaries", () => {
  return {
    useWorkspaceHasDictionaries: () => {
      return {
        hasDictionaries: permissionState.hasDictionaries,
        isLoading: permissionState.isLoadingDictionaries,
        isError: permissionState.hasDictionariesError,
      };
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
      return navigateMock;
    },
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      useFullDelete: (options: { onError?: (error: Error) => void }) => {
        permissionState.deleteOptions = options;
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
      return {
        linkedDatasets: [],
        isLoading: permissionState.isLoadingLinkedDatasets,
      };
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

const DATASET = Model.make("Dataset", {
  id: "00000000-0000-4000-8000-00000000000a" as Dataset.Id,
  name: "Kings line list",
  sourceType: "csv_file",
  workspaceId:
    "00000000-0000-4000-8000-000000000001" as Dataset.T["workspaceId"],
  ownerId: "00000000-0000-4000-8000-000000000003" as Dataset.T["ownerId"],
  ownerProfileId:
    "00000000-0000-4000-8000-000000000004" as Dataset.T["ownerProfileId"],
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
  dateOfLastSync: undefined,
  description: undefined,
  isRestricted: false,
});

const VIRTUAL_DATASET = { ...DATASET, sourceType: "virtual" } as Dataset.T;

describe("DatasetActionsMenu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    permissionState.resourceRole = "admin";
    permissionState.isLoadingResourceRole = false;
    permissionState.canEditDictionaries = true;
    permissionState.canViewDictionaries = true;
    permissionState.canEditDataset = true;
    permissionState.hasBindings = false;
    permissionState.hasBindingsError = false;
    permissionState.hasDictionaries = true;
    permissionState.isLoadingDictionaries = false;
    permissionState.hasDictionariesError = false;
    permissionState.isLoadingLinkedDatasets = false;
    permissionState.combiningCrosswalk = undefined;
    permissionState.isLoadingCombiningCrosswalk = false;
    permissionState.hasCombiningCrosswalkError = false;
    permissionState.combiningCrosswalkOptions = undefined;
  });

  it("opens learning a dictionary from this dataset", async () => {
    render(<DatasetActionsMenu dataset={DATASET} />);
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );
    fireEvent.click(
      await screen.findByRole("menuitem", {
        name: /Create a dictionary from this dataset/,
      }),
    );
    expect(navigateMock).toHaveBeenCalledWith({
      to: "/$workspaceSlug/data-manager/dictionaries/new",
      params: { workspaceSlug: "demo" },
      search: { fromDatasetId: DATASET.id },
    });
  });

  it("does not offer it to someone who cannot edit dictionaries", async () => {
    permissionState.canEditDictionaries = false;
    render(<DatasetActionsMenu dataset={DATASET} />);
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );
    expect(
      await screen.findByRole("menuitem", { name: /Delete Dataset/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", {
        name: /Create a dictionary from this dataset/,
      }),
    ).toBeNull();
  });

  it("opens applying a dictionary to this dataset", async () => {
    render(<DatasetActionsMenu dataset={DATASET} />);
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );
    fireEvent.click(
      await screen.findByRole("menuitem", { name: /Apply a dictionary/ }),
    );
    expect(navigateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "/$workspaceSlug/data-manager/$datasetId/apply-dictionaries",
        params: { workspaceSlug: "demo", datasetId: DATASET.id },
      }),
    );
  });

  it("says Apply turns codes into labels", async () => {
    render(<DatasetActionsMenu dataset={DATASET} />);
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );
    expect(
      await screen.findByRole("menuitem", { name: /Apply a dictionary/ }),
    ).toHaveTextContent("Convert values and add column descriptions");
  });

  it("does not offer Apply to someone who cannot edit the dataset", async () => {
    permissionState.canEditDataset = false;
    render(<DatasetActionsMenu dataset={DATASET} />);
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );
    expect(
      await screen.findByRole("menuitem", { name: /Delete Dataset/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: /Apply a dictionary/ }),
    ).toBeNull();
  });

  it("does not offer Apply when the workspace has no dictionaries", async () => {
    permissionState.hasDictionaries = false;
    render(<DatasetActionsMenu dataset={DATASET} />);
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );

    expect(
      await screen.findByRole("menuitem", {
        name: /Delete Dataset/,
        hidden: true,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", {
        name: /Apply a dictionary/,
        hidden: true,
      }),
    ).toBeNull();
  });

  it("still offers learning a dictionary when the workspace has none", async () => {
    permissionState.hasDictionaries = false;
    render(<DatasetActionsMenu dataset={DATASET} />);
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );

    expect(
      await screen.findByRole("menuitem", {
        name: /Create a dictionary from this dataset/,
        hidden: true,
      }),
    ).toBeInTheDocument();
  });

  it("holds Apply back while it looks up the workspace's dictionaries", async () => {
    permissionState.isLoadingDictionaries = true;
    permissionState.hasDictionaries = false;
    render(<DatasetActionsMenu dataset={DATASET} />);
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );

    expect(
      await screen.findByRole("menuitem", {
        name: /Delete Dataset/,
        hidden: true,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", {
        name: /Apply a dictionary/,
        hidden: true,
      }),
    ).toBeNull();
  });

  it("still offers Apply when the dictionaries cannot be read", async () => {
    permissionState.hasDictionaries = false;
    permissionState.hasDictionariesError = true;
    render(<DatasetActionsMenu dataset={DATASET} />);
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );

    expect(
      await screen.findByRole("menuitem", {
        name: /Apply a dictionary/,
        hidden: true,
      }),
    ).toBeInTheDocument();
  });

  it("stops offering to learn a dictionary once one is attached", async () => {
    permissionState.hasBindings = true;
    render(<DatasetActionsMenu dataset={DATASET} />);
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );
    expect(
      await screen.findByRole("menuitem", { name: /Apply a dictionary/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", {
        name: /Create a dictionary from this dataset/,
      }),
    ).toBeNull();
  });

  it("does not offer to learn a dictionary when the bindings cannot be read", async () => {
    permissionState.hasBindingsError = true;
    render(<DatasetActionsMenu dataset={DATASET} />);
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );
    expect(
      await screen.findByRole("menuitem", { name: /Apply a dictionary/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", {
        name: /Create a dictionary from this dataset/,
      }),
    ).toBeNull();
  });

  it("keeps Delete disabled until the linked datasets are known", async () => {
    permissionState.isLoadingLinkedDatasets = true;
    render(<DatasetActionsMenu dataset={DATASET} />);
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );

    expect(
      await screen.findByRole("menuitem", { name: /Delete Dataset/ }),
    ).toBeDisabled();
  });

  it("does not offer Apply on a dataset a crosswalk combined", async () => {
    permissionState.combiningCrosswalk = {
      id: "crosswalk-1",
      name: "Borough line lists",
    };
    render(<DatasetActionsMenu dataset={VIRTUAL_DATASET} />);
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );

    expect(
      await screen.findByRole("menuitem", { name: /Delete Dataset/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: /Apply a dictionary/ }),
    ).toBeNull();
  });

  it("holds Apply back while it looks up whether a crosswalk combined the dataset", async () => {
    permissionState.isLoadingCombiningCrosswalk = true;
    render(<DatasetActionsMenu dataset={VIRTUAL_DATASET} />);
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );

    expect(
      await screen.findByRole("menuitem", { name: /Delete Dataset/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: /Apply a dictionary/ }),
    ).toBeNull();
  });

  it("still offers Apply when the crosswalk lookup fails", async () => {
    permissionState.hasCombiningCrosswalkError = true;
    render(<DatasetActionsMenu dataset={VIRTUAL_DATASET} />);
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );

    expect(
      await screen.findByRole("menuitem", { name: /Apply a dictionary/ }),
    ).toBeInTheDocument();
  });

  it("looks for a combining crosswalk only on a virtual dataset", async () => {
    const { unmount } = render(<DatasetActionsMenu dataset={DATASET} />);
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );
    await screen.findByRole("menuitem", { name: /Delete Dataset/ });
    expect(permissionState.combiningCrosswalkOptions).toEqual({
      isEnabled: false,
    });
    unmount();

    render(<DatasetActionsMenu dataset={VIRTUAL_DATASET} />);
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );
    await screen.findByRole("menuitem", { name: /Delete Dataset/ });
    expect(permissionState.combiningCrosswalkOptions).toEqual({
      isEnabled: true,
    });
  });

  it("tells the user they lack permission when the delete is refused", () => {
    render(<DatasetActionsMenu dataset={DATASET} />);

    permissionState.deleteOptions?.onError?.(
      new DatasetDeleteError({ datasetId: DATASET.id, reason: "not_allowed" }),
    );

    expect(notifyErrorMock).toHaveBeenCalledWith({
      title: "Dataset not deleted",
      message:
        "You don't have permission to delete this dataset, or it has already been deleted.",
    });
  });

  it("opens the share modal for the dataset when a dataset admin clicks Share", async () => {
    render(<DatasetActionsMenu dataset={DATASET} />);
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
    render(<DatasetActionsMenu dataset={DATASET} />);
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

    render(<DatasetActionsMenu dataset={DATASET} cloudSync={cloudSync} />);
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

    render(<DatasetActionsMenu dataset={DATASET} cloudSync={cloudSync} />);
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );
    fireEvent.click(
      await screen.findByRole("menuitem", { name: /Sync online/ }),
    );

    expect(openToggleConfirm).toHaveBeenCalledTimes(1);
  });

  it("omits cloud-sync actions when the dataset source cannot be offline-only", async () => {
    render(<DatasetActionsMenu dataset={VIRTUAL_DATASET} />);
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

    render(<DatasetActionsMenu dataset={DATASET} cloudSync={cloudSync} />);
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

    render(<DatasetActionsMenu dataset={DATASET} cloudSync={cloudSync} />);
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
