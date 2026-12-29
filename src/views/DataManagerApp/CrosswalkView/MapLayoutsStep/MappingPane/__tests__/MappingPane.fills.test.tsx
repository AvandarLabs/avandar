import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildCodeListLookups } from "@/lib/crosswalks/buildCodeListLookups/buildCodeListLookups";
import { act, fireEvent, render, screen } from "@/test-utils";
import { pickMantineSelectOption } from "@/test-utils/pickMantineSelectOption";
import {
  CASE_ID_COLUMN,
  columnFill,
  CONTEXT,
  DATASETS_BY_ID,
  GENDER_FILL,
  makeDraft,
  NYS_DICTIONARY_ID,
  ONSET_COLUMN,
  QUEENS_DATE_FORMATS,
  QUEENS_LAYOUT_ID,
  QUEENS_MARCH_ID,
  QUEENS_PROFILES,
  SEX_COLUMN,
  SEX_ENTRY_ID,
  SEX_LETTERS_LIST_ID,
} from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/__tests__/mapStep.fixtures";
import {
  expectFill,
  renderMappingPane,
} from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/__tests__/MappingPane.fixtures";
import { MappingPane } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/MappingPane";

const { useFillExampleMock } = vi.hoisted(() => {
  return { useFillExampleMock: vi.fn() };
});

vi.mock(
  "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/useFillExample/useFillExample",
  async (importOriginal) => {
    const original =
      await importOriginal<
        typeof import("@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/useFillExample/useFillExample")
      >();
    return {
      ...original,
      useFillExample: useFillExampleMock,
    };
  },
);
vi.mock(
  "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/useDictionaryNames",
  () => {
    return {
      useDictionaryNames: () => {
        return new Map([[NYS_DICTIONARY_ID, "NYS codes"]]);
      },
    };
  },
);
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace-1", slug: "demo" };
    },
  };
});

/** jsdom has no `document.fonts`, which autosize textareas listen to. */
beforeAll(() => {
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: { addEventListener: vi.fn(), removeEventListener: vi.fn() },
  });
});

describe("MappingPane fills, suggestions, and column settings", () => {
  beforeEach(() => {
    useFillExampleMock.mockReset();
    useFillExampleMock.mockReturnValue({
      status: "ready",
      result: [
        { before: "1", after: "Male" },
        { before: "7", after: undefined },
      ],
    });
  });

  it("names the selected column and fills an unfilled one with a fixed value", () => {
    const dispatch = renderMappingPane({ column: ONSET_COLUMN });

    expect(
      screen.getByRole("region", { name: "rash_onset_date" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Not filled yet")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "A fixed value" }));

    expectFill(dispatch, ONSET_COLUMN.id, { kind: "constant", value: "" });
  });

  it("types a fixed value", () => {
    const dispatch = renderMappingPane({
      column: ONSET_COLUMN,
      fill: { kind: "constant", value: "" },
    });

    fireEvent.change(screen.getByRole("textbox", { name: "Value" }), {
      target: { value: "Bronx" },
    });

    expectFill(dispatch, ONSET_COLUMN.id, {
      kind: "constant",
      value: "Bronx",
    });
  });

  it("fills from another column, with its example value", () => {
    const dispatch = renderMappingPane();

    expect(screen.getByText("For example: Q-101")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("combobox", { name: "Column" }));
    // Each option also shows an example value, so match on the column's start.
    const ageOption = screen
      .getAllByRole("option", { hidden: true })
      .find((option) => {
        return option.textContent?.startsWith("age_mo");
      })!;
    fireEvent.click(ageOption);

    expectFill(dispatch, CASE_ID_COLUMN.id, columnFill("age_mo"));
  });

  it("translates a governed column with another code list holding labels", () => {
    const dispatch = renderMappingPane({
      column: SEX_COLUMN,
      fill: GENDER_FILL,
      status: "suggested",
    });

    expect(
      screen.queryByRole("combobox", { name: "Change the values" }),
    ).toBeNull();
    pickMantineSelectOption("Translate values with", "Sex (M/F/U)");
    fireEvent.click(screen.getByRole("radio", { name: "Target values" }));

    expectFill(dispatch, SEX_COLUMN.id, {
      ...GENDER_FILL,
      codeListId: SEX_LETTERS_LIST_ID,
    });
    expectFill(dispatch, SEX_COLUMN.id, { ...GENDER_FILL, holdsLabels: true });
  });

  it("accepts or rejects a suggestion, naming the column", () => {
    const dispatch = renderMappingPane({
      column: SEX_COLUMN,
      fill: GENDER_FILL,
      status: "suggested",
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Accept the suggestion for sex" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Reject the suggestion for sex" }),
    );

    expect(dispatch).toHaveBeenCalledWith({
      type: "suggestion_accepted",
      layoutId: QUEENS_LAYOUT_ID,
      columnId: SEX_COLUMN.id,
    });
    expect(dispatch).toHaveBeenCalledWith({
      type: "suggestion_rejected",
      layoutId: QUEENS_LAYOUT_ID,
      columnId: SEX_COLUMN.id,
    });
  });

  it("shows what each example value becomes", () => {
    renderMappingPane({ column: SEX_COLUMN, fill: GENDER_FILL });

    expect(screen.getByRole("table", { name: "Example" })).toBeInTheDocument();
    expect(screen.getByRole("row", { name: "1 Male" })).toBeInTheDocument();
    expect(screen.getByText("Becomes empty")).toBeInTheDocument();
  });

  it("checks a Combine formula as it is typed, and inserts a column", async () => {
    const dispatch = renderMappingPane({
      column: ONSET_COLUMN,
      fill: { kind: "expression", sql: "{first_name}" },
    });

    expect(
      screen.getByText("first_name isn't a column of this dataset."),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Formula" }), {
      target: { value: "" },
    });
    expect(dispatch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Insert column" }));
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "CaseNo", hidden: true }),
    );

    expectFill(dispatch, ONSET_COLUMN.id, {
      kind: "expression",
      sql: "{CaseNo}",
    });
  });

  it("governs a column with a dictionary entry", () => {
    const dispatch = renderMappingPane({ column: ONSET_COLUMN });

    pickMantineSelectOption("Dictionary entry", "sex");

    expect(dispatch).toHaveBeenCalledWith({
      type: "column_changed",
      columnId: ONSET_COLUMN.id,
      changes: { entryId: SEX_ENTRY_ID },
      context: CONTEXT,
    });
  });

  it("renames a column, refusing a name another column has", () => {
    const dispatch = renderMappingPane({ column: ONSET_COLUMN });
    const nameInput = screen.getByRole("textbox", { name: "Name" });

    fireEvent.change(nameInput, { target: { value: "SEX " } });
    fireEvent.blur(nameInput);
    expect(
      screen.getByText("SEX is already a column of the combined dataset."),
    ).toBeInTheDocument();
    expect(dispatch).not.toHaveBeenCalled();
    fireEvent.change(nameInput, { target: { value: "onset_date" } });
    fireEvent.blur(nameInput);

    expect(dispatch).toHaveBeenCalledWith({
      type: "column_changed",
      columnId: ONSET_COLUMN.id,
      changes: { name: "onset_date" },
      context: CONTEXT,
    });
  });

  it("removes a column", () => {
    const dispatch = renderMappingPane({ column: ONSET_COLUMN });

    fireEvent.click(
      screen.getByRole("button", { name: "Remove column rash_onset_date" }),
    );

    expect(dispatch).toHaveBeenCalledWith({
      type: "column_removed",
      columnId: ONSET_COLUMN.id,
    });
  });

  it("reads the example from the layout's first dataset with the exact fill, column, and lookups", () => {
    renderMappingPane({ column: SEX_COLUMN, fill: GENDER_FILL });

    expect(useFillExampleMock).toHaveBeenLastCalledWith({
      workspaceId: "workspace-1",
      datasetId: QUEENS_MARCH_ID,
      datasetName: "Queens 2026-03",
      fill: GENDER_FILL,
      column: SEX_COLUMN,
      codesOutputAs: "labels",
      columnNames: ["CaseNo", "GENDER", "onset_dt", "age_mo"],
      ...buildCodeListLookups(CONTEXT.entriesById),
    });
  });

  it("reads the example in the crosswalk's codes output mode", () => {
    renderMappingPane({
      column: SEX_COLUMN,
      fill: GENDER_FILL,
      draft: makeDraft({ codesOutputAs: "codes" }),
    });

    expect(useFillExampleMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ codesOutputAs: "codes" }),
    );
  });

  it("can't remove the only column", () => {
    const dispatch = renderMappingPane({
      draft: makeDraft({ columns: [CASE_ID_COLUMN] }),
    });
    const remove = screen.getByRole("button", {
      name: "Remove column case_id",
    });

    expect(remove).toBeDisabled();
    fireEvent.click(remove);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("can't remove a column while a layout is hidden", () => {
    const dispatch = renderMappingPane({
      column: ONSET_COLUMN,
      draft: makeDraft({ hiddenLayoutCount: 1 }),
    });
    const removeButton = screen.getByRole("button", {
      name: "Remove column rash_onset_date",
    });

    expect(removeButton).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(removeButton);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("explains blocked column removal when the button receives focus", async () => {
    renderMappingPane({
      column: ONSET_COLUMN,
      draft: makeDraft({ hiddenLayoutCount: 1 }),
    });

    const removeButton = screen.getByRole("button", {
      name: "Remove column rash_onset_date",
    });
    act(() => {
      removeButton.focus();
    });

    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "can't be removed",
    );
  });

  it("keeps showing the entry that governs a column even when it has no code list", () => {
    const entryId = SEX_ENTRY_ID;
    const noListEntry = { ...CONTEXT.entriesById.get(entryId)!, codeLists: [] };
    const dispatch = vi.fn();
    const draft = makeDraft();
    render(
      <MappingPane
        draft={draft}
        layout={draft.layouts.find((layout) => {
          return layout.id === QUEENS_LAYOUT_ID;
        })!}
        column={SEX_COLUMN}
        sourceColumns={DATASETS_BY_ID.get(QUEENS_MARCH_ID)!.columns}
        profilesBySourceColumn={QUEENS_PROFILES}
        dateFormatsBySourceColumn={QUEENS_DATE_FORMATS}
        context={{
          ...CONTEXT,
          entriesById: new Map([[entryId, noListEntry]]),
        }}
        dispatch={dispatch}
      />,
    );

    expect(
      screen.getByRole("combobox", { name: "Dictionary entry" }),
    ).toHaveValue("sex");
  });
});
