import { describe, expect, it } from "vitest";
import {
  BRONX,
  CONTEXT,
  getColumn,
  getLayoutOf,
  KINGS_MARCH,
  makeProfile,
  makeSeededState,
  SEX_CODES_ID,
  SEX_ENTRY_ID,
  SEX_LETTERS_ID,
} from "@/views/DataManagerApp/CrosswalkView/__tests__/crosswalk.fixtures";
import { fillOf } from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/__tests__/crosswalkReducer.fixtures";
import { crosswalkReducer } from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer";
import type { CrosswalkLayout } from "$/models/crosswalks/CrosswalkLayout/CrosswalkLayout";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type { CrosswalkState } from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer.types";

describe("crosswalkReducer: values_read", () => {
  it("chooses a code list for a confirmed governed fill that has none", () => {
    const state = makeSeededState(
      new Map([
        [
          "sex",
          { entryId: SEX_ENTRY_ID, codeListId: undefined, holdsLabels: false },
        ],
      ]),
    );
    const referenceId = getLayoutOf(state, BRONX.id).id;
    const nextState = crosswalkReducer(state, {
      type: "values_read",
      layoutId: referenceId,
      sources: [
        makeProfile({
          dataset: BRONX,
          columnName: "sex",
          dataType: "varchar",
          values: ["M", "F"],
        }),
      ],
      targets: [],
      dateFormatsBySourceColumn: new Map(),
      context: CONTEXT,
    });

    expect(fillOf(nextState, referenceId, "sex")?.fill).toMatchObject({
      codeListId: SEX_LETTERS_ID,
      holdsLabels: false,
    });
    expect(nextState.readLayoutIds).toEqual([referenceId]);
  });

  it("chooses again a code list the matcher guessed before the values were read", () => {
    const state = makeSeededState(
      new Map([
        [
          "sex",
          { entryId: SEX_ENTRY_ID, codeListId: undefined, holdsLabels: false },
        ],
      ]),
    );
    const referenceId = getLayoutOf(state, BRONX.id).id;
    const sexId = getColumn(state, "sex").id;
    const guessed = {
      ...state,
      draft: {
        ...state.draft,
        mappings: {
          ...state.draft.mappings,
          [referenceId]: {
            ...state.draft.mappings[referenceId],
            [sexId]: {
              ...state.draft.mappings[referenceId]![sexId]!,
              fill: {
                kind: "column" as const,
                sourceColumn: "sex",
                convert: undefined,
                codeListId: SEX_CODES_ID,
                holdsLabels: false,
              },
              reason: "name_and_type" as const,
              confidence: 0.95,
            },
          },
        },
      },
    };
    const nextState = crosswalkReducer(guessed, {
      type: "values_read",
      layoutId: referenceId,
      sources: [
        makeProfile({
          dataset: BRONX,
          columnName: "sex",
          dataType: "varchar",
          values: ["M", "F"],
        }),
      ],
      targets: [],
      dateFormatsBySourceColumn: new Map(),
      context: CONTEXT,
    });

    expect(fillOf(nextState, referenceId, "sex")?.fill).toMatchObject({
      codeListId: SEX_LETTERS_ID,
    });
  });

  it("keeps a code list the user chose", () => {
    const state = makeSeededState(
      new Map([
        [
          "sex",
          { entryId: SEX_ENTRY_ID, codeListId: undefined, holdsLabels: false },
        ],
      ]),
    );
    const referenceId = getLayoutOf(state, BRONX.id).id;
    const chosen = crosswalkReducer(state, {
      type: "fill_set",
      layoutId: referenceId,
      columnId: getColumn(state, "sex").id,
      fill: {
        kind: "column",
        sourceColumn: "sex",
        convert: undefined,
        codeListId: SEX_CODES_ID,
        holdsLabels: false,
      },
    });
    const nextState = crosswalkReducer(chosen, {
      type: "values_read",
      layoutId: referenceId,
      sources: [
        makeProfile({
          dataset: BRONX,
          columnName: "sex",
          dataType: "varchar",
          values: ["M", "F"],
        }),
      ],
      targets: [],
      dateFormatsBySourceColumn: new Map(),
      context: CONTEXT,
    });

    expect(fillOf(nextState, referenceId, "sex")?.fill).toMatchObject({
      codeListId: SEX_CODES_ID,
    });
  });

  it("keeps a choice of no translation the user made", () => {
    const state = makeSeededState(
      new Map([
        [
          "sex",
          { entryId: SEX_ENTRY_ID, codeListId: undefined, holdsLabels: false },
        ],
      ]),
    );
    const referenceId = getLayoutOf(state, BRONX.id).id;
    const chosen = crosswalkReducer(state, {
      type: "fill_set",
      layoutId: referenceId,
      columnId: getColumn(state, "sex").id,
      fill: {
        kind: "column",
        sourceColumn: "sex",
        convert: undefined,
        codeListId: undefined,
        holdsLabels: false,
      },
    });
    const nextState = crosswalkReducer(chosen, {
      type: "values_read",
      layoutId: referenceId,
      sources: [
        makeProfile({
          dataset: BRONX,
          columnName: "sex",
          dataType: "varchar",
          values: ["M", "F"],
        }),
      ],
      targets: [],
      dateFormatsBySourceColumn: new Map(),
      context: CONTEXT,
    });

    expect(fillOf(nextState, referenceId, "sex")?.fill).toMatchObject({
      codeListId: undefined,
    });
  });

  it("ignores values read for a layout that is not in the crosswalk", () => {
    const state = makeSeededState();
    const nextState = crosswalkReducer(state, {
      type: "values_read",
      layoutId:
        "99999999-0000-4000-8000-000000000001" as (typeof state.draft.layouts)[number]["id"],
      sources: [],
      targets: [],
      dateFormatsBySourceColumn: new Map(),
      context: CONTEXT,
    });

    expect(nextState).toBe(state);
  });

  it("never replaces a confirmed fill", () => {
    const seeded = makeSeededState();
    const kings = getLayoutOf(seeded, KINGS_MARCH.id);
    const countyId = getColumn(seeded, "county").id;
    const withConstant = crosswalkReducer(seeded, {
      type: "fill_set",
      layoutId: kings.id,
      columnId: countyId,
      fill: { kind: "constant", value: "Kings" },
    });
    const nextState = crosswalkReducer(withConstant, {
      type: "values_read",
      layoutId: kings.id,
      sources: [
        makeProfile({
          dataset: KINGS_MARCH,
          columnName: "case_id",
          dataType: "varchar",
        }),
        makeProfile({
          dataset: KINGS_MARCH,
          columnName: "county",
          dataType: "varchar",
        }),
      ],
      targets: [
        {
          columnId: getColumn(seeded, "case_id").id,
          profile: makeProfile({
            dataset: BRONX,
            columnName: "case_id",
            dataType: "varchar",
          }),
        },
        {
          columnId: countyId,
          profile: makeProfile({
            dataset: BRONX,
            columnName: "county",
            dataType: "varchar",
          }),
        },
      ],
      dateFormatsBySourceColumn: new Map(),
      context: CONTEXT,
    });

    expect(fillOf(nextState, kings.id, "county")?.fill).toEqual({
      kind: "constant",
      value: "Kings",
    });
    expect(fillOf(nextState, kings.id, "case_id")?.status).toBe("confirmed");
    expect(nextState.readLayoutIds).toContain(kings.id);
  });
});

describe("crosswalkReducer: values_read on a mapped or skipped layout", () => {
  /** Kings with a confirmed governed fill whose list was only matched. */
  function _kingsWithMatchedList(
    status: CrosswalkLayout.Status,
  ): CrosswalkState {
    const seeded = makeSeededState();
    const kingsId = getLayoutOf(seeded, KINGS_MARCH.id).id;
    const sexId = getColumn(seeded, "sex").id;
    const matched: CrosswalkDraft.Mapping = {
      id: "44444444-0000-4000-8000-000000000002" as CrosswalkMapping.Id,
      fill: {
        kind: "column",
        sourceColumn: "GENDER",
        convert: undefined,
        codeListId: SEX_LETTERS_ID,
        holdsLabels: false,
      },
      status: "confirmed",
      confidence: undefined,
      reason: "name_and_type",
    };
    return {
      ...seeded,
      draft: {
        ...seeded.draft,
        layouts: seeded.draft.layouts.map((layout) => {
          return layout.id === kingsId ? { ...layout, status } : layout;
        }),
        mappings: {
          ...seeded.draft.mappings,
          [kingsId]: { ...seeded.draft.mappings[kingsId], [sexId]: matched },
        },
      },
    };
  }

  function _read(state: CrosswalkState): CrosswalkState {
    return crosswalkReducer(state, {
      type: "values_read",
      layoutId: getLayoutOf(state, KINGS_MARCH.id).id,
      sources: [
        makeProfile({
          dataset: KINGS_MARCH,
          columnName: "GENDER",
          dataType: "bigint",
          values: ["1", "2", "9"],
        }),
      ],
      targets: [],
      dateFormatsBySourceColumn: new Map(),
      context: CONTEXT,
    });
  }

  it.each(["mapped", "skipped"] as const)(
    "leaves the fills of a %s layout as they are",
    (status) => {
      const state = _kingsWithMatchedList(status);
      const nextState = _read(state);

      expect(nextState.draft).toBe(state.draft);
      expect(nextState.readLayoutIds).toContain(
        getLayoutOf(state, KINGS_MARCH.id).id,
      );
    },
  );

  it("still chooses the list for a layout that is not mapped", () => {
    const nextState = _read(_kingsWithMatchedList("review"));

    expect(
      fillOf(nextState, getLayoutOf(nextState, KINGS_MARCH.id).id, "sex")?.fill,
    ).toMatchObject({ codeListId: SEX_CODES_ID });
  });
});
