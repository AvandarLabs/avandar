import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@/test-utils";
import { pickMantineSelectOption } from "@/test-utils/pickMantineSelectOption";
import {
  BRONX,
  KINGS_APRIL,
  KINGS_MARCH,
  makeCrosswalkCatalog,
  makeCrosswalkFlow,
  QUEENS,
} from "@/views/DataManagerApp/CrosswalkView/__tests__/crosswalk.fixtures";
import {
  BRONX_LAYOUT,
  KINGS_LAYOUT,
  KINGS_LAYOUT_ID,
  makeEmptyDraft,
  makeLayoutsDraft,
  makeMappedDraft,
  makeStateFromDraft,
  toDatasetRecord,
} from "@/views/DataManagerApp/CrosswalkView/__tests__/crosswalkSteps.fixtures";
import { ChooseDatasetsStep } from "@/views/DataManagerApp/CrosswalkView/ChooseDatasetsStep/ChooseDatasetsStep";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type { CrosswalkFlow } from "@/views/DataManagerApp/CrosswalkView/useCrosswalkFlow/useCrosswalkFlow";

const mocks = vi.hoisted(() => {
  return { datasetsMock: vi.fn() };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: { useGetAll: mocks.datasetsMock } };
});
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace-1", slug: "demo" };
    },
  };
});

function _renderStep({
  draft,
  isSaving = false,
}: Readonly<{ draft: CrosswalkDraft.T; isSaving?: boolean }>): CrosswalkFlow {
  const flow = makeCrosswalkFlow({
    state: makeStateFromDraft(draft),
    isSaving,
  });
  render(
    <ChooseDatasetsStep
      flow={flow}
      catalog={makeCrosswalkCatalog()}
      crosswalk={undefined}
    />,
  );
  return flow;
}

/**
 * The layouts table's row that names `datasetName`. The Select's options
 * stay mounted in a portal, so the row is looked up inside the table.
 */
function _layoutRow(datasetName: string): ReturnType<typeof within> {
  const row = within(screen.getByRole("table"))
    .getByText(datasetName)
    .closest("tr");
  if (!row) {
    throw new Error(`No layout row names ${datasetName}`);
  }
  return within(row);
}

describe("ChooseDatasetsStep", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.datasetsMock.mockReturnValue([[], false, {}]);
  });

  it("asks for datasets when there are none, and cannot move on", () => {
    _renderStep({ draft: makeEmptyDraft() });

    expect(
      screen.getByText("Add the datasets to combine."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Datasets with the same columns are mapped once, together.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add datasets" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("lists each layout with its name, datasets, columns, and the reference tag", () => {
    _renderStep({ draft: makeLayoutsDraft() });

    const bronx = _layoutRow(BRONX.name);
    expect(bronx.getByText("Reference")).toBeInTheDocument();
    expect(
      bronx.getByRole("button", { name: "1 dataset" }),
    ).toBeInTheDocument();
    expect(bronx.getByText("3")).toBeInTheDocument();
    const kings = _layoutRow(KINGS_MARCH.name);
    expect(kings.getByText("+1 with the same layout")).toBeInTheDocument();
    expect(kings.queryByText("Reference")).not.toBeInTheDocument();
    expect(kings.getByRole("button", { name: "2 datasets" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(kings.getByText("4")).toBeInTheDocument();
  });

  it("opens a layout's datasets and removes one", () => {
    const flow = _renderStep({ draft: makeLayoutsDraft() });

    const toggle = screen.getByRole("button", { name: "2 datasets" });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(
      screen.getByRole("button", { name: `Remove ${KINGS_APRIL.name}` }),
    );

    expect(flow.dispatch).toHaveBeenCalledWith({
      type: "dataset_removed",
      datasetId: KINGS_APRIL.id,
    });
  });

  it("moves focus to the next Remove button after removing a dataset", () => {
    _renderStep({ draft: makeLayoutsDraft() });
    fireEvent.click(screen.getByRole("button", { name: "2 datasets" }));

    fireEvent.click(
      screen.getByRole("button", { name: `Remove ${KINGS_MARCH.name}` }),
    );

    expect(
      screen.getByRole("button", { name: `Remove ${KINGS_APRIL.name}` }),
    ).toHaveFocus();
  });

  it("moves focus to the previous Remove button after removing the last dataset", () => {
    _renderStep({ draft: makeLayoutsDraft() });
    fireEvent.click(screen.getByRole("button", { name: "2 datasets" }));

    fireEvent.click(
      screen.getByRole("button", { name: `Remove ${KINGS_APRIL.name}` }),
    );

    expect(
      screen.getByRole("button", { name: `Remove ${KINGS_MARCH.name}` }),
    ).toHaveFocus();
  });

  it("moves focus to the Datasets toggle when no other dataset is left in the layout", () => {
    _renderStep({ draft: makeLayoutsDraft() });
    const toggle = screen.getByRole("button", { name: "1 dataset" });
    fireEvent.click(toggle);

    fireEvent.click(
      screen.getByRole("button", { name: `Remove ${BRONX.name}` }),
    );

    expect(toggle).toHaveFocus();
  });

  it("says how well the reference covers the other datasets, and changes it", () => {
    const flow = _renderStep({ draft: makeLayoutsDraft() });

    expect(
      screen.getByText(/^Matches \d+% of the columns in the other datasets\.$/),
    ).toBeInTheDocument();
    pickMantineSelectOption("Reference layout", KINGS_MARCH.name);

    expect(flow.dispatch).toHaveBeenCalledWith({
      type: "reference_chosen",
      layoutId: KINGS_LAYOUT_ID,
    });
  });

  it("locks the reference once another layout is mapped, and says why", () => {
    _renderStep({
      draft: makeMappedDraft({
        layouts: [BRONX_LAYOUT, { ...KINGS_LAYOUT, status: "mapped" }],
      }),
    });

    expect(
      screen.getByRole("combobox", { name: "Reference layout" }),
    ).toHaveAttribute("readonly");
    expect(
      screen.getByText(
        "You confirmed mappings against this layout, so the reference can't change.",
      ),
    ).toBeInTheDocument();
  });

  it("says how many layouts hold only datasets the user can't open", () => {
    _renderStep({ draft: makeLayoutsDraft({ hiddenLayoutCount: 2 }) });

    expect(
      screen.getByText(
        "2 layouts hold only datasets you can't open. They stay as they are when you save.",
      ),
    ).toBeInTheDocument();
  });

  it("locks the reference while a layout is hidden, and says why", () => {
    _renderStep({ draft: makeLayoutsDraft({ hiddenLayoutCount: 1 }) });

    expect(
      screen.getByRole("combobox", { name: "Reference layout" }),
    ).toHaveAttribute("readonly");
    expect(
      screen.getByText(
        "Some layouts hold only datasets you can't open, so the reference can't change.",
      ),
    ).toBeInTheDocument();
  });

  it("stops at a hidden reference whose columns are not set up yet", () => {
    _renderStep({
      draft: makeLayoutsDraft({
        hiddenLayoutCount: 1,
        layouts: [{ ...KINGS_LAYOUT, status: "to_do" }],
      }),
    });

    expect(
      screen.getByText("The reference layout isn't set up yet"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("seeds the columns and saves on Next, then opens the first layout to map", async () => {
    const flow = _renderStep({ draft: makeLayoutsDraft({ isSaved: false }) });

    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    await waitFor(() => {
      expect(flow.goToStep).toHaveBeenCalledWith("map", KINGS_LAYOUT_ID);
    });
    expect(flow.dispatchAndSave).toHaveBeenCalledWith(
      expect.objectContaining({ type: "columns_seeded" }),
    );
  });

  it("moves on to mapping when the columns are already seeded", async () => {
    const flow = _renderStep({ draft: makeMappedDraft() });

    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    await waitFor(() => {
      expect(flow.goToStep).toHaveBeenCalledWith("map", KINGS_LAYOUT_ID);
    });
    expect(flow.dispatchAndSave).not.toHaveBeenCalled();
  });

  it("opens the Add datasets dialog from the layouts section", async () => {
    _renderStep({ draft: makeLayoutsDraft() });

    fireEvent.click(screen.getByRole("button", { name: "Add datasets" }));

    expect(
      await screen.findByRole("dialog", { name: "Add datasets" }),
    ).toBeInTheDocument();
  });

  it.each([makeEmptyDraft(), makeLayoutsDraft()])(
    "blocks opening the dataset picker while saving",
    (draft) => {
      _renderStep({ draft, isSaving: true });

      expect(
        screen.getByRole("button", { name: "Add datasets" }),
      ).toBeDisabled();
    },
  );

  it("blocks confirming a dataset selection if saving starts with the picker open", async () => {
    mocks.datasetsMock.mockReturnValue([[toDatasetRecord(QUEENS)], false, {}]);
    const flow = makeCrosswalkFlow({
      state: makeStateFromDraft(makeLayoutsDraft()),
    });
    const catalog = makeCrosswalkCatalog();
    const { rerender } = render(
      <ChooseDatasetsStep
        flow={flow}
        catalog={catalog}
        crosswalk={undefined}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Add datasets" }));
    const dialog = within(
      await screen.findByRole("dialog", { name: "Add datasets" }),
    );
    fireEvent.click(
      dialog.getByRole("checkbox", { name: `Pick ${QUEENS.name}` }),
    );
    expect(dialog.getByRole("button", { name: "Add 1 dataset" })).toBeEnabled();

    rerender(
      <ChooseDatasetsStep
        flow={{ ...flow, isSaving: true }}
        catalog={catalog}
        crosswalk={undefined}
      />,
    );

    const confirm = dialog.getByRole("button", { name: "Add 1 dataset" });
    expect(confirm).toBeDisabled();
    fireEvent.click(confirm);
    expect(flow.dispatch).not.toHaveBeenCalled();
  });
});
