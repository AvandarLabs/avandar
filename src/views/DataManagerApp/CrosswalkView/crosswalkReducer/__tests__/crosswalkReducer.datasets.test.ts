import { describe, expect, it } from "vitest";
import { CrosswalkSql } from "$/models/crosswalks/CrosswalkSql/CrosswalkSql";
import { compileCrosswalk } from "@/lib/crosswalks/compileCrosswalk/compileCrosswalk";
import { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import {
  BRONX,
  CONTEXT,
  CROSSWALK_ID,
  getColumn,
  getLayoutOf,
  KINGS_APRIL,
  KINGS_MARCH,
  KINGS_MAY,
  makeAddedState,
  makeContext,
  makeSeededState,
  QUEENS,
  SEX_CODES_ID,
  SEX_ENTRY,
  SEX_ENTRY_ID,
  STARTING_DATASETS,
} from "@/views/DataManagerApp/CrosswalkView/__tests__/crosswalk.fixtures";
import {
  expectedStatus,
  fillOf,
} from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/__tests__/crosswalkReducer.fixtures";
import {
  canChangeReference,
  crosswalkReducer,
  makeInitialCrosswalkState,
} from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer";
import type { CrosswalkLayout } from "$/models/crosswalks/CrosswalkLayout/CrosswalkLayout";

describe("crosswalkReducer: datasets", () => {
  it("groups datasets by layout and marks one reference, mapped", () => {
    const state = makeAddedState();
    const kings = getLayoutOf(state, KINGS_MARCH.id);
    const references = state.draft.layouts.filter((layout) => {
      return layout.isReference;
    });

    expect(state.draft.layouts).toHaveLength(3);
    expect(kings.datasetIds).toEqual([KINGS_MARCH.id, KINGS_APRIL.id]);
    expect(references).toHaveLength(1);
    expect(references[0]?.status).toBe("mapped");
    expect(state.draft.layouts[0]?.datasetIds).toEqual([BRONX.id]);
  });

  it("ignores datasets already in the crosswalk, not readable, or with no columns", () => {
    const state = makeAddedState();
    const noColumns: CrosswalkLayout.Dataset = {
      id: "dddddddd-0000-4000-8000-0000000000fe" as typeof BRONX.id,
      name: "Empty upload",
      columns: [],
    };
    const nextState = crosswalkReducer(state, {
      type: "datasets_added",
      datasetIds: [
        KINGS_APRIL.id,
        "dddddddd-0000-4000-8000-0000000000ff" as typeof BRONX.id,
        noColumns.id,
      ],
      context: makeContext([...STARTING_DATASETS, KINGS_MAY, noColumns]),
    });

    expect(nextState).toBe(state);
  });

  it("prefills a layout added after the columns exist", () => {
    const state = crosswalkReducer(makeSeededState(), {
      type: "dataset_removed",
      datasetId: QUEENS.id,
    });
    const nextState = crosswalkReducer(state, {
      type: "datasets_added",
      datasetIds: [QUEENS.id],
      context: CONTEXT,
    });
    const queens = getLayoutOf(nextState, QUEENS.id);

    expect(queens.status).toBe(expectedStatus(nextState, queens.id));
    expect(nextState.draft.layouts[0]?.isReference).toBe(true);
  });

  it("carries a confirmed fill over from the most similar layout", () => {
    const seeded = makeSeededState();
    const kings = getLayoutOf(seeded, KINGS_MARCH.id);
    const withConstant = crosswalkReducer(seeded, {
      type: "fill_set",
      layoutId: kings.id,
      columnId: getColumn(seeded, "sex").id,
      fill: { kind: "constant", value: "Unknown" },
    });
    const nextState = crosswalkReducer(withConstant, {
      type: "datasets_added",
      datasetIds: [KINGS_MAY.id],
      context: CONTEXT,
    });

    expect(
      fillOf(nextState, getLayoutOf(nextState, KINGS_MAY.id).id, "sex"),
    ).toMatchObject({
      fill: { kind: "constant", value: "Unknown" },
      status: "suggested",
      reason: "similar_layout",
    });
  });

  it("drops a layout left with no dataset, but keeps the reference", () => {
    const seeded = makeSeededState();
    const queensId = getLayoutOf(seeded, QUEENS.id).id;
    const withoutQueens = crosswalkReducer(seeded, {
      type: "dataset_removed",
      datasetId: QUEENS.id,
    });
    const withoutBronx = crosswalkReducer(withoutQueens, {
      type: "dataset_removed",
      datasetId: BRONX.id,
    });

    expect(
      withoutQueens.draft.layouts.some((layout) => {
        return layout.id === queensId;
      }),
    ).toBe(false);
    expect(withoutQueens.draft.mappings[queensId]).toBeUndefined();
    expect(
      CrosswalkDraft.getReferenceLayout(withoutBronx.draft)?.datasetIds,
    ).toEqual([]);
  });
});

describe("crosswalkReducer: the reference", () => {
  it("moves the reference and clears every column and mapping", () => {
    const seeded = makeSeededState();
    const kings = getLayoutOf(seeded, KINGS_MARCH.id);
    const nextState = crosswalkReducer(seeded, {
      type: "reference_chosen",
      layoutId: kings.id,
    });

    expect(nextState.draft.layouts[0]?.id).toBe(kings.id);
    expect(nextState.draft.layouts[0]).toMatchObject({
      isReference: true,
      status: "mapped",
    });
    expect(getLayoutOf(nextState, BRONX.id)).toMatchObject({
      isReference: false,
      status: "to_do",
    });
    expect(nextState.draft.columns).toEqual([]);
    expect(nextState.draft.mappings).toEqual({});
    expect(nextState.readLayoutIds).toEqual([]);
  });

  it("refuses to move once another layout is mapped", () => {
    const seeded = makeSeededState();
    const kings = getLayoutOf(seeded, KINGS_MARCH.id);
    const confirmed = crosswalkReducer(seeded, {
      type: "layout_confirmed",
      layoutId: kings.id,
    });

    expect(canChangeReference(confirmed.draft)).toBe(false);
    expect(
      crosswalkReducer(confirmed, {
        type: "reference_chosen",
        layoutId: getLayoutOf(confirmed, QUEENS.id).id,
      }),
    ).toBe(confirmed);
  });
});

describe("crosswalkReducer: columns_seeded", () => {
  it("makes one column per reference column, governed where bound", () => {
    const state = makeSeededState();

    expect(
      state.draft.columns.map((column) => {
        return [column.name, column.position, column.entryId];
      }),
    ).toEqual([
      ["case_id", 0, undefined],
      ["sex", 1, SEX_ENTRY_ID],
      ["county", 2, undefined],
    ]);
    expect(getColumn(state, "sex").dataType).toBe(
      CrosswalkSql.getGovernedDataType({
        codesOutputAs: "labels",
        primaryPairs: SEX_ENTRY.codeLists[0]?.pairs ?? [],
      }),
    );
  });

  it("fills the reference layout from itself, confirmed", () => {
    const state = makeSeededState();
    const referenceId = getLayoutOf(state, BRONX.id).id;

    expect(fillOf(state, referenceId, "sex")).toMatchObject({
      status: "confirmed",
      fill: {
        kind: "column",
        sourceColumn: "sex",
        convert: undefined,
        codeListId: SEX_CODES_ID,
        holdsLabels: false,
      },
    });
  });

  it("prefills every other layout by name and type", () => {
    const state = makeSeededState();
    const kings = getLayoutOf(state, KINGS_MARCH.id);

    expect(fillOf(state, kings.id, "case_id")).toMatchObject({
      status: "confirmed",
      reason: "name_and_type",
      fill: { kind: "column", sourceColumn: "case_id" },
    });
    expect(fillOf(state, kings.id, "county")?.status).toBe("confirmed");
    expect(kings.status).toBe(expectedStatus(state, kings.id));
  });

  it("names the output column without the edge spaces of a padded header", () => {
    const padded: CrosswalkLayout.Dataset = {
      id: "dddddddd-0000-4000-8000-0000000000a1" as typeof BRONX.id,
      name: "Padded header",
      columns: [
        { name: "CaseNo ", dataType: "varchar" },
        { name: " county", dataType: "varchar" },
      ],
    };
    const context = makeContext([padded]);
    const added = crosswalkReducer(
      makeInitialCrosswalkState(
        CrosswalkDraft.makeEmpty({ crosswalkId: CROSSWALK_ID, name: "Padded" }),
        { isSaved: false },
      ),
      { type: "datasets_added", datasetIds: [padded.id], context },
    );
    const state = crosswalkReducer(added, {
      type: "columns_seeded",
      bindingsByColumnName: new Map(),
      context,
    });
    const referenceId = getLayoutOf(state, padded.id).id;
    const result = compileCrosswalk({
      draft: state.draft,
      datasetsById: context.datasetsById,
      entriesById: context.entriesById,
    });
    const savedNames = CrosswalkDraft.toSavePayload(state.draft).columns.map(
      (column) => {
        return column.name;
      },
    );

    expect(savedNames).toEqual(["CaseNo", "county"]);
    expect(fillOf(state, referenceId, "CaseNo")?.fill).toMatchObject({
      sourceColumn: "CaseNo ",
    });
    expect(result.status).toBe("ready");
    expect(
      result.status === "ready"
        ? result.columns.map((column) => {
            return column.name;
          })
        : [],
    ).toEqual(["source_dataset", ...savedNames]);
    expect(result.status === "ready" ? result.sql : "").toContain(
      'AS "CaseNo"',
    );
    expect(result.status === "ready" ? result.sql : "").toContain('"CaseNo "');
  });

  it("seeds only once", () => {
    const state = makeSeededState();
    expect(
      crosswalkReducer(state, {
        type: "columns_seeded",
        bindingsByColumnName: new Map(),
        context: CONTEXT,
      }),
    ).toBe(state);
  });
});
