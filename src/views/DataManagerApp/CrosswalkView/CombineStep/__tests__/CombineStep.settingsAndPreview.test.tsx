import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@/test-utils";
import {
  READY_COMPILE_RESULT,
  renderCombineStep,
  resetCombineStepMocks,
} from "@/views/DataManagerApp/CrosswalkView/CombineStep/__tests__/CombineStep.fixtures";
import {
  CONTEXT,
  makeDraft,
  makeFlow,
  QUEENS_APRIL_ID,
  QUEENS_LAYOUT_ID,
  SEX_COLUMN,
} from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/__tests__/mapStep.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { CompileCrosswalkResult } from "@/lib/crosswalks/compileCrosswalk/compileCrosswalk";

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

describe("CombineStep settings, problems, and preview", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetCombineStepMocks(mocks);
  });

  it("changes how coded columns come out", () => {
    const flow = renderCombineStep();

    fireEvent.click(screen.getByRole("radio", { name: "Source values" }));

    expect(flow.dispatch).toHaveBeenCalledWith({
      type: "settings_changed",
      changes: { codesOutputAs: "codes" },
      context: CONTEXT,
    });
  });

  it("changes whether the source column is added", () => {
    const flow = renderCombineStep();

    fireEvent.click(
      screen.getByRole("checkbox", { name: "Add a source_dataset column" }),
    );

    expect(flow.dispatch).toHaveBeenCalledWith({
      type: "settings_changed",
      changes: { addsSourceColumn: false },
      context: CONTEXT,
    });
  });

  it("refuses to add the source column while a column already has its name", () => {
    const draft = makeDraft({ addsSourceColumn: false });
    const flow = renderCombineStep(
      makeFlow({
        ...draft,
        columns: draft.columns.map((column, index) => {
          return index === 0 ? { ...column, name: "Source_Dataset" } : column;
        }),
      }),
    );

    fireEvent.click(
      screen.getByRole("checkbox", { name: "Add a source_dataset column" }),
    );

    expect(
      screen.getByText(
        "A column is already named source_dataset. Rename it in Map each dataset first.",
      ),
    ).toBeInTheDocument();
    expect(flow.dispatch).not.toHaveBeenCalled();
  });

  it("says what is skipped and left out", () => {
    renderCombineStep();

    const problems = screen.getByRole("region", { name: "Before you combine" });
    expect(
      within(problems).getByText("1 dataset is skipped."),
    ).toBeInTheDocument();
    expect(
      within(problems).getByText(
        "Queens 2026-04 was left out: its columns changed since it was mapped. Remove it and add it again to map its new columns.",
      ),
    ).toBeInTheDocument();
  });

  it("says why a dataset whose column types clash, or that can't be read, was left out", () => {
    const unreadableId = "99999999-9999-4999-8999-999999999999" as Dataset.Id;
    mocks.result = {
      ...READY_COMPILE_RESULT,
      problems: [
        {
          kind: "column_types_differ",
          datasetId: QUEENS_APRIL_ID,
          datasetName: "Queens 2026-04",
        },
        {
          kind: "columns_changed",
          datasetId: unreadableId,
          datasetName: unreadableId,
        },
      ],
    } satisfies CompileCrosswalkResult;
    renderCombineStep();

    const problems = screen.getByRole("region", { name: "Before you combine" });
    expect(
      within(problems).getByText(
        "Queens 2026-04 was left out: a column it fills from holds a different kind of values than the same column of the first dataset with its layout. Remove it, or fix that column's type at its source.",
      ),
    ).toBeInTheDocument();
    expect(
      within(problems).getByText(
        "A dataset in this crosswalk couldn't be read, so it can't be part of the combined dataset. Check that it still exists and that you can open it.",
      ),
    ).toBeInTheDocument();
    expect(problems).not.toHaveTextContent(unreadableId);
  });

  it("previews the stacked rows in a labelled table with the row count", () => {
    renderCombineStep();

    expect(screen.getByText("40 rows from 2 datasets")).toBeInTheDocument();
    const table = screen.getByRole("table", { name: "Preview" });
    expect(
      within(table).getByRole("columnheader", { name: "source_dataset" }),
    ).toBeInTheDocument();
    expect(
      within(table).getByRole("cell", { name: "K-1" }),
    ).toBeInTheDocument();
  });

  it("blocks combining, without a preview, when there is nothing to combine", () => {
    mocks.result = {
      status: "blocked",
      problems: [{ kind: "nothing_to_combine" }],
    };
    renderCombineStep();

    expect(
      screen.getByText(
        "There is nothing to combine yet. Map at least one dataset that isn't skipped.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: "Preview" })).toBeNull();
    const button = screen.getByRole("button", {
      name: "Create combined dataset",
    });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription(
      "Fix the problems above to combine.",
    );
  });

  it("lets the preview's scroll area be reached by keyboard", () => {
    renderCombineStep();

    const region = screen.getByRole("region", { name: "Preview" });
    expect(region).toHaveAttribute("tabindex", "0");
    expect(
      within(region).getByRole("table", { name: "Preview" }),
    ).toBeInTheDocument();
  });

  it("says in words how much each problem matters", () => {
    mocks.result = {
      ...READY_COMPILE_RESULT,
      problems: [
        { kind: "skipped", datasetCount: 1 },
        {
          kind: "columns_changed",
          datasetId: QUEENS_APRIL_ID,
          datasetName: "Queens 2026-04",
        },
        {
          kind: "invalid_expression",
          layoutId: QUEENS_LAYOUT_ID,
          columnId: SEX_COLUMN.id,
        },
      ],
    } satisfies CompileCrosswalkResult;
    renderCombineStep();

    const items = within(
      screen.getByRole("region", { name: "Before you combine" }),
    ).getAllByRole("listitem");
    expect(
      items.map((item) => {
        return item.textContent?.split(":")[0];
      }),
    ).toEqual(["Blocks", "Changes", "Note"]);
  });

  it("goes back to Map each dataset", () => {
    const flow = renderCombineStep();

    fireEvent.click(screen.getByRole("button", { name: "Back" }));

    expect(flow.goToStepSaving).toHaveBeenCalledWith("map");
  });
});
