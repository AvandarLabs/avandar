import { modals } from "@mantine/modals";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DatasetDeleteError } from "@/clients/datasets/DatasetClient/DatasetDeleteError";
import { fireEvent, render, screen } from "@/test-utils";
import {
  ACTIONS_MENU_TEST_DATASET,
  ACTIONS_MENU_TEST_VIRTUAL_DATASET,
  resetDatasetActionsMenuPermissionState,
} from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/__tests__/DatasetActionsMenu.fixtures";
import { DatasetActionsMenu } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/DatasetActionsMenu";
import type { RoleLevel } from "$/models/Permissions/Permissions";

const deleteDatasetMock = vi.hoisted(() => {
  return vi.fn();
});
const { navigateMock, notifyErrorMock, notifySuccessMock, permissionState } =
  vi.hoisted(() => {
    return {
      navigateMock: vi.fn(),
      notifyErrorMock: vi.fn(),
      notifySuccessMock: vi.fn(),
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

vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: notifyErrorMock, notifySuccess: notifySuccessMock };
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
        return [deleteDatasetMock, false];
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

/** Chooses Delete Dataset for the dataset of the page and confirms it. */
async function _deleteDataset(): Promise<void> {
  vi.spyOn(modals, "openConfirmModal").mockImplementationOnce((options) => {
    options.onConfirm?.();
    return "modal-id";
  });
  render(<DatasetActionsMenu dataset={ACTIONS_MENU_TEST_DATASET} />);
  fireEvent.click(screen.getByRole("button", { name: "More dataset actions" }));
  fireEvent.click(
    await screen.findByRole("menuitem", { name: /Delete Dataset/ }),
  );
}

/** Ends the delete that the menu started. */
function _finishDelete(result: Readonly<{ wasDeleted: boolean }>): void {
  deleteDatasetMock.mock.calls[0]?.[1].onSuccess(result);
}

describe("DatasetActionsMenu delete and crosswalk guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetDatasetActionsMenuPermissionState(permissionState);
  });

  it("keeps Delete disabled until the linked datasets are known", async () => {
    permissionState.isLoadingLinkedDatasets = true;
    render(<DatasetActionsMenu dataset={ACTIONS_MENU_TEST_DATASET} />);
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );

    expect(
      await screen.findByRole("menuitem", { name: /Delete Dataset/ }),
    ).toBeDisabled();
  });

  it("deletes the dataset as the page shows it", async () => {
    await _deleteDataset();

    expect(deleteDatasetMock).toHaveBeenCalledWith(
      { from: ACTIONS_MENU_TEST_DATASET },
      expect.anything(),
    );
  });

  it("says that the dataset was deleted, and leaves its page", async () => {
    await _deleteDataset();
    _finishDelete({ wasDeleted: true });

    expect(notifySuccessMock).toHaveBeenCalledWith({
      title: "Dataset deleted",
      message: "Kings line list deleted successfully",
    });
    expect(notifyErrorMock).not.toHaveBeenCalled();
    expect(navigateMock).toHaveBeenCalledTimes(1);
  });

  it("claims no deletion, and leaves the page, when the dataset cannot be read", async () => {
    await _deleteDataset();
    _finishDelete({ wasDeleted: false });

    expect(notifySuccessMock).not.toHaveBeenCalled();
    expect(notifyErrorMock).toHaveBeenCalledWith({
      title: "This dataset is no longer available",
      message:
        "It may have been deleted, or you may no longer have access to it. If you still need it, ask a workspace admin.",
    });
    expect(navigateMock).toHaveBeenCalledTimes(1);
  });

  it("does not offer Apply on a dataset a crosswalk combined", async () => {
    permissionState.combiningCrosswalk = {
      id: "crosswalk-1",
      name: "Borough line lists",
    };
    render(<DatasetActionsMenu dataset={ACTIONS_MENU_TEST_VIRTUAL_DATASET} />);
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
    render(<DatasetActionsMenu dataset={ACTIONS_MENU_TEST_VIRTUAL_DATASET} />);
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
    render(<DatasetActionsMenu dataset={ACTIONS_MENU_TEST_VIRTUAL_DATASET} />);
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );

    expect(
      await screen.findByRole("menuitem", { name: /Apply a dictionary/ }),
    ).toBeInTheDocument();
  });

  it("looks for a combining crosswalk only on a virtual dataset", async () => {
    const { unmount } = render(
      <DatasetActionsMenu dataset={ACTIONS_MENU_TEST_DATASET} />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );
    await screen.findByRole("menuitem", { name: /Delete Dataset/ });
    expect(permissionState.combiningCrosswalkOptions).toEqual({
      isEnabled: false,
    });
    unmount();

    render(<DatasetActionsMenu dataset={ACTIONS_MENU_TEST_VIRTUAL_DATASET} />);
    fireEvent.click(
      screen.getByRole("button", { name: "More dataset actions" }),
    );
    await screen.findByRole("menuitem", { name: /Delete Dataset/ });
    expect(permissionState.combiningCrosswalkOptions).toEqual({
      isEnabled: true,
    });
  });

  it("tells the user they lack permission when the delete is refused", () => {
    render(<DatasetActionsMenu dataset={ACTIONS_MENU_TEST_DATASET} />);

    permissionState.deleteOptions?.onError?.(
      new DatasetDeleteError({
        datasetId: ACTIONS_MENU_TEST_DATASET.id,
        reason: "not_allowed",
      }),
    );

    expect(notifyErrorMock).toHaveBeenCalledWith({
      title: "Dataset not deleted",
      message:
        "You don't have permission to delete this dataset, or it has already been deleted.",
    });
  });
});
