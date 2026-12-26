import { uuid } from "$/lib/uuid";
import { CrosswalkLayout } from "$/models/crosswalks/CrosswalkLayout/CrosswalkLayout";
import { CrosswalkMatch } from "$/models/crosswalks/CrosswalkMatch/CrosswalkMatch";
import { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import { applyMeaningMatches } from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/applyCrosswalkMeaningMatches";
import {
  deriveColumnDataType,
  getRefreshedStatus,
  getUsedSourceColumns,
  refreshStatuses,
  withLayoutMappings,
} from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkLayoutHelpers";
import type { CrosswalkColumn } from "$/models/crosswalks/CrosswalkColumn/CrosswalkColumn";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile";
import type { LayoutMappings } from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkLayoutHelpers";
import type {
  CrosswalkAction,
  CrosswalkContext,
} from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer.types";

export {
  applyMeaningMatches,
  deriveColumnDataType,
  getRefreshedStatus,
  refreshStatuses,
  withLayoutMappings,
};
export type { LayoutMappings };

type ValuesRead = Extract<CrosswalkAction, { type: "values_read" }>;
type CarriedFill = {
  columnId: CrosswalkColumn.Id;
  fill: CrosswalkMapping.Fill;
};

/** Mappings for prefills, keeping the id of a mapping each replaces. */
function _toMappings({
  prefills,
  existing,
}: Readonly<{
  prefills: readonly CrosswalkMatch.Prefill[];
  existing: LayoutMappings;
}>): Record<string, CrosswalkDraft.Mapping> {
  return Object.fromEntries(
    prefills.map((prefill) => {
      const mapping: CrosswalkDraft.Mapping = {
        id: existing[prefill.columnId]?.id ?? uuid<CrosswalkMapping.Id>(),
        fill: prefill.fill,
        status: prefill.status,
        confidence: prefill.confidence,
        reason: prefill.reason,
      };
      return [prefill.columnId, mapping];
    }),
  );
}

/** The combined dataset's columns as name-and-type profiles to match. */
function _toNameAndTypeTargets({
  draft,
  context,
}: Readonly<{
  draft: CrosswalkDraft.T;
  context: CrosswalkContext;
}>): CrosswalkMatch.Target[] {
  const referenceDatasetId =
    CrosswalkDraft.getReferenceLayout(draft)?.datasetIds[0];
  const referenceDataset = referenceDatasetId
    ? context.datasetsById.get(referenceDatasetId)
    : undefined;
  if (!referenceDataset) {
    return [];
  }
  const profiles = CrosswalkMatch.toNameAndTypeProfiles({
    datasetId: referenceDataset.id,
    datasetName: referenceDataset.name,
    columns: draft.columns,
  });
  return draft.columns.flatMap((column, index) => {
    const profile = profiles[index];
    return profile ? [{ columnId: column.id, profile }] : [];
  });
}

/** A layout's first dataset's columns as name-and-type profiles. */
function _toNameAndTypeSources({
  layout,
  context,
}: Readonly<{
  layout: CrosswalkDraft.Layout;
  context: CrosswalkContext;
}>): ColumnProfile.T[] | undefined {
  const firstId = layout.datasetIds[0];
  const dataset = firstId ? context.datasetsById.get(firstId) : undefined;
  return dataset
    ? CrosswalkMatch.toNameAndTypeProfiles({
        datasetId: dataset.id,
        datasetName: dataset.name,
        columns: dataset.columns,
      })
    : undefined;
}

/**
 * Confirmed fills of the most similar other layout, carried over to this
 * one. The reference layout is never the source: its fills are identity
 * fills, which name-and-type matching finds anyway, and better.
 */
function _carryOverFromSimilarLayout({
  draft,
  layout,
}: Readonly<{
  draft: CrosswalkDraft.T;
  layout: CrosswalkDraft.Layout;
}>): CarriedFill[] {
  const confirmedFillsOf = (layoutId: string): CarriedFill[] => {
    return Object.entries(draft.mappings[layoutId] ?? {}).flatMap(
      ([columnId, mapping]) => {
        return mapping.status === "confirmed"
          ? [{ columnId: columnId as CrosswalkColumn.Id, fill: mapping.fill }]
          : [];
      },
    );
  };
  const candidates = draft.layouts
    .filter((candidate) => {
      return (
        candidate.id !== layout.id &&
        !candidate.isReference &&
        confirmedFillsOf(candidate.id).length > 0
      );
    })
    .map((candidate) => {
      return { id: candidate.id, columnNames: candidate.columnNames };
    });
  const similarId = CrosswalkLayout.findMostSimilarLayout({
    columnNames: layout.columnNames,
    candidates,
  });
  return similarId
    ? CrosswalkMatch.carryOverFills({
        fills: confirmedFillsOf(similarId),
        columnNames: layout.columnNames,
      })
    : [];
}

/**
 * Fills a layout from its first dataset's column names and types, carrying
 * over fills from the most similar layout first. Used when columns are
 * seeded and when a layout is added after that; values come later, when the
 * layout is opened (`values_read`).
 */
export function prefillLayoutByNameAndType(
  draft: CrosswalkDraft.T,
  layout: CrosswalkDraft.Layout,
  context: CrosswalkContext,
): CrosswalkDraft.T {
  const sources = _toNameAndTypeSources({ layout, context });
  const targets = _toNameAndTypeTargets({ draft, context });
  if (sources === undefined || targets.length === 0) {
    return draft;
  }
  const prefills = CrosswalkMatch.prefillLayout({
    columns: draft.columns,
    targets,
    sources,
    carriedOver: _carryOverFromSimilarLayout({ draft, layout }),
    entriesById: context.entriesById,
  });
  return withLayoutMappings(
    draft,
    layout.id,
    _toMappings({ prefills, existing: {} }),
  );
}

/**
 * Confirmed governed fills, given the code list their values fit. A fill the
 * user set by hand has no `reason`, so it is kept as it is, including a
 * choice of no translation. A fill whose list the matcher guessed, or left
 * pending, before the values were read has a `reason` and is chosen again
 * from them.
 */
function _chooseCodeListsFromValues({
  draft,
  confirmed,
  action,
}: Readonly<{
  draft: CrosswalkDraft.T;
  confirmed: LayoutMappings;
  action: ValuesRead;
}>): Record<string, CrosswalkDraft.Mapping> {
  return Object.fromEntries(
    Object.entries(confirmed).map(([columnId, mapping]) => {
      const { fill } = mapping;
      const column = draft.columns.find((candidate) => {
        return candidate.id === columnId;
      });
      const entry = column?.entryId
        ? action.context.entriesById.get(column.entryId)
        : undefined;
      const isChosenByUser =
        fill.kind === "column" && mapping.reason === undefined;
      if (!entry || fill.kind !== "column" || fill.convert || isChosenByUser) {
        return [columnId, mapping];
      }
      const profile = _findSourceProfile({
        sources: action.sources,
        sourceColumn: fill.sourceColumn,
      });
      const choice = profile
        ? CrosswalkMatch.chooseCodeList({ profile, entry })
        : undefined;
      return [columnId, _withChosenCodeList({ mapping, fill, choice })];
    }),
  );
}

/** The mapping with the chosen code list in its fill, or unchanged. */
function _withChosenCodeList({
  mapping,
  fill,
  choice,
}: Readonly<{
  mapping: CrosswalkDraft.Mapping;
  fill: Extract<CrosswalkMapping.Fill, { kind: "column" }>;
  choice: ReturnType<typeof CrosswalkMatch.chooseCodeList> | undefined;
}>): CrosswalkDraft.Mapping {
  if (!choice) {
    return mapping;
  }
  return {
    ...mapping,
    fill: {
      ...fill,
      codeListId: choice.codeListId,
      holdsLabels: choice.holdsLabels,
    },
  };
}

/** The source column's profile that a fill reads, matched without case. */
function _findSourceProfile({
  sources,
  sourceColumn,
}: Readonly<{
  sources: ValuesRead["sources"];
  sourceColumn: string;
}>): ValuesRead["sources"][number] | undefined {
  const foldedSourceColumn = sourceColumn.toLowerCase();
  return sources.find((candidate) => {
    return candidate.columnName.toLowerCase() === foldedSourceColumn;
  });
}

function _confirmedOnly(mappings: LayoutMappings): LayoutMappings {
  return Object.fromEntries(
    Object.entries(mappings).filter(([, mapping]) => {
      return mapping.status === "confirmed";
    }),
  );
}

/**
 * The suggested fills that meaning matches made, kept while their source
 * column is still one of the layout's. They carry no values, so reading the
 * values neither confirms nor rebuilds them.
 */
function _keptMeaningSuggestions({
  mappings,
  layout,
}: Readonly<{
  mappings: LayoutMappings;
  layout: CrosswalkDraft.Layout;
}>): LayoutMappings {
  const layoutColumns = new Set(
    layout.columnNames.map((name) => {
      return name.toLowerCase();
    }),
  );
  return Object.fromEntries(
    Object.entries(mappings).filter(([, mapping]) => {
      return (
        mapping.status === "suggested" &&
        mapping.reason === "meaning" &&
        mapping.fill.kind === "column" &&
        layoutColumns.has(mapping.fill.sourceColumn.toLowerCase())
      );
    }),
  );
}

function _prefillOpenColumns({
  draft,
  layout,
  action,
  kept,
}: Readonly<{
  draft: CrosswalkDraft.T;
  layout: CrosswalkDraft.Layout;
  action: ValuesRead;
  kept: LayoutMappings;
}>): CrosswalkMatch.Prefill[] {
  const usedSources = getUsedSourceColumns(kept);
  const isOpen = (columnId: string): boolean => {
    return kept[columnId] === undefined;
  };
  return CrosswalkMatch.prefillLayout({
    columns: draft.columns.filter((column) => {
      return isOpen(column.id);
    }),
    targets: action.targets.filter((target) => {
      return isOpen(target.columnId);
    }),
    sources: action.sources.filter((profile) => {
      return !usedSources.has(profile.columnName.toLowerCase());
    }),
    carriedOver: _carryOverFromSimilarLayout({ draft, layout }).filter(
      (carried) => {
        return isOpen(carried.columnId);
      },
    ),
    entriesById: action.context.entriesById,
    dateFormatsBySourceColumn: action.dateFormatsBySourceColumn,
  });
}

/**
 * Refills a layout from its real values. Confirmed fills are kept (a
 * governed one gets the list its values fit, unless the user chose one), and
 * so are Meaning suggestions whose source column is still in the layout.
 * Every other column is matched again, carried over first, against the
 * source columns no kept fill uses. A suggestion the values no longer
 * support is dropped. A mapped or skipped layout is left as the user left
 * it, apart from the reference, whose lists are still chosen from values.
 */
export function applyLayoutValues(
  draft: CrosswalkDraft.T,
  action: ValuesRead,
): CrosswalkDraft.T {
  const layout = draft.layouts.find((candidate) => {
    return candidate.id === action.layoutId;
  });
  if (!layout) {
    return draft;
  }
  const isSettled = layout.status === "mapped" || layout.status === "skipped";
  if (isSettled && !layout.isReference) {
    return draft;
  }
  const current = draft.mappings[layout.id] ?? {};
  const confirmed = _confirmedOnly(current);
  const meaning = _keptMeaningSuggestions({ mappings: current, layout });
  const prefills = _prefillOpenColumns({
    draft,
    layout,
    action,
    kept: {
      ...confirmed,
      ...meaning,
    },
  });
  return withLayoutMappings(draft, layout.id, {
    ..._chooseCodeListsFromValues({ draft, confirmed, action }),
    ...meaning,
    ..._toMappings({ prefills, existing: current }),
  });
}
