// @vitest-environment happy-dom
/**
 * The editor holds every tweak the user makes to a proposed draft, so these
 * cover inclusion, naming, value pickers, primary key / label interaction,
 * manual entry fields, and re-initialization.
 */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useCaseTypeDraftEditor } from "../useCaseTypeDraftEditor";
import {
  CENSUS_DATASET_ID,
  CENSUS_KEY_COLUMN_ID,
  DATASET_ID,
  makeDraft,
  NO_DATE_COLUMNS,
  PK_COLUMN_ID,
  POPULATION_COLUMN_ID,
  renderDraftEditor,
  STATE_COLUMN_ID,
} from "./useCaseTypeDraftEditor.fixtures";
import type { ChatProposedCaseType } from "$/types/chat.types";

describe("useCaseTypeDraftEditor", () => {
  it("switches a field to every value and back, keeping its value picker", () => {
    const { result } = renderDraftEditor();

    act(() => {
      result.current.setAttributeValueShape(POPULATION_COLUMN_ID, "list");
    });
    const listed = result.current.draft.attributes.find((attribute) => {
      return attribute.columnId === POPULATION_COLUMN_ID;
    });
    expect(listed?.valueShape).toBe("list");

    act(() => {
      result.current.setAttributeValueShape(POPULATION_COLUMN_ID, "single");
    });
    const single = result.current.draft.attributes.find((attribute) => {
      return attribute.columnId === POPULATION_COLUMN_ID;
    });
    expect(single).toMatchObject({
      valueShape: "single",
      valuePickerRuleType: "max",
    });
  });

  it("keeps a field to one value once it becomes the label", () => {
    const { result } = renderDraftEditor();

    act(() => {
      result.current.setAttributeValueShape(POPULATION_COLUMN_ID, "list");
    });
    act(() => {
      result.current.setLabelColumnId(POPULATION_COLUMN_ID);
    });

    expect(
      result.current.draft.attributes.find((attribute) => {
        return attribute.columnId === POPULATION_COLUMN_ID;
      })?.valueShape,
    ).toBe("single");
  });

  it("keeps a field to one value once it becomes a join key", () => {
    const { result } = renderDraftEditor();

    act(() => {
      result.current.setAttributeValueShape(POPULATION_COLUMN_ID, "list");
    });
    act(() => {
      result.current.setPrimaryKeyColumnId(
        CENSUS_DATASET_ID,
        POPULATION_COLUMN_ID,
      );
    });

    expect(
      result.current.draft.attributes.find((attribute) => {
        return attribute.columnId === POPULATION_COLUMN_ID;
      })?.valueShape,
    ).toBe("single");
  });

  it("refuses to make the label keep every value", () => {
    const { result } = renderDraftEditor();

    act(() => {
      result.current.setAttributeValueShape(STATE_COLUMN_ID, "list");
    });

    expect(
      result.current.draft.attributes.find((attribute) => {
        return attribute.columnId === STATE_COLUMN_ID;
      })?.valueShape,
    ).toBe("single");
  });

  it("toggles an attribute's inclusion without touching the others", () => {
    const { result } = renderDraftEditor();

    act(() => {
      result.current.toggleAttribute(STATE_COLUMN_ID);
    });

    expect(result.current.draft.attributes).toMatchObject([
      { columnId: PK_COLUMN_ID, isIncluded: true },
      { columnId: STATE_COLUMN_ID, isIncluded: false },
      { columnId: CENSUS_KEY_COLUMN_ID, isIncluded: true },
      { columnId: POPULATION_COLUMN_ID, isIncluded: true },
    ]);
  });

  it("renames a single attribute", () => {
    const { result } = renderDraftEditor();

    act(() => {
      result.current.setAttributeName(STATE_COLUMN_ID, "Reporting state");
    });

    expect(result.current.draft.attributes[1]?.name).toBe("Reporting state");
    expect(result.current.draft.attributes[0]?.name).toBe("Row id");
  });

  it("changes one attribute's value picker", () => {
    const { result } = renderDraftEditor();

    act(() => {
      result.current.setAttributeValuePicker(STATE_COLUMN_ID, "max");
    });

    expect(result.current.draft.attributes[1]?.valuePickerRuleType).toBe("max");
  });

  it("changes one dataset's join key and leaves the other alone", () => {
    const { result } = renderDraftEditor();

    act(() => {
      result.current.toggleAttribute(STATE_COLUMN_ID);
    });
    act(() => {
      result.current.setPrimaryKeyColumnId(DATASET_ID, STATE_COLUMN_ID);
    });

    expect(result.current.draft.sourceDatasets).toEqual([
      { datasetId: DATASET_ID, primaryKeyColumnId: STATE_COLUMN_ID },
      {
        datasetId: CENSUS_DATASET_ID,
        primaryKeyColumnId: CENSUS_KEY_COLUMN_ID,
      },
    ]);
    // The new key must be mapped, or its dataset cannot be matched to a case.
    expect(result.current.draft.attributes[1]?.isIncluded).toBe(true);
  });

  it("groups attributes by the dataset each one reads", () => {
    const { result } = renderDraftEditor();

    expect(
      result.current.sourceGroups.map((group) => {
        return [
          group.datasetId,
          group.attributes.map((attribute) => {
            return attribute.name;
          }),
        ];
      }),
    ).toEqual([
      [DATASET_ID, ["Row id", "State"]],
      [CENSUS_DATASET_ID, ["Census county code", "Population"]],
    ]);
  });

  it("includes a newly chosen label column", () => {
    const { result } = renderDraftEditor();

    act(() => {
      result.current.toggleAttribute(STATE_COLUMN_ID);
    });
    act(() => {
      result.current.setLabelColumnId(STATE_COLUMN_ID);
    });

    expect(result.current.draft.attributes[1]?.isIncluded).toBe(true);
  });

  it("adds a manual entry attribute already included", () => {
    const { result } = renderDraftEditor();

    act(() => {
      result.current.addManualEntryAttribute("Triage status");
    });

    expect(result.current.draft.manualEntryAttributes).toMatchObject([
      { name: "Review notes", isIncluded: false },
      { name: "Triage status", isIncluded: true },
    ]);
  });

  it("ignores a blank or duplicate manual entry attribute", () => {
    const { result } = renderDraftEditor();

    act(() => {
      result.current.addManualEntryAttribute("   ");
    });
    act(() => {
      result.current.addManualEntryAttribute("Review notes");
    });

    expect(result.current.draft.manualEntryAttributes).toHaveLength(1);
  });

  it("toggles a manual entry attribute by name", () => {
    const { result } = renderDraftEditor();

    act(() => {
      result.current.toggleManualEntryAttribute("Review notes");
    });

    expect(result.current.draft.manualEntryAttributes[0]?.isIncluded).toBe(
      true,
    );
  });

  it("blocks creation while the name is blank", () => {
    const { result } = renderDraftEditor();

    expect(result.current.canCreate).toBe(true);

    act(() => {
      result.current.setName("  ");
    });

    expect(result.current.canCreate).toBe(false);
  });

  it("re-initializes when the model proposes a revised draft", () => {
    const { result, rerender } = renderHook(
      ({ draft }: { draft: ChatProposedCaseType }) => {
        return useCaseTypeDraftEditor({
          proposedDraft: draft,
          dateColumnOptionsByDatasetId: NO_DATE_COLUMNS,
        });
      },
      { initialProps: { draft: makeDraft() } },
    );

    act(() => {
      result.current.setName("Edited locally");
    });
    rerender({ draft: { ...makeDraft(), name: "Revised proposal" } });

    expect(result.current.draft.name).toBe("Revised proposal");
  });
});
