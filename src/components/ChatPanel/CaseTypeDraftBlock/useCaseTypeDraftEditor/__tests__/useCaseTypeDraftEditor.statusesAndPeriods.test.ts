// @vitest-environment happy-dom
/**
 * Covers status sets, reserved status naming, and per-period bucketed fields
 * in `useCaseTypeDraftEditor`.
 */
import { act } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  CENSUS_DATASET_ID,
  CENSUS_DATE_COLUMN_ID,
  makeDraft,
  PK_COLUMN_ID,
  POPULATION_COLUMN_ID,
  renderDraftEditor,
  STATE_COLUMN_ID,
} from "./useCaseTypeDraftEditor.fixtures";
import type { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";

describe("useCaseTypeDraftEditor statuses and periods", () => {
  it("starts from the proposed statuses with the named default", () => {
    const { result } = renderDraftEditor({
      proposedDraft: {
        ...makeDraft(),
        statuses: [
          { name: "Suspected", description: "", color: "#fab005" },
          { name: "Confirmed", description: "", color: "#fa5252" },
        ],
        defaultStatusName: "Confirmed",
      },
    });

    const { statusSet } = result.current;
    expect(
      statusSet.statuses.map((status) => {
        return status.name;
      }),
    ).toEqual(["Suspected", "Confirmed"]);
    expect(statusSet.defaultStatusId).toBe(statusSet.statuses[1]?.id);
  });

  it("starts from the default statuses when the proposal has none", () => {
    const { result } = renderDraftEditor();

    expect(
      result.current.statusSet.statuses.map((status) => {
        return status.name;
      }),
    ).toEqual(["Active", "Inactive"]);
  });

  it("carries an edited status set into the draft it creates", () => {
    const { result } = renderDraftEditor();
    const [active, inactive] = result.current.statusSet.statuses;
    const edited: ConceptStatus.SetValue = {
      statuses: [{ ...active!, name: " Open " }, inactive!],
      defaultStatusId: inactive!.id,
    };

    act(() => {
      result.current.setStatusSet(edited);
    });

    expect(
      result.current.draft.statuses?.map((status) => {
        return status.name;
      }),
    ).toEqual(["Open", "Inactive"]);
    expect(result.current.draft.defaultStatusName).toBe("Inactive");
  });

  it("blocks creation while the status set has a problem", () => {
    const { result } = renderDraftEditor();

    act(() => {
      result.current.setStatusSet({ statuses: [], defaultStatusId: undefined });
    });

    expect(result.current.canCreate).toBe(false);
  });

  it("blocks creation while an included attribute is named status", () => {
    const { result } = renderDraftEditor();

    act(() => {
      result.current.setAttributeName(STATE_COLUMN_ID, " Status ");
    });

    expect(result.current.canCreate).toBe(false);
  });

  it("refuses a hand-filled field named status", () => {
    const { result } = renderDraftEditor();

    act(() => {
      result.current.addManualEntryAttribute("status");
    });

    expect(
      result.current.draft.manualEntryAttributes.map((attribute) => {
        return attribute.name;
      }),
    ).toEqual(["Review notes"]);
  });

  it("keeps a column's value per month by the date column chosen", () => {
    const { result } = renderDraftEditor();

    act(() => {
      result.current.setAttributeBucket(POPULATION_COLUMN_ID, {
        bucketGrain: "month",
        bucketColumnId: CENSUS_DATE_COLUMN_ID,
      });
    });

    expect(
      result.current.draft.attributes.find((attribute) => {
        return attribute.columnId === POPULATION_COLUMN_ID;
      }),
    ).toMatchObject({
      valueShape: "bucketed_list",
      bucketGrain: "month",
      bucketColumnId: CENSUS_DATE_COLUMN_ID,
      valuePickerRuleType: "max",
    });
  });

  it("drops the period when a column goes back to one value", () => {
    const { result } = renderDraftEditor();

    act(() => {
      result.current.setAttributeBucket(POPULATION_COLUMN_ID, {
        bucketGrain: "month",
        bucketColumnId: CENSUS_DATE_COLUMN_ID,
      });
    });
    act(() => {
      result.current.setAttributeValueShape(POPULATION_COLUMN_ID, "single");
    });

    const population = result.current.draft.attributes.find((attribute) => {
      return attribute.columnId === POPULATION_COLUMN_ID;
    });
    expect(population?.valueShape).toBe("single");
    expect(population).not.toHaveProperty("bucketGrain");
    expect(population).not.toHaveProperty("bucketColumnId");
  });

  it("keeps a join key at one value when asked for a period", () => {
    const { result } = renderDraftEditor();

    act(() => {
      result.current.setAttributeBucket(PK_COLUMN_ID, {
        bucketGrain: "month",
        bucketColumnId: CENSUS_DATE_COLUMN_ID,
      });
    });

    expect(
      result.current.draft.attributes.find((attribute) => {
        return attribute.columnId === PK_COLUMN_ID;
      })?.valueShape,
    ).toBe("single");
  });

  it("drops a column's period when it becomes the label", () => {
    const { result } = renderDraftEditor();

    act(() => {
      result.current.setAttributeBucket(POPULATION_COLUMN_ID, {
        bucketGrain: "month",
        bucketColumnId: CENSUS_DATE_COLUMN_ID,
      });
    });
    act(() => {
      result.current.setLabelColumnId(POPULATION_COLUMN_ID);
    });

    const population = result.current.draft.attributes.find((attribute) => {
      return attribute.columnId === POPULATION_COLUMN_ID;
    });
    expect(population?.valueShape).toBe("single");
    expect(population).not.toHaveProperty("bucketGrain");
  });

  it("cannot create while an included per-period field has no date column", () => {
    const { result } = renderDraftEditor();

    act(() => {
      result.current.setAttributeBucket(POPULATION_COLUMN_ID, {
        bucketGrain: "month",
        bucketColumnId: undefined,
      });
    });

    expect(result.current.canCreate).toBe(false);
  });

  it("cannot create while a per-period field names a date column its dataset does not offer", () => {
    const { result } = renderDraftEditor({
      dateColumnOptionsByDatasetId: {
        [CENSUS_DATASET_ID]: [
          { value: CENSUS_DATE_COLUMN_ID, label: "census_date" },
        ],
      },
    });

    act(() => {
      result.current.setAttributeBucket(POPULATION_COLUMN_ID, {
        bucketGrain: "month",
        bucketColumnId: "6f708192-dddd-4bbb-8ccc-ddddeeeeffff",
      });
    });

    expect(result.current.canCreate).toBe(false);
  });

  it("can create once the per-period field names one of its dataset's date columns", () => {
    const { result } = renderDraftEditor({
      dateColumnOptionsByDatasetId: {
        [CENSUS_DATASET_ID]: [
          { value: CENSUS_DATE_COLUMN_ID, label: "census_date" },
        ],
      },
    });

    act(() => {
      result.current.setAttributeBucket(POPULATION_COLUMN_ID, {
        bucketGrain: "month",
        bucketColumnId: CENSUS_DATE_COLUMN_ID,
      });
    });

    expect(result.current.canCreate).toBe(true);
  });
});
