import { modals } from "@mantine/modals";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@/test-utils";
import { ACTIONS_MENU_TEST_DATASET } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/__tests__/DatasetActionsMenu.fixtures";
import { DatasetMetaView } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetaView";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { EditableDescriptionState } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetadataTabPanel";
import type { DatasetMetaData } from "@/views/DataManagerApp/DatasetMetaView/useDatasetMetaData";
import type { UseMutationOptions } from "@avandar/query-hooks";
import type { ReactNode } from "react";

type UpdateParams = { from: Dataset.T; data: Partial<Dataset.T> };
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

vi.mock("@/views/DataManagerApp/DatasetMetaView/DatasetMetaTabs", async () => {
  const { EditableDisplayText } = await import("@avandar/ui");
  return {
    DatasetMetaTabs: ({
      data,
      descriptionField,
    }: {
      data: DatasetMetaData;
      descriptionField: EditableDescriptionState;
    }) => {
      return (
        <EditableDisplayText
          name="description"
          textarea
          value={descriptionField.description}
          onChange={descriptionField.onChange}
          onSave={descriptionField.onSave}
          isSaving={data.isUpdatePending}
        />
      );
    },
  };
});

const LOADED_DATASET: Dataset.T = ACTIONS_MENU_TEST_DATASET;

/** What the data store returns for a save: the record after the edit. */
function _applyEdit({ from, data }: UpdateParams): Dataset.T {
  return { ...from, ...data, updatedAt: "2026-11-02T00:00:00.000Z" };
}

function _renderPage(): ReturnType<typeof render> {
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

/** Types into a field of the page, once no other save is running. */
async function _typeInField({
  field,
  value,
}: Readonly<{ field: string; value: string }>): Promise<HTMLElement> {
  const input = await waitFor(() => {
    fireEvent.click(
      screen.getByRole("button", { name: new RegExp(`Edit ${field}`) }),
    );
    return screen.getByRole("textbox", { name: field });
  });
  fireEvent.change(input, { target: { value } });
  return input;
}

/** Edits a field of the page, once no other save is running, and saves it. */
async function _saveField(
  options: Readonly<{ field: string; value: string }>,
): Promise<void> {
  const savesBefore = mocks.updateDataset.mock.calls.length;
  const input = await _typeInField(options);
  // A textarea saves on Ctrl+Enter, and a one-line field on any Enter.
  fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
  await waitFor(() => {
    expect(mocks.updateDataset).toHaveBeenCalledTimes(savesBefore + 1);
  });
}

async function _openActionsMenu(): Promise<HTMLElement> {
  fireEvent.click(screen.getByRole("button", { name: "More dataset actions" }));
  return await screen.findByRole("menuitem", { name: /Delete Dataset/ });
}

describe("DatasetMetaView", () => {
  beforeEach(() => {
    mocks.updateDataset.mockImplementation(async (params: UpdateParams) => {
      return _applyEdit(params);
    });
    mocks.fullDelete.mockResolvedValue({ wasDeleted: true });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.values(mocks).forEach((mock) => {
      mock.mockReset();
    });
  });

  it.each([
    { field: "dataset name", key: "name" },
    { field: "description", key: "description" },
  ] as const)(
    "names what the first save returned when the $field is edited twice",
    async ({ field, key }) => {
      _renderPage();

      await _saveField({ field, value: "First edit" });
      await _saveField({ field, value: "Second edit" });

      expect(mocks.updateDataset).toHaveBeenNthCalledWith(1, {
        from: LOADED_DATASET,
        data: { [key]: "First edit" },
      });
      expect(mocks.updateDataset).toHaveBeenNthCalledWith(2, {
        from: _applyEdit({
          from: LOADED_DATASET,
          data: { [key]: "First edit" },
        }),
        data: { [key]: "Second edit" },
      });
    },
  );

  it("deletes the dataset as the last save returned it", async () => {
    vi.spyOn(modals, "openConfirmModal").mockImplementationOnce((options) => {
      options.onConfirm?.();
      return "modal-id";
    });
    _renderPage();
    await _saveField({ field: "dataset name", value: "Renamed" });

    const deleteItem = await _openActionsMenu();
    await waitFor(() => {
      expect(deleteItem).toBeEnabled();
    });
    fireEvent.click(deleteItem);

    await waitFor(() => {
      expect(mocks.fullDelete).toHaveBeenCalledWith({
        from: _applyEdit({ from: LOADED_DATASET, data: { name: "Renamed" } }),
      });
    });
  });

  it("offers no delete while a save is running", async () => {
    let finishSave: (dataset: Dataset.T) => void = () => {};
    mocks.updateDataset.mockImplementation(() => {
      return new Promise<Dataset.T>((resolve) => {
        finishSave = resolve;
      });
    });
    _renderPage();
    await _saveField({ field: "dataset name", value: "Renamed" });

    const deleteItem = await _openActionsMenu();
    expect(deleteItem).toBeDisabled();

    finishSave({ ...LOADED_DATASET, name: "Renamed" });
    await waitFor(() => {
      expect(deleteItem).toBeEnabled();
    });
  });

  it("keeps naming the loaded dataset after a save that failed", async () => {
    const error = new Error("TypeError: Failed to fetch");
    mocks.updateDataset.mockRejectedValueOnce(error);
    _renderPage();

    await _saveField({ field: "dataset name", value: "First edit" });
    await waitFor(() => {
      expect(mocks.notifyError).toHaveBeenCalledWith({
        title: "We could not confirm that your change was saved",
        message:
          "Reload the page to see what was saved, then make the change again if it is missing.",
      });
    });
    expect(mocks.loggerError).toHaveBeenCalledWith(error, {
      devMsg: "Updating a dataset failed",
    });
    await _saveField({ field: "dataset name", value: "Second edit" });

    expect(mocks.updateDataset).toHaveBeenLastCalledWith({
      from: LOADED_DATASET,
      data: { name: "Second edit" },
    });
  });

  it("names the newly loaded dataset when the page loads it again", async () => {
    const { rerender } = _renderPage();
    await _saveField({ field: "dataset name", value: "Renamed" });
    const reloaded = { ...LOADED_DATASET, name: "Renamed by a colleague" };

    rerender(<DatasetMetaView dataset={reloaded} />);
    await screen.findByRole("button", { name: /Renamed by a colleague/ });
    await _saveField({ field: "dataset name", value: "Renamed again" });

    expect(mocks.updateDataset).toHaveBeenLastCalledWith({
      from: reloaded,
      data: { name: "Renamed again" },
    });
  });

  describe.each([
    {
      typed: { field: "description", key: "description" },
      savedBefore: { field: "dataset name", key: "name" },
    },
    {
      typed: { field: "dataset name", key: "name" },
      savedBefore: { field: "description", key: "description" },
    },
  ] as const)(
    "when a colleague's $typed.field loads while one is being typed",
    ({ typed, savedBefore }) => {
      async function _typeThenReload(): Promise<HTMLElement> {
        const { rerender } = _renderPage();
        await _saveField({ field: savedBefore.field, value: "Saved before" });
        const input = await _typeInField({
          field: typed.field,
          value: "My draft",
        });
        const reloaded = {
          ...LOADED_DATASET,
          [savedBefore.key]: "Saved before",
          [typed.key]: "Written by a colleague",
        };
        rerender(<DatasetMetaView dataset={reloaded} />);
        return input;
      }

      it("keeps the text that is being typed", async () => {
        const input = await _typeThenReload();

        expect(input).toHaveValue("My draft");
      });

      it("saves against the text that the person saw", async () => {
        const input = await _typeThenReload();
        fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });

        await waitFor(() => {
          expect(mocks.updateDataset).toHaveBeenLastCalledWith({
            from: _applyEdit({
              from: LOADED_DATASET,
              data: { [savedBefore.key]: "Saved before" },
            }),
            data: { [typed.key]: "My draft" },
          });
        });
      });

      it("shows the colleague's text after the edit is canceled", async () => {
        const input = await _typeThenReload();
        fireEvent.keyDown(input, { key: "Escape" });

        expect(
          await screen.findByRole("button", { name: /Written by a colleague/ }),
        ).toBeVisible();
      });
    },
  );

  it("shows the stored description again after a save that failed", async () => {
    mocks.updateDataset.mockRejectedValueOnce(new Error("Failed to fetch"));
    _renderPage();

    await _saveField({ field: "description", value: "My draft" });
    await waitFor(() => {
      expect(mocks.notifyError).toHaveBeenCalledOnce();
    });

    expect(screen.queryByText("My draft")).not.toBeInTheDocument();
  });
});
