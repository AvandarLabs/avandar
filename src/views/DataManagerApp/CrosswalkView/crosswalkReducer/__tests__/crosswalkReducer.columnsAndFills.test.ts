import { describe, expect, it } from "vitest";
import { CrosswalkSql } from "$/models/crosswalks/CrosswalkSql/CrosswalkSql";
import { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import {
  BRONX,
  CONTEXT,
  getColumn,
  getLayoutOf,
  KINGS_MARCH,
  makeProfile,
  makeSeededState,
  QUEENS,
  SEX_ENTRY,
  SEX_ENTRY_ID,
  SEX_LETTERS_ID,
} from "@/views/DataManagerApp/CrosswalkView/__tests__/crosswalk.fixtures";
import {
  expectedStatus,
  fillOf,
  withSuggestion,
} from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/__tests__/crosswalkReducer.fixtures";
import {
  crosswalkReducer,
  isCrosswalkDirty,
} from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer";
import type { CrosswalkColumn } from "$/models/crosswalks/CrosswalkColumn/CrosswalkColumn";

describe("crosswalkReducer: fills and suggestions", () => {
  it("stores a set fill as confirmed and marks a filled layout for review", () => {
    let state = makeSeededState();
    const kings = getLayoutOf(state, KINGS_MARCH.id);
    state.draft.columns.forEach((column) => {
      state = crosswalkReducer(state, {
        type: "fill_set",
        layoutId: kings.id,
        columnId: column.id,
        fill: { kind: "empty" },
      });
    });

    expect(fillOf(state, kings.id, "sex")).toMatchObject({
      status: "confirmed",
      confidence: undefined,
      reason: undefined,
    });
    expect(getLayoutOf(state, KINGS_MARCH.id).status).toBe("review");
  });

  it("accepts, rejects, and accepts every suggestion", () => {
    const state = withSuggestion(makeSeededState());
    const kings = getLayoutOf(state, KINGS_MARCH.id);
    const sexId = getColumn(state, "sex").id;

    const accepted = crosswalkReducer(state, {
      type: "suggestion_accepted",
      layoutId: kings.id,
      columnId: sexId,
    });
    const rejected = crosswalkReducer(state, {
      type: "suggestion_rejected",
      layoutId: kings.id,
      columnId: sexId,
    });
    const allAccepted = crosswalkReducer(state, {
      type: "suggestions_accepted",
      layoutId: kings.id,
    });

    expect(fillOf(accepted, kings.id, "sex")).toMatchObject({
      status: "confirmed",
      reason: "same_values",
    });
    expect(fillOf(rejected, kings.id, "sex")).toBeUndefined();
    expect(
      Object.values(allAccepted.draft.mappings[kings.id] ?? {}).every(
        (mapping) => {
          return mapping.status === "confirmed";
        },
      ),
    ).toBe(true);
  });
});

describe("crosswalkReducer: layout status", () => {
  it("confirms every fill, leaves the rest empty, and marks the layout mapped", () => {
    const state = makeSeededState();
    const queens = getLayoutOf(state, QUEENS.id);
    const nextState = crosswalkReducer(state, {
      type: "layout_confirmed",
      layoutId: queens.id,
    });

    expect(getLayoutOf(nextState, QUEENS.id).status).toBe("mapped");
    nextState.draft.columns.forEach((column) => {
      expect(
        CrosswalkDraft.getFill(nextState.draft, queens.id, column.id)?.status,
      ).toBe("confirmed");
    });
    expect(fillOf(nextState, queens.id, "sex")?.fill).toEqual({
      kind: "empty",
    });
  });

  it("skips a layout and reopens it to the status its fills give", () => {
    const state = makeSeededState();
    const kings = getLayoutOf(state, KINGS_MARCH.id);
    const skipped = crosswalkReducer(state, {
      type: "layout_skipped",
      layoutId: kings.id,
    });
    const reopened = crosswalkReducer(skipped, {
      type: "layout_reopened",
      layoutId: kings.id,
    });

    expect(getLayoutOf(skipped, KINGS_MARCH.id).status).toBe("skipped");
    expect(getLayoutOf(reopened, KINGS_MARCH.id).status).toBe(
      expectedStatus(reopened, kings.id),
    );
  });

  it("never skips the reference", () => {
    const state = makeSeededState();
    const nextState = crosswalkReducer(state, {
      type: "layout_skipped",
      layoutId: getLayoutOf(state, BRONX.id).id,
    });
    expect(getLayoutOf(nextState, BRONX.id).status).toBe("mapped");
  });
});

describe("crosswalkReducer: columns", () => {
  const ADDED_ID = "55555555-0000-4000-8000-000000000001" as CrosswalkColumn.Id;

  it("adds a column with no fills and a column back to to do", () => {
    let state = makeSeededState();
    const kings = getLayoutOf(state, KINGS_MARCH.id);
    state.draft.columns.forEach((column) => {
      state = crosswalkReducer(state, {
        type: "fill_set",
        layoutId: kings.id,
        columnId: column.id,
        fill: { kind: "empty" },
      });
    });
    const nextState = crosswalkReducer(state, {
      type: "column_added",
      columnId: ADDED_ID,
      name: "outbreak",
      dataType: "boolean",
    });

    expect(nextState.draft.columns.at(-1)).toEqual({
      id: ADDED_ID,
      name: "outbreak",
      position: 3,
      dataType: "boolean",
      entryId: undefined,
    });
    expect(
      CrosswalkDraft.getFill(nextState.draft, kings.id, ADDED_ID),
    ).toBeUndefined();
    expect(getLayoutOf(nextState, KINGS_MARCH.id).status).toBe("to_do");
  });

  it("removes a column, its fills, and renumbers the rest", () => {
    const state = makeSeededState();
    const sexId = getColumn(state, "sex").id;
    const nextState = crosswalkReducer(state, {
      type: "column_removed",
      columnId: sexId,
    });

    expect(
      nextState.draft.columns.map((column) => {
        return [column.name, column.position];
      }),
    ).toEqual([
      ["case_id", 0],
      ["county", 1],
    ]);
    Object.values(nextState.draft.mappings).forEach((mappings) => {
      expect(mappings[sexId]).toBeUndefined();
    });
  });

  it("governs a column with a new entry and forgets its old code lists", () => {
    const state = makeSeededState();
    const countyId = getColumn(state, "county").id;
    const bronxId = getLayoutOf(state, BRONX.id).id;
    const withOldList = crosswalkReducer(state, {
      type: "fill_set",
      layoutId: bronxId,
      columnId: countyId,
      fill: {
        kind: "column",
        sourceColumn: "county",
        convert: undefined,
        codeListId: SEX_LETTERS_ID,
        holdsLabels: true,
      },
    });
    const withRead = { ...withOldList, readLayoutIds: [bronxId] };
    const nextState = crosswalkReducer(withRead, {
      type: "column_changed",
      columnId: countyId,
      changes: { entryId: SEX_ENTRY_ID },
      context: CONTEXT,
    });

    expect(getColumn(nextState, "county")).toMatchObject({
      entryId: SEX_ENTRY_ID,
    });
    expect(fillOf(nextState, bronxId, "county")?.fill).toMatchObject({
      codeListId: undefined,
      holdsLabels: false,
    });
    expect(nextState.readLayoutIds).toEqual([]);
  });

  it("chooses a code list from the values for a fill the user set before the column was governed", () => {
    const state = makeSeededState();
    const countyId = getColumn(state, "county").id;
    const bronxId = getLayoutOf(state, BRONX.id).id;
    const withUserFill = crosswalkReducer(state, {
      type: "fill_set",
      layoutId: bronxId,
      columnId: countyId,
      fill: {
        kind: "column",
        sourceColumn: "county",
        convert: undefined,
        codeListId: undefined,
        holdsLabels: false,
      },
    });
    const governed = crosswalkReducer(withUserFill, {
      type: "column_changed",
      columnId: countyId,
      changes: { entryId: SEX_ENTRY_ID },
      context: CONTEXT,
    });
    const nextState = crosswalkReducer(governed, {
      type: "values_read",
      layoutId: bronxId,
      sources: [
        makeProfile({
          dataset: BRONX,
          columnName: "county",
          dataType: "varchar",
          values: ["M", "F"],
        }),
      ],
      targets: [],
      dateFormatsBySourceColumn: new Map(),
      context: CONTEXT,
    });

    expect(fillOf(nextState, bronxId, "county")?.fill).toMatchObject({
      codeListId: SEX_LETTERS_ID,
      holdsLabels: false,
    });
  });

  it("removes an entry and every fill's code list", () => {
    const state = makeSeededState();
    const nextState = crosswalkReducer(state, {
      type: "column_changed",
      columnId: getColumn(state, "sex").id,
      changes: { entryId: null },
      context: CONTEXT,
    });

    expect(getColumn(nextState, "sex").entryId).toBeUndefined();
    expect(
      fillOf(nextState, getLayoutOf(nextState, BRONX.id).id, "sex")?.fill,
    ).toMatchObject({
      codeListId: undefined,
      holdsLabels: false,
    });
  });

  it("keeps what was read when a column is only renamed", () => {
    const state = makeSeededState();
    const withRead = {
      ...state,
      readLayoutIds: [getLayoutOf(state, BRONX.id).id],
    };
    const nextState = crosswalkReducer(withRead, {
      type: "column_changed",
      columnId: getColumn(state, "county").id,
      changes: { name: "borough" },
      context: CONTEXT,
    });

    expect(nextState.readLayoutIds).toEqual(withRead.readLayoutIds);
  });

  it("renames a column", () => {
    const state = makeSeededState();
    const nextState = crosswalkReducer(state, {
      type: "column_changed",
      columnId: getColumn(state, "county").id,
      changes: { name: "borough" },
      context: CONTEXT,
    });
    expect(getColumn(nextState, "borough").position).toBe(2);
  });

  it("trims the edge spaces of an added or renamed column's name", () => {
    const state = makeSeededState();
    const added = crosswalkReducer(state, {
      type: "column_added",
      columnId: "bbbbbbbb-0000-4000-8000-0000000000a2" as CrosswalkColumn.Id,
      name: " outbreak ",
      dataType: "boolean",
    });
    const renamed = crosswalkReducer(added, {
      type: "column_changed",
      columnId: getColumn(added, "county").id,
      changes: { name: " borough " },
      context: CONTEXT,
    });

    expect(getColumn(renamed, "outbreak").position).toBe(3);
    expect(getColumn(renamed, "borough").position).toBe(2);
  });
});

describe("crosswalkReducer: settings and saving", () => {
  it("re-derives governed types when codes come out as codes", () => {
    const nextState = crosswalkReducer(makeSeededState(), {
      type: "settings_changed",
      changes: { codesOutputAs: "codes" },
      context: CONTEXT,
    });

    expect(nextState.draft.codesOutputAs).toBe("codes");
    expect(getColumn(nextState, "sex").dataType).toBe(
      CrosswalkSql.getGovernedDataType({
        codesOutputAs: "codes",
        primaryPairs: SEX_ENTRY.codeLists[0]?.pairs ?? [],
      }),
    );
    expect(getColumn(nextState, "county").dataType).toBe("varchar");
  });

  it("marks the draft saved, and keeps an edit made while saving", () => {
    const state = makeSeededState();
    const sent = { ...state.draft, isSaved: true };
    const saved = crosswalkReducer(state, { type: "saved", draft: sent });
    const editedWhileSaving = crosswalkReducer(
      crosswalkReducer(state, { type: "renamed", name: "Renamed" }),
      { type: "saved", draft: sent },
    );

    expect(saved.draft).toBe(sent);
    expect(saved.savedDraft).toBe(sent);
    expect(isCrosswalkDirty(saved)).toBe(false);
    expect(editedWhileSaving.draft).toMatchObject({
      name: "Renamed",
      isSaved: true,
    });
    expect(isCrosswalkDirty(editedWhileSaving)).toBe(true);
  });

  it("counts a draft never saved as dirty", () => {
    expect(isCrosswalkDirty(makeSeededState())).toBe(true);
  });
});
