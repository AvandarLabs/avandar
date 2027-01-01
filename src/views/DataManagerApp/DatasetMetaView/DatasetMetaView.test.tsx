import { modals } from "@mantine/modals";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { ACTIONS_MENU_TEST_DATASET } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/__tests__/DatasetActionsMenu.fixtures";
import { DatasetMetaView } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetaView";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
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

/** Opens a field of the page for editing, once no other save is running. */
async function _openField(field: string): Promise<HTMLElement> {
  return await waitFor(() => {
    fireEvent.click(
      screen.getByRole("button", { name: new RegExp(`Edit ${field}`) }),
    );
    return screen.getByRole("textbox", { name: field });
  });
}

/** Edits a field of the page, once no other save is running, and saves it. */
async function _saveField({
  field,
  value,
}: Readonly<{ field: string; value: string }>): Promise<void> {
  const savesBefore = mocks.updateDataset.mock.calls.length;
  const input = await _openField(field);
  fireEvent.change(input, { target: { value } });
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
      edited: { field: "description", key: "description" },
      savedBefore: { field: "dataset name", key: "name" },
    },
    {
      edited: { field: "dataset name", key: "name" },
      savedBefore: { field: "description", key: "description" },
    },
  ] as const)(
    "when a colleague's $edited.field loads while the field is open",
    ({ edited, savedBefore }) => {
      const originalText = LOADED_DATASET[edited.key] ?? "";

      /** Opens the field, types `typedText` if given, and loads the change. */
      async function _editThenReload(typedText?: string): Promise<{
        input: HTMLElement;
        loadText: (text: string) => void;
      }> {
        const { rerender } = _renderPage();
        await _saveField({ field: savedBefore.field, value: "Saved before" });
        const input = await _openField(edited.field);
        if (typedText !== undefined) {
          fireEvent.change(input, { target: { value: typedText } });
        }
        const loadText = (text: string) => {
          const reloaded = {
            ...LOADED_DATASET,
            [savedBefore.key]: "Saved before",
            [edited.key]: text,
          };
          rerender(<DatasetMetaView dataset={reloaded} />);
        };
        loadText("Written by a colleague");
        return { input, loadText };
      }

      it("keeps the text that is being typed", async () => {
        const { input } = await _editThenReload("My draft");

        expect(input).toHaveValue("My draft");
      });

      it("saves against the text that the person saw", async () => {
        const { input } = await _editThenReload("My draft");
        fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });

        await waitFor(() => {
          expect(mocks.updateDataset).toHaveBeenLastCalledWith({
            from: _applyEdit({
              from: LOADED_DATASET,
              data: { [savedBefore.key]: "Saved before" },
            }),
            data: { [edited.key]: "My draft" },
          });
        });
      });

      it.each([
        { edit: "a typed edit", typedText: "My draft" },
        { edit: "an untouched edit", typedText: undefined },
      ])(
        "shows each text that loads after $edit is canceled",
        async ({ typedText }) => {
          const { input, loadText } = await _editThenReload(typedText);
          fireEvent.keyDown(input, { key: "Escape" });
          expect(
            screen.getByRole("button", { name: /Written by a colleague/ }),
          ).toBeVisible();

          loadText("Written later");

          expect(
            screen.getByRole("button", { name: /Written later/ }),
          ).toBeVisible();
        },
      );

      it("keeps the original text when the person types it again", async () => {
        const { input } = await _editThenReload("My draft");
        fireEvent.change(input, { target: { value: originalText } });

        expect(input).toHaveValue(originalText);
      });

      it("shows the loaded text, unsaved, once the original is confirmed", async () => {
        const { input } = await _editThenReload("My draft");
        fireEvent.change(input, { target: { value: originalText } });
        // A save starts after the key press, so let it start if there is one.
        await act(async () => {
          fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
        });

        expect(
          screen.getByRole("button", { name: /Written by a colleague/ }),
        ).toBeVisible();
        expect(mocks.updateDataset).toHaveBeenCalledOnce();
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
