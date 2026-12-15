import { CrosswalkLayout } from "$/models/crosswalks/CrosswalkLayout/CrosswalkLayout";
import { CrosswalkSql } from "$/models/crosswalks/CrosswalkSql/CrosswalkSql";
import type { Crosswalk } from "$/models/crosswalks/Crosswalk/Crosswalk";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type { CrosswalkContext } from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer.types";

/** One layout's mappings, by column id. */
export type LayoutMappings = Readonly<Record<string, CrosswalkDraft.Mapping>>;

/**
 * A layout's status from its fills. The reference is always mapped, and a
 * mapped or skipped layout keeps its status until the user changes it.
 */
export function getRefreshedStatus(
  layout: CrosswalkDraft.Layout,
  draft: CrosswalkDraft.T,
): CrosswalkLayout.Status {
  if (layout.isReference) {
    return "mapped";
  }
  if (layout.status === "mapped" || layout.status === "skipped") {
    return layout.status;
  }
  return CrosswalkLayout.getStatusAfterFill({
    columnIds: draft.columns.map((column) => {
      return column.id;
    }),
    filledColumnIds: new Set(Object.keys(draft.mappings[layout.id] ?? {})),
  });
}

/** The draft with every layout's status refreshed from its fills. */
export function refreshStatuses(draft: CrosswalkDraft.T): CrosswalkDraft.T {
  return {
    ...draft,
    layouts: draft.layouts.map((layout) => {
      return { ...layout, status: getRefreshedStatus(layout, draft) };
    }),
  };
}

/** The draft with one layout's mappings replaced and its status refreshed. */
export function withLayoutMappings(
  draft: CrosswalkDraft.T,
  layoutId: string,
  mappings: LayoutMappings,
): CrosswalkDraft.T {
  const withMappings = {
    ...draft,
    mappings: { ...draft.mappings, [layoutId]: mappings },
  };
  return {
    ...withMappings,
    layouts: draft.layouts.map((layout) => {
      return layout.id === layoutId
        ? { ...layout, status: getRefreshedStatus(layout, withMappings) }
        : layout;
    }),
  };
}

type DeriveColumnDataTypeOptions = {
  dataType: AvaDataType.T;
  entryId: DataDictionaryEntry.Id | undefined;
  codesOutputAs: Crosswalk.CodesOutput;
  context: CrosswalkContext;
};

/**
 * A column's type: a governed column (its entry has a code list) takes the
 * type its codes come out as; any other column keeps `dataType`.
 */
export function deriveColumnDataType(
  options: Readonly<DeriveColumnDataTypeOptions>,
): AvaDataType.T {
  const entry = options.entryId
    ? options.context.entriesById.get(options.entryId)
    : undefined;
  const primaryList = entry?.codeLists[0];
  return primaryList
    ? CrosswalkSql.getGovernedDataType({
        codesOutputAs: options.codesOutputAs,
        primaryPairs: primaryList.pairs,
      })
    : options.dataType;
}

/** Lowercased source column names already used by `column` fills. */
export function getUsedSourceColumns(mappings: LayoutMappings): Set<string> {
  return new Set(
    Object.values(mappings).flatMap((mapping) => {
      return mapping.fill.kind === "column"
        ? [mapping.fill.sourceColumn.toLowerCase()]
        : [];
    }),
  );
}
