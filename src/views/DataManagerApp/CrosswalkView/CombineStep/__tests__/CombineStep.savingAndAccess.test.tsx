import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@/test-utils";
import {
  COMBINED_ID,
  READY_COMPILE_RESULT,
  renderCombineStep,
  resetCombineStepMocks,
} from "@/views/DataManagerApp/CrosswalkView/CombineStep/__tests__/CombineStep.fixtures";
import { CombineStep } from "@/views/DataManagerApp/CrosswalkView/CombineStep/CombineStep";
import {
  makeCatalog,
  makeDraft,
  makeFlow,
} from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/__tests__/mapStep.fixtures";
import type { Crosswalk } from "$/models/crosswalks/Crosswalk/Crosswalk";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { CombineAccess } from "@/views/DataManagerApp/CrosswalkView/CombineStep/useCombineAccess/useCombineAccess";

const mocks = vi.hoisted(() => {
  return {
    result: undefined as unknown,
    access: { status: "allowed" } as unknown,
    existingName: undefined as string | undefined,
    isExistingLoading: false,
    hasUnreadable: false as boolean | undefined,
    saveCrosswalkMock: vi.fn(),
    saveCombinedMock: vi.fn(),
    order: [] as string[],
  };
});

vi.mock("@/lib/crosswalks/compileCrosswalk/compileCrosswalk", () => {
  return {
    compileCrosswalk: () => {
      return mocks.result;
    },
  };
});
vi.mock(
  "@/views/DataManagerApp/CrosswalkView/CombineStep/useCombinedPreview/useCombinedPreview",
  () => {
    return {
      useCombinedPreview: () => {
        return {
          status: "ready",
          result: {
            rows: [{ source_dataset: "Kings line list", case_id: "K-1" }],
            rowCount: 40,
          },
        };
      },
    };
  },
);
vi.mock(
  "@/views/DataManagerApp/CrosswalkView/CombineStep/useCombineAccess/useCombineAccess",
  () => {
    return {
      useCombineAccess: () => {
        return mocks.access;
      },
    };
  },
);
vi.mock(
  "@/views/DataManagerApp/CrosswalkView/CombineStep/useSaveCombinedDataset/useSaveCombinedDataset",
  () => {
    return {
      useSaveCombinedDataset: () => {
        return [mocks.saveCombinedMock, false];
      },
    };
  },
);
vi.mock(
  "@/hooks/crosswalks/useHasUnreadableDatasets/useHasUnreadableDatasets",
  () => {
    return {
      useHasUnreadableDatasets: () => {
        return mocks.hasUnreadable;
      },
    };
  },
);
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      useGetById: () => {
        return [
          mocks.existingName ? { name: mocks.existingName } : undefined,
          mocks.isExistingLoading,
        ];
      },
    },
  };
});

describe("CombineStep saving and access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetCombineStepMocks(mocks);
  });

  it("updates when the crosswalk row already has a combined dataset the draft does not know", () => {
    renderCombineStep(makeFlow(), {
      outputDatasetId: "55555555-5555-4555-8555-555555555555",
    } as Crosswalk.T);

    expect(
      screen.getByRole("button", { name: "Update combined dataset" }),
    ).toBeInTheDocument();
  });

  it("creates again when the crosswalk row says its combined dataset was deleted", () => {
    renderCombineStep(makeFlow(makeDraft({ outputDatasetId: COMBINED_ID })), {
      outputDatasetId: undefined,
    } as Crosswalk.T);

    expect(
      screen.getByRole("button", { name: "Create combined dataset" }),
    ).toBeInTheDocument();
  });

  it("says why someone who can't add datasets can't create it", () => {
    mocks.access = {
      status: "denied",
      reason: "not_admin",
    } satisfies CombineAccess;
    renderCombineStep();

    expect(
      screen.getByRole("button", { name: "Create combined dataset" }),
    ).toHaveAccessibleDescription("Only workspace admins can add datasets.");
  });

  it("saves the changed crosswalk first, then creates the combined dataset under its name", async () => {
    const flow = makeFlow(makeDraft(), { saveLatest: mocks.saveCrosswalkMock });
    const dirtyFlow = {
      ...flow,
      state: {
        ...flow.state,
        draft: { ...flow.state.draft, codesOutputAs: "codes" as const },
      },
    };
    renderCombineStep(dirtyFlow);

    fireEvent.click(
      screen.getByRole("button", { name: "Create combined dataset" }),
    );

    await waitFor(() => {
      expect(mocks.order).toEqual(["crosswalk", "combined"]);
    });
    expect(mocks.saveCombinedMock).toHaveBeenCalledWith({
      crosswalkId: dirtyFlow.state.draft.crosswalkId,
      outputDatasetId: undefined,
      result: READY_COMPILE_RESULT,
      datasetName: "Measles line lists",
    });
  });

  it("updates an existing combined dataset, starting from its name", () => {
    mocks.existingName = "Measles combined";
    renderCombineStep(
      makeFlow(
        makeDraft({
          outputDatasetId: "55555555-5555-4555-8555-555555555555" as Dataset.Id,
        }),
      ),
    );

    expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue(
      "Measles combined",
    );
    expect(
      screen.getByRole("button", { name: "Update combined dataset" }),
    ).toBeEnabled();
  });

  it("does not save the combined dataset when saving the crosswalk first did not go through", async () => {
    mocks.saveCrosswalkMock.mockResolvedValue(false);
    const flow = makeFlow(makeDraft(), { saveLatest: mocks.saveCrosswalkMock });
    renderCombineStep({
      ...flow,
      state: {
        ...flow.state,
        draft: { ...flow.state.draft, codesOutputAs: "codes" as const },
      },
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Create combined dataset" }),
    );

    await waitFor(() => {
      expect(mocks.saveCrosswalkMock).toHaveBeenCalledTimes(1);
    });
    expect(mocks.saveCombinedMock).not.toHaveBeenCalled();
  });

  it("names the existing combined dataset, not the typed name, when updating is refused", () => {
    mocks.existingName = "Measles combined";
    mocks.access = {
      status: "denied",
      reason: "not_dataset_editor",
    } satisfies CombineAccess;
    renderCombineStep(makeFlow(makeDraft({ outputDatasetId: COMBINED_ID })));
    fireEvent.change(screen.getByRole("textbox", { name: "Name" }), {
      target: { value: "Something else" },
    });

    expect(
      screen.getByRole("button", { name: "Update combined dataset" }),
    ).toHaveAccessibleDescription(
      "You need edit access to Measles combined to update it.",
    );
  });

  it("names the existing combined dataset when its access could not be checked", () => {
    mocks.existingName = "Measles combined";
    mocks.access = {
      status: "denied",
      reason: "failed",
    } satisfies CombineAccess;
    renderCombineStep(makeFlow(makeDraft({ outputDatasetId: COMBINED_ID })));

    expect(
      screen.getByRole("button", { name: "Update combined dataset" }),
    ).toHaveAccessibleDescription(
      "Avandar couldn't check your access to Measles combined. Reload the page and try again.",
    );
  });

  it("holds the update until the existing combined dataset has been read", () => {
    mocks.isExistingLoading = true;
    renderCombineStep(makeFlow(makeDraft({ outputDatasetId: COMBINED_ID })));

    expect(
      screen.getByRole("button", { name: "Update combined dataset" }),
    ).toBeDisabled();
  });

  it("won't update a combined dataset that can't be read", () => {
    renderCombineStep(makeFlow(makeDraft({ outputDatasetId: COMBINED_ID })));

    const button = screen.getByRole("button", {
      name: "Update combined dataset",
    });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription(
      "Avandar couldn't check your access to the combined dataset. Reload the page and try again.",
    );
  });

  it("won't create or update while the crosswalk holds a dataset the user can't open", () => {
    mocks.hasUnreadable = true;
    const { unmount } = render(
      <CombineStep
        flow={makeFlow()}
        catalog={makeCatalog()}
        crosswalk={undefined}
      />,
    );

    const createButton = screen.getByRole("button", {
      name: "Create combined dataset",
    });
    expect(createButton).toBeDisabled();
    expect(createButton).toHaveAccessibleDescription(
      "This crosswalk includes a dataset you can't open, so only someone who can open every dataset can create the combined dataset.",
    );
    unmount();

    mocks.existingName = "Measles combined";
    renderCombineStep(makeFlow(makeDraft({ outputDatasetId: COMBINED_ID })));

    const updateButton = screen.getByRole("button", {
      name: "Update combined dataset",
    });
    expect(updateButton).toBeDisabled();
    expect(updateButton).toHaveAccessibleDescription(
      "This crosswalk includes a dataset you can't open, so only someone who can open every dataset can update the combined dataset.",
    );
  });

  it("holds the button while the unreadable-dataset lookup has no answer", () => {
    mocks.hasUnreadable = undefined;
    renderCombineStep();

    expect(
      screen.getByRole("button", { name: "Create combined dataset" }),
    ).toBeDisabled();
  });
});
