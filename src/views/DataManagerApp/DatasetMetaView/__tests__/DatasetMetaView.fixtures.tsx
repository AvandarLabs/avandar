/**
 * The module mocks and page helpers that the `DatasetMetaView` tests share.
 * Import it before the component under test.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@/test-utils";
import { ACTIONS_MENU_TEST_DATASET } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/__tests__/DatasetActionsMenu.fixtures";
import { DatasetMetaView } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetaView";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { UseMutationOptions } from "@avandar/query-hooks";
import type { ReactNode } from "react";

/** What a save of the page sends. */
export type UpdateParams = { from: Dataset.T; data: Partial<Dataset.T> };
type DeleteParams = { from: Dataset.T };

const mocks = vi.hoisted(() => {
  return {
    updateDataset: vi.fn(),
    fullDelete: vi.fn(),
    notifyError: vi.fn(),
    notifySuccess: vi.fn(),
    loggerError: vi.fn(),
  };
});

/** The save, the delete and the messages, for a test to set or inspect. */
export const datasetViewMocks = mocks;

// The real mutation hook, so that a save stays pending and reports its result
// as it does in the app.
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", async () => {
  const { useMutation } = await import("@avandar/query-hooks");
  return {
    DatasetClient: {
      useUpdate: (options: UseMutationOptions<Dataset.T, UpdateParams>) => {
        return useMutation<Dataset.T, UpdateParams>({
          ...options,
          mutationFn: (params) => {
            return mocks.updateDataset(params);
          },
        });
      },
      useFullDelete: (
        options: UseMutationOptions<{ wasDeleted: boolean }, DeleteParams>,
      ) => {
        return useMutation<{ wasDeleted: boolean }, DeleteParams>({
          ...options,
          mutationFn: (params) => {
            return mocks.fullDelete(params);
          },
        });
      },
      useGetSourceDataset: () => {
        return [undefined, false];
      },
      QueryKeys: {
        getAll: () => {
          return ["DatasetClient", "getAll"];
        },
      },
    },
  };
});

vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: {
      useGetAll: () => {
        return [undefined, false];
      },
    },
  };
});

vi.mock("@/clients/datasets/DatasetQueryClient", () => {
  return {
    DatasetQueryClient: {
      useGetPreviewData: () => {
        return [undefined, false];
      },
      useGetDatasetMeta: () => {
        return [undefined, false];
      },
    },
  };
});

vi.mock(
  "@/hooks/dataDictionaries/useDatasetColumnCodes/useDatasetColumnCodes",
  () => {
    return {
      useDatasetColumnCodes: () => {
        return { byColumnId: new Map(), byColumnName: new Map() };
      },
    };
  },
);

vi.mock("@/hooks/datasets/useLinkedDatasets/useLinkedDatasets", () => {
  return {
    useLinkedDatasets: () => {
      return { linkedDatasets: [], isLoading: false };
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

vi.mock("@/hooks/permissions/useUserAppRoles/useUserAppRoles", () => {
  return {
    useUserAppRoles: () => {
      return [undefined, false];
    },
  };
});

vi.mock(
  "@/views/DataManagerApp/DatasetMetaView/useDatasetCloudSync/useDatasetCloudSync",
  () => {
    return {
      useDatasetCloudSync: () => {
        return undefined;
      },
    };
  },
);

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

vi.mock("@/utils/notifications/notify", () => {
  return {
    notifyError: mocks.notifyError,
    notifySuccess: mocks.notifySuccess,
  };
});

vi.mock("@/utils/Logger", async (importOriginal) => {
  const { Logger } = await importOriginal<typeof import("@/utils/Logger")>();
  return { Logger: { ...Logger, error: mocks.loggerError } };
});

vi.mock(
  "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/ShareDatasetMenuItem",
  () => {
    return {
      ShareDatasetMenuItem: () => {
        return null;
      },
    };
  },
);

vi.mock(
  "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/DictionaryMenuItems",
  () => {
    return {
      DictionaryMenuItems: () => {
        return null;
      },
    };
  },
);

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

vi.mock("@/views/DataManagerApp/DatasetMetaView/DatasetMetaRail", () => {
  return {
    DatasetMetaRail: () => {
      return null;
    },
  };
});

vi.mock("@/views/DataManagerApp/DatasetMetaView/DatasetMetadataList", () => {
  return {
    DatasetMetadataList: () => {
      return null;
    },
  };
});

vi.mock("@/components/DatasetPreviewSection/DatasetPreviewSection", () => {
  return {
    DatasetPreviewSection: () => {
      return null;
    },
  };
});

vi.mock(
  "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/DatasetSummaryView",
  () => {
    return {
      DatasetSummaryView: () => {
        return null;
      },
    };
  },
);

/** The dataset that the page loads. */
export const LOADED_DATASET: Dataset.T = ACTIONS_MENU_TEST_DATASET;

/** What the data store returns for a save: the record after the edit. */
export function applyEdit({ from, data }: UpdateParams): Dataset.T {
  return { ...from, ...data, updatedAt: "2026-11-02T00:00:00.000Z" };
}

/** Renders the page of the loaded dataset. */
export function renderPage(): ReturnType<typeof render> {
  const queryClient = new QueryClient();
  const Wrapper = ({ children }: { children: ReactNode }): JSX.Element => {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
  return render(<DatasetMetaView dataset={LOADED_DATASET} />, {
    wrapper: Wrapper,
  });
}

/** Opens a field of the page for editing, once no other save is running. */
export async function openField(field: string): Promise<HTMLElement> {
  return await waitFor(() => {
    fireEvent.click(
      screen.getByRole("button", { name: new RegExp(`Edit ${field}`) }),
    );
    return screen.getByRole("textbox", { name: field });
  });
}

/** Edits a field of the page, once no other save is running, and saves it. */
export async function saveField({
  field,
  value,
}: Readonly<{ field: string; value: string }>): Promise<void> {
  const savesBefore = mocks.updateDataset.mock.calls.length;
  const input = await openField(field);
  fireEvent.change(input, { target: { value } });
  // A textarea saves on Ctrl+Enter, and a one-line field on any Enter.
  fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
  await waitFor(() => {
    expect(mocks.updateDataset).toHaveBeenCalledTimes(savesBefore + 1);
  });
}

/** Gives the save and the delete their default answers. */
export function resetDatasetViewMocks(): void {
  mocks.updateDataset.mockImplementation(async (params: UpdateParams) => {
    return applyEdit(params);
  });
  mocks.fullDelete.mockResolvedValue({ wasDeleted: true });
}

/** Removes every answer and recorded call. */
export function clearDatasetViewMocks(): void {
  vi.restoreAllMocks();
  Object.values(mocks).forEach((mock) => {
    mock.mockReset();
  });
}
