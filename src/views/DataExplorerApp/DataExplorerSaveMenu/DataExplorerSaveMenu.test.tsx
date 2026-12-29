import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { TestProviders } from "@/test-utils";
import { DataExplorerSaveMenu } from "@/views/DataExplorerApp/DataExplorerSaveMenu/DataExplorerSaveMenu";
import type { ComponentProps } from "react";

const mocks = vi.hoisted(() => {
  return { update: vi.fn(), clear: vi.fn() };
});
vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return {
    VirtualDatasetClient: { update: mocks.update },
  };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      QueryKeys: {
        getAll: () => {
          return ["datasets"];
        },
      },
      useFullDelete: () => {
        return [vi.fn(), false];
      },
    },
  };
});
vi.mock(
  "@/lib/datasets/clearVirtualDatasetCaches/clearVirtualDatasetCaches",
  () => {
    return { clearVirtualDatasetCaches: mocks.clear };
  },
);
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
vi.mock("@/components/Nux/NuxTour/useNuxExplorerSaveMenu", () => {
  return {
    useNuxExplorerSaveMenu: () => {
      return {
        shouldHoldOpen: false,
        shouldForceCreateMode: false,
      };
    },
  };
});

vi.mock(
  "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager",
  () => {
    return {
      DataExplorerStateManager: {
        useState: () => {
          return {
            openDataset: {
              datasetId: "dataset",
              name: "Dataset",
              virtualDatasetId: "virtual",
            },
            rawSql: "SELECT 1",
            vizConfig: {},
            columnBindings: {},
          };
        },
        useDispatch: () => {
          return {};
        },
      },
    };
  },
);
vi.mock(
  "@/hooks/datasets/useNotifyDatasetDeleteError/useNotifyDatasetDeleteError",
  () => {
    return {
      useNotifyDatasetDeleteError: () => {
        return vi.fn();
      },
    };
  },
);

describe("DataExplorerSaveMenu", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps save disabled when the dropdown reopens during cache clearing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => {
        throw new Error("Unexpected network call");
      }),
    );
    let finish!: () => void;
    mocks.update.mockResolvedValue({});
    mocks.clear.mockReturnValue(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    const props = {
      savableSql: "SELECT 1",
      queryResultData: [],
      queryResultColumns: [],
      dateColumns: new Set(),
      workspaceSlug: "workspace",
    } as ComponentProps<typeof DataExplorerSaveMenu>;
    render(
      <QueryClientProvider client={AvaQueryClient}>
        <TestProviders>
          <DataExplorerSaveMenu {...props} />
        </TestProviders>
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Save: Dataset" }),
    );
    await waitFor(() => {
      return expect(mocks.clear).toHaveBeenCalledOnce();
    });
    await waitFor(() => {
      return expect(
        screen.queryByRole("menuitem", { name: "Save: Dataset" }),
      ).not.toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(
      await screen.findByRole("menuitem", { name: "Save: Dataset" }),
    ).toBeDisabled();
    finish();
    await waitFor(() => {
      return expect(
        screen.getByRole("menuitem", { name: "Save: Dataset" }),
      ).toBeEnabled();
    });
  });
});
