import { prop } from "@avandar/utils";
import { CrosswalkLayout } from "$/models/crosswalks/CrosswalkLayout/CrosswalkLayout";
import { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import {
  getColumn,
  getLayoutOf,
  KINGS_MARCH,
  SEX_CODES_ID,
} from "@/views/DataManagerApp/CrosswalkView/__tests__/crosswalk.fixtures";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { CrosswalkState } from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer.types";

/** Reads a column's fill from `state` by layout id and column name. */
export function fillOf(
  state: CrosswalkState,
  layoutId: string,
  columnName: string,
): CrosswalkDraft.Mapping | undefined {
  return CrosswalkDraft.getFill(
    state.draft,
    layoutId,
    getColumn(state, columnName).id,
  );
}

/** Computes the layout status implied by `state`'s filled columns. */
export function expectedStatus(
  state: CrosswalkState,
  layoutId: string,
): CrosswalkLayout.Status {
  return CrosswalkLayout.getStatusAfterFill({
    columnIds: state.draft.columns.map(prop("id")),
    filledColumnIds: new Set(Object.keys(state.draft.mappings[layoutId] ?? {})),
  });
}

/** Adds a suggested `same_values` sex mapping to the Kings layout. */
export function withSuggestion(state: CrosswalkState): CrosswalkState {
  const kings = getLayoutOf(state, KINGS_MARCH.id);
  const sexId = getColumn(state, "sex").id;
  const suggestion: CrosswalkDraft.Mapping = {
    id: "44444444-0000-4000-8000-000000000001" as CrosswalkMapping.Id,
    fill: {
      kind: "column",
      sourceColumn: "GENDER",
      convert: undefined,
      codeListId: SEX_CODES_ID,
      holdsLabels: false,
    },
    status: "suggested",
    confidence: 0.7,
    reason: "same_values",
  };
  return {
    ...state,
    draft: {
      ...state.draft,
      mappings: {
        ...state.draft.mappings,
        [kings.id]: { ...state.draft.mappings[kings.id], [sexId]: suggestion },
      },
    },
  };
}
