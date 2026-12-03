import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@/test-utils";
import {
  ACTIONS_MENU_TEST_DATASET,
  resetDatasetActionsMenuPermissionState,
} from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/__tests__/DatasetActionsMenu.fixtures";
import { DatasetActionsMenu } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/DatasetActionsMenu";
import type { RoleLevel } from "$/models/Permissions/Permissions";

const { navigateMock, notifyErrorMock, permissionState } = vi.hoisted(() => {
  return {
    navigateMock: vi.fn(),
    notifyErrorMock: vi.fn(),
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

function _openActionsMenu(): void {
  render(<DatasetActionsMenu dataset={ACTIONS_MENU_TEST_DATASET} />);
  fireEvent.click(screen.getByRole("button", { name: "More dataset actions" }));
}

describe("DatasetActionsMenu dictionary items", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetDatasetActionsMenuPermissionState(permissionState);
  });

  it("opens learning a dictionary from this dataset", async () => {
    _openActionsMenu();
    fireEvent.click(
      await screen.findByRole("menuitem", {
        name: /Create a dictionary from this dataset/,
      }),
    );
    expect(navigateMock).toHaveBeenCalledWith({
      to: "/$workspaceSlug/data-manager/dictionaries/new",
      params: { workspaceSlug: "demo" },
      search: { fromDatasetId: ACTIONS_MENU_TEST_DATASET.id },
    });
  });

  it("does not offer it to someone who cannot edit dictionaries", async () => {
    permissionState.canEditDictionaries = false;
    _openActionsMenu();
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
    _openActionsMenu();
    fireEvent.click(
      await screen.findByRole("menuitem", { name: /Apply a dictionary/ }),
    );
    expect(navigateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "/$workspaceSlug/data-manager/$datasetId/apply-dictionaries",
        params: {
          workspaceSlug: "demo",
          datasetId: ACTIONS_MENU_TEST_DATASET.id,
        },
      }),
    );
  });

  it("says Apply turns codes into labels", async () => {
    _openActionsMenu();
    expect(
      await screen.findByRole("menuitem", { name: /Apply a dictionary/ }),
    ).toHaveTextContent("Convert values and add column descriptions");
  });

  it("does not offer Apply to someone who cannot edit the dataset", async () => {
    permissionState.canEditDataset = false;
    _openActionsMenu();
    expect(
      await screen.findByRole("menuitem", { name: /Delete Dataset/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: /Apply a dictionary/ }),
    ).toBeNull();
  });

  it("does not offer Apply when the workspace has no dictionaries", async () => {
    permissionState.hasDictionaries = false;
    _openActionsMenu();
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
    _openActionsMenu();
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
    _openActionsMenu();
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
    _openActionsMenu();
    expect(
      await screen.findByRole("menuitem", {
        name: /Apply a dictionary/,
        hidden: true,
      }),
    ).toBeInTheDocument();
  });

  it("stops offering to learn a dictionary once one is attached", async () => {
    permissionState.hasBindings = true;
    _openActionsMenu();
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
    _openActionsMenu();
    expect(
      await screen.findByRole("menuitem", { name: /Apply a dictionary/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", {
        name: /Create a dictionary from this dataset/,
      }),
    ).toBeNull();
  });
});
