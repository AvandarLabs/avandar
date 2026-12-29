import { prop } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import {
  CONTEXT,
  CROSSWALK_ID,
  getColumn,
  getLayoutOf,
  KINGS_MARCH,
  makeSeededState,
  STARTING_DATASETS,
} from "@/views/DataManagerApp/CrosswalkView/__tests__/crosswalk.fixtures";
import {
  canChangeReference,
  crosswalkReducer,
  isCrosswalkDirty,
  makeInitialCrosswalkState,
} from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer";

describe("crosswalkReducer: hidden layouts", () => {
  it("does not choose a reference when the crosswalk's reference is hidden", () => {
    const hiddenReference = makeInitialCrosswalkState(
      {
        ...CrosswalkDraft.makeEmpty({
          crosswalkId: CROSSWALK_ID,
          name: "Measles line lists",
        }),
        hiddenLayoutCount: 1,
      },
      { isSaved: true },
    );
    const nextState = crosswalkReducer(hiddenReference, {
      type: "datasets_added",
      datasetIds: STARTING_DATASETS.map(prop("id")),
      context: CONTEXT,
    });

    expect(nextState.draft.layouts.length).toBeGreaterThan(0);
    expect(CrosswalkDraft.getReferenceLayout(nextState.draft)).toBeUndefined();
  });

  it("refuses to move the reference while a layout is hidden", () => {
    const seeded = makeSeededState();
    const hidden = {
      ...seeded,
      draft: { ...seeded.draft, hiddenLayoutCount: 1 },
    };

    expect(canChangeReference(hidden.draft)).toBe(false);
    expect(
      crosswalkReducer(hidden, {
        type: "reference_chosen",
        layoutId: getLayoutOf(hidden, KINGS_MARCH.id).id,
      }),
    ).toBe(hidden);
  });

  it("keeps every column while a layout is hidden", () => {
    const seeded = makeSeededState();
    const hidden = {
      ...seeded,
      draft: { ...seeded.draft, hiddenLayoutCount: 2 },
    };

    expect(
      crosswalkReducer(hidden, {
        type: "column_removed",
        columnId: getColumn(hidden, "sex").id,
      }),
    ).toBe(hidden);
  });

  it("takes the hidden-layout count a save reports, keeping an edit made while saving", () => {
    const seeded = makeSeededState();
    const sent = { ...seeded.draft, isSaved: true, hiddenLayoutCount: 1 };
    const saved = crosswalkReducer(seeded, { type: "saved", draft: sent });
    const editedWhileSaving = crosswalkReducer(
      crosswalkReducer(seeded, { type: "renamed", name: "Renamed" }),
      { type: "saved", draft: sent },
    );

    expect(saved.draft.hiddenLayoutCount).toBe(1);
    expect(editedWhileSaving.draft).toMatchObject({
      name: "Renamed",
      hiddenLayoutCount: 1,
    });
    expect(isCrosswalkDirty(editedWhileSaving)).toBe(true);
    expect(canChangeReference(editedWhileSaving.draft)).toBe(false);
  });

  it("omits a reference that became hidden from the next save while keeping an in-flight edit", () => {
    const seeded = makeSeededState();
    const reference = CrosswalkDraft.getReferenceLayout(seeded.draft)!;
    const edited = crosswalkReducer(seeded, {
      type: "renamed",
      name: "Renamed",
    });
    const saved = crosswalkReducer(edited, {
      type: "saved",
      draft: { ...seeded.draft, isSaved: true, hiddenLayoutCount: 1 },
      hiddenLayoutIds: [reference.id],
    });

    expect(CrosswalkDraft.toSavePayload(saved.draft)).toMatchObject({
      settings: { name: "Renamed" },
      layouts: expect.not.arrayContaining([
        expect.objectContaining({ id: reference.id }),
      ]),
      mappings: expect.not.arrayContaining([
        expect.objectContaining({ layoutId: reference.id }),
      ]),
    });
    expect(
      saved.savedDraft?.layouts.some((layout) => {
        return layout.id === reference.id;
      }),
    ).toBe(false);
    expect(isCrosswalkDirty(saved)).toBe(true);
  });
});
