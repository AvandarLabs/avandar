import { filterRef } from "./inspectLegacyFilters";
import {
  describeLegacyFilter,
  dropsStartingPredicate,
  makeFilterFromLegacy,
} from "./legacyFilterValues";
import {
  getFilterFieldKey,
  mergeFiltersOnFields,
} from "./mergeFiltersOnFields";
import {
  reportTextPattern,
  reportSelectTextMatching,
  numbersMayChange,
} from "./reportFilterChanges";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ConversionChange } from "../ConversionChange.types";
import type {
  FieldEffect,
  PageMerge,
  ChartFilters,
} from "./filterConversionTypes";
import type { LegacyFilter } from "./legacyFilterValues";
import type { FilterCandidate } from "./mergeFiltersOnFields";

function _describeMerge({
  losing,
  winning,
}: Readonly<{ losing: LegacyFilter; winning: LegacyFilter }>): string {
  return `Kept “${describeLegacyFilter(winning)}” on the shared field and removed “${describeLegacyFilter(losing)}” from it.`;
}

/** Merges page filters competing for the same field. */
export function mergePageCandidates({
  candidates,
  charts,
  changes,
}: Readonly<{
  candidates: readonly FilterCandidate[];
  charts: readonly ChartFilters[];
  changes: ConversionChange[];
}>): { page: FilterCandidate[]; pageMerges: PageMerge[] } {
  const { survivors, merges } = mergeFiltersOnFields(candidates);
  const pageMerges = merges.map(({ losing, winning, targets }) => {
    const keys = new Set(targets.map(getFilterFieldKey));
    const chartsWithCopy = charts.filter((chart) => {
      const lost = chart.pageEffects.get(losing);
      if (lost?.type !== "field" || !keys.has(getFilterFieldKey(lost.target))) {
        return false;
      }
      const won = chart.pageEffects.get(winning);
      const { id } = chart.input.block;
      if (
        won?.type === "field" &&
        getFilterFieldKey(won.target) === getFilterFieldKey(lost.target)
      ) {
        if (dropsStartingPredicate(losing, winning)) {
          numbersMayChange({ blockId: id, filter: losing, changes });
        }
        return false;
      }
      chart.migratedFilters.push({ filter: losing, targets: [lost.target] });
      chart.ownEffects.set(losing, lost);
      return true;
    });
    return { losing, winning, chartsWithCopy, targets };
  });
  return { page: survivors, pageMerges };
}

/** Describes a page filter merge and any local copies. */
export function reportPageMerge({
  losing,
  winning,
  chartsWithCopy,
  targets,
}: PageMerge): ConversionChange {
  const ownChartIds = chartsWithCopy.flatMap(({ input, keptOwnFilters }) => {
    return keptOwnFilters.has(losing) ? [input.block.id] : [];
  });
  const ownDetail = ownChartIds.length
    ? ` Charts with a copy of “${losing.record.label}” as their own filter: ${ownChartIds.join(", ")}.`
    : "";
  return {
    kind: "filter_merged",
    filterRef: filterRef(losing),
    filterTargets: targets,
    detail: `${_describeMerge({ losing, winning })}${ownDetail}`,
  };
}

function _reportOwnFilterMerges({
  merges,
  changes,
  blockId,
}: Readonly<{
  merges: ReturnType<typeof mergeFiltersOnFields>["merges"];
  changes: ConversionChange[];
  blockId: string;
}>): void {
  merges.forEach(({ losing, winning, targets }) => {
    changes.push({
      blockId,
      kind: "filter_merged",
      filterRef: filterRef(losing),
      filterTargets: targets,
      detail: _describeMerge({ losing, winning }),
    });
    if (dropsStartingPredicate(losing, winning)) {
      numbersMayChange({ blockId, filter: losing, changes });
    }
  });
}

type ReserveOwnFilterIdOptions = {
  stored: DataPageDocument.Filter;
  filter: LegacyFilter;
  usedIds: Set<string>;
  changes: ConversionChange[];
  blockId: string;
};

function _reserveOwnFilterId({
  stored,
  filter,
  usedIds,
  changes,
  blockId,
}: Readonly<ReserveOwnFilterIdOptions>): void {
  const baseId = stored.id;
  let suffix = 2;
  while (usedIds.has(stored.id)) {
    stored.id = `${baseId}--${suffix}`;
    suffix += 1;
  }
  if (stored.id !== baseId) {
    changes.push({
      blockId,
      filterRef: filterRef(filter),
      convertedFilterId: stored.id,
      kind: "id_changed",
      detail: `“${stored.label}” gets its own ID, “${stored.id}”, because “${baseId}” is already used.`,
    });
  }
  usedIds.add(stored.id);
}

/** Allocates IDs and retains the surviving local filters. */
export function getChartOwnFilters({
  chart,
  usedIds,
  changes,
  keepsNumbers,
}: Readonly<{
  chart: ChartFilters;
  usedIds: Set<string>;
  changes: ConversionChange[];
  keepsNumbers: (effect: FieldEffect) => boolean;
}>): Array<{ stored: DataPageDocument.Filter; legacy: LegacyFilter }> {
  const { id: blockId } = chart.input.block;
  const migrated = new Set(
    chart.migratedFilters.map(({ filter }) => {
      return filter;
    }),
  );
  const own = [...chart.ownEffects].flatMap(([filter, { target }]) => {
    return migrated.has(filter) ? [] : [{ filter, targets: [target] }];
  });
  const { survivors, merges } = mergeFiltersOnFields([
    ...own,
    ...chart.migratedFilters,
  ]);
  _reportOwnFilterMerges({ merges, changes, blockId });
  return survivors.map((candidate) => {
    const { filter } = candidate;
    chart.keptOwnFilters.add(filter);
    const stored = makeFilterFromLegacy(candidate);
    _reserveOwnFilterId({ stored, filter, usedIds, changes, blockId });
    reportTextPattern({ filter, changes, blockId });
    reportSelectTextMatching({ blockId, filter, changes });
    const effect = chart.ownEffects.get(filter);
    if (effect && !keepsNumbers(effect)) {
      numbersMayChange({ blockId, filter, changes });
    }
    return { stored, legacy: filter };
  });
}
