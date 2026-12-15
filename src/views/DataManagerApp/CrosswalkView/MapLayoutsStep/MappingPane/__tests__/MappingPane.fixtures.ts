import { createElement } from "react";
import { expect, vi } from "vitest";
import { render } from "@/test-utils";
import {
  CASE_ID_COLUMN,
  CONTEXT,
  DATASETS_BY_ID,
  makeDraft,
  QUEENS_DATE_FORMATS,
  QUEENS_LAYOUT_ID,
  QUEENS_MARCH_ID,
  QUEENS_PROFILES,
  withFill,
} from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/__tests__/mapStep.fixtures";
import { MappingPane } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/MappingPane";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";

type RenderMappingPaneOptions = {
  column?: CrosswalkDraft.Column;
  fill?: CrosswalkMapping.Fill;
  status?: CrosswalkMapping.Status;
  draft?: CrosswalkDraft.T;
};

/** Renders MappingPane for Queens layout and returns the mocked dispatch. */
export function renderMappingPane(
  options: Readonly<RenderMappingPaneOptions> = {},
): ReturnType<typeof vi.fn> {
  const column = options.column ?? CASE_ID_COLUMN;
  const baseDraft = options.draft ?? makeDraft();
  const draft = options.fill
    ? withFill(baseDraft, {
        layoutId: QUEENS_LAYOUT_ID,
        columnId: column.id,
        fill: options.fill,
        status: options.status,
      })
    : baseDraft;
  const layout = draft.layouts.find((candidate) => {
    return candidate.id === QUEENS_LAYOUT_ID;
  });
  const dispatch = vi.fn();
  render(
    createElement(MappingPane, {
      draft,
      layout: layout!,
      column,
      sourceColumns: DATASETS_BY_ID.get(QUEENS_MARCH_ID)!.columns,
      profilesBySourceColumn: QUEENS_PROFILES,
      dateFormatsBySourceColumn: QUEENS_DATE_FORMATS,
      context: CONTEXT,
      dispatch,
    }),
  );
  return dispatch;
}

/** Asserts that `dispatch` was called with a `fill_set` action for Queens. */
export function expectFill(
  dispatch: ReturnType<typeof vi.fn>,
  columnId: string,
  fill: CrosswalkMapping.Fill,
): void {
  expect(dispatch).toHaveBeenCalledWith({
    type: "fill_set",
    layoutId: QUEENS_LAYOUT_ID,
    columnId,
    fill,
  });
}
