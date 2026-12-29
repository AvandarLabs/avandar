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
} from "@/views/DataManagerApp/CrosswalkView/__tests__/crosswalk.fixtures";
import { fillOf } from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/__tests__/crosswalkReducer.fixtures";
import { crosswalkReducer } from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer";
import { withLayoutMappings } from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/prefillCrosswalkLayout";
import type { CrosswalkLayout } from "$/models/crosswalks/CrosswalkLayout/CrosswalkLayout";
import type { CrosswalkState } from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer.types";

/** `state` with a column's fill removed from a layout, status refreshed. */
function _withoutFill({
  state,
  layoutId,
  columnName,
}: Readonly<{
  state: CrosswalkState;
  layoutId: CrosswalkLayout.Id;
  columnName: string;
}>): CrosswalkState {
  const columnId = getColumn(state, columnName).id;
  const kept = Object.fromEntries(
    Object.entries(state.draft.mappings[layoutId] ?? {}).filter(
      ([candidate]) => {
        return candidate !== columnId;
      },
    ),
  );
  return { ...state, draft: withLayoutMappings(state.draft, layoutId, kept) };
}

/** The seeded state with Kings' `sex` fill removed. */
function _kingsWithoutSex(): CrosswalkState {
  const seeded = makeSeededState();
  return _withoutFill({
    state: seeded,
    layoutId: getLayoutOf(seeded, KINGS_MARCH.id).id,
    columnName: "sex",
  });
}

/** Dispatches meaning matches for a layout, Kings unless another is given. */
function _meaningFound({
  state,
  matches,
  layoutId = getLayoutOf(state, KINGS_MARCH.id).id,
}: Readonly<{
  state: CrosswalkState;
  matches: ReadonlyArray<{ columnName: string; sourceColumn: string }>;
  layoutId?: CrosswalkLayout.Id;
}>): CrosswalkState {
  return crosswalkReducer(state, {
    type: "meaning_matches_found",
    layoutId,
    matches: matches.map((match) => {
      return {
        columnId: getColumn(state, match.columnName).id,
        sourceColumn: match.sourceColumn,
      };
    }),
    sources: [
      makeProfile({
        dataset: KINGS_MARCH,
        columnName: "GENDER",
        dataType: "bigint",
        values: ["1", "2", "9"],
      }),
    ],
    context: CONTEXT,
  });
}

/** Reads Kings' values, with `GENDER` among the source columns. */
function _kingsValuesRead(state: CrosswalkState): CrosswalkState {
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

describe("crosswalkReducer: meaning_matches_found", () => {
  it("adds a suggested Meaning fill, with the code list its values fit", () => {
    const state = _kingsWithoutSex();
    const nextState = _meaningFound({
      state,
      matches: [{ columnName: "sex", sourceColumn: "GENDER" }],
    });

    expect(
      fillOf(nextState, getLayoutOf(nextState, KINGS_MARCH.id).id, "sex"),
    ).toEqual({
      id: expect.any(String),
      fill: {
        kind: "column",
        sourceColumn: "GENDER",
        convert: undefined,
        codeListId: SEX_CODES_ID,
        holdsLabels: false,
      },
      status: "suggested",
      confidence: undefined,
      reason: "meaning",
    });
  });

  it("keeps a Meaning suggestion when the layout's values are read", () => {
    const found = _meaningFound({
      state: _kingsWithoutSex(),
      matches: [{ columnName: "sex", sourceColumn: "GENDER" }],
    });
    const kingsId = getLayoutOf(found, KINGS_MARCH.id).id;
    const read = _kingsValuesRead(found);

    expect(fillOf(read, kingsId, "sex")).toEqual(fillOf(found, kingsId, "sex"));
    expect(fillOf(read, kingsId, "sex")).toMatchObject({
      status: "suggested",
      reason: "meaning",
    });
  });

  it("drops a Meaning suggestion whose source column is gone from the layout", () => {
    const found = _meaningFound({
      state: _kingsWithoutSex(),
      matches: [{ columnName: "sex", sourceColumn: "GENDER" }],
    });
    const kingsId = getLayoutOf(found, KINGS_MARCH.id).id;
    const withoutSource: CrosswalkState = {
      ...found,
      draft: {
        ...found.draft,
        layouts: found.draft.layouts.map((layout) => {
          return layout.id === kingsId
            ? {
                ...layout,
                columnNames: layout.columnNames.filter((name) => {
                  return name !== "GENDER";
                }),
              }
            : layout;
        }),
      },
    };

    expect(
      fillOf(_kingsValuesRead(withoutSource), kingsId, "sex"),
    ).toBeUndefined();
  });

  it("moves a To do layout to Review once every column has a fill", () => {
    const state = _kingsWithoutSex();
    const nextState = _meaningFound({
      state,
      matches: [{ columnName: "sex", sourceColumn: "GENDER" }],
    });

    expect(getLayoutOf(state, KINGS_MARCH.id).status).toBe("to_do");
    expect(getLayoutOf(nextState, KINGS_MARCH.id).status).toBe("review");
  });

  it("spells the source as the layout does", () => {
    const nextState = _meaningFound({
      state: _kingsWithoutSex(),
      matches: [{ columnName: "sex", sourceColumn: "gender" }],
    });

    expect(
      fillOf(nextState, getLayoutOf(nextState, KINGS_MARCH.id).id, "sex")?.fill,
    ).toMatchObject({
      sourceColumn: "GENDER",
    });
  });

  it("never replaces a fill that exists", () => {
    const state = makeSeededState();

    expect(
      _meaningFound({
        state,
        matches: [{ columnName: "case_id", sourceColumn: "onset_dt" }],
      }),
    ).toBe(state);
  });

  it("drops a source another fill reads", () => {
    const state = _kingsWithoutSex();

    expect(
      _meaningFound({
        state,
        matches: [{ columnName: "sex", sourceColumn: "CASE_ID" }],
      }),
    ).toBe(state);
  });

  it("drops a source the layout does not have", () => {
    const state = _kingsWithoutSex();

    expect(
      _meaningFound({
        state,
        matches: [{ columnName: "sex", sourceColumn: "gender_cd" }],
      }),
    ).toBe(state);
  });

  it("uses each source for one column only, first match first", () => {
    const seeded = _kingsWithoutSex();
    const kingsId = getLayoutOf(seeded, KINGS_MARCH.id).id;
    const state = _withoutFill({
      state: seeded,
      layoutId: kingsId,
      columnName: "county",
    });
    const nextState = _meaningFound({
      state,
      matches: [
        { columnName: "sex", sourceColumn: "onset_dt" },
        { columnName: "county", sourceColumn: "ONSET_DT" },
      ],
    });

    expect(fillOf(nextState, kingsId, "sex")?.fill).toMatchObject({
      sourceColumn: "onset_dt",
    });
    expect(fillOf(nextState, kingsId, "county")).toBeUndefined();
  });

  it("leaves the reference layout alone", () => {
    const seeded = makeSeededState();
    const referenceId = getLayoutOf(seeded, BRONX.id).id;
    const withoutReferenceSex = _withoutFill({
      state: seeded,
      layoutId: referenceId,
      columnName: "sex",
    });

    expect(
      _meaningFound({
        state: withoutReferenceSex,
        matches: [{ columnName: "sex", sourceColumn: "sex" }],
        layoutId: referenceId,
      }),
    ).toBe(withoutReferenceSex);
  });

  it("leaves a skipped layout alone", () => {
    const kingsWithoutSex = _kingsWithoutSex();
    const skipped = crosswalkReducer(kingsWithoutSex, {
      type: "layout_skipped",
      layoutId: getLayoutOf(kingsWithoutSex, KINGS_MARCH.id).id,
    });

    expect(
      _meaningFound({
        state: skipped,
        matches: [{ columnName: "sex", sourceColumn: "GENDER" }],
      }),
    ).toBe(skipped);
  });

  it("leaves a mapped layout alone, even with a column unfilled", () => {
    const state = _kingsWithoutSex();
    const kingsId = getLayoutOf(state, KINGS_MARCH.id).id;
    const mapped: CrosswalkState = {
      ...state,
      draft: {
        ...state.draft,
        layouts: state.draft.layouts.map((layout) => {
          return layout.id === kingsId
            ? { ...layout, status: "mapped" }
            : layout;
        }),
      },
    };

    expect(
      _meaningFound({
        state: mapped,
        matches: [{ columnName: "sex", sourceColumn: "GENDER" }],
      }),
    ).toBe(mapped);
  });
});
