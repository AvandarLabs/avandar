import { prop } from "@avandar/utils";
import { FieldFilterMerges } from "./FieldFilterMerges";
import { FilterChangeReports } from "./FilterChangeReports";
import { filterRef } from "./inspectLegacyFilters";
import { LegacyFilterValues } from "./LegacyFilterValues";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ConversionChange } from "../ConversionChange.types";
import type { FilterCandidate } from "./FieldFilterMerges";
import type {
  FieldEffect,
  PageMerge,
  ChartFilters,
} from "./filterConversionTypes";
import type { LegacyFilter } from "./LegacyFilterValues";

function _describeMerge({
  losing,
  winning,
}: Readonly<{ losing: LegacyFilter; winning: LegacyFilter }>): string {
  return `Kept “${LegacyFilterValues.describeLegacyFilter(winning)}” on the shared field and removed “${LegacyFilterValues.describeLegacyFilter(losing)}” from it.`;
}

function _mergePageCandidates({
  candidates,
  charts,
  changes,
}: Readonly<{
  candidates: readonly FilterCandidate[];
  charts: readonly ChartFilters[];
  changes: ConversionChange[];
}>): { page: FilterCandidate[]; pageMerges: PageMerge[] } {
  const { survivors, merges } =
    FieldFilterMerges.mergeFiltersOnFields(candidates);
  const pageMerges = merges.map(({ losing, winning, targets }) => {
    const keys = new Set(targets.map(FieldFilterMerges.getFilterFieldKey));
    const chartsWithCopy = charts.filter((chart) => {
      const lost = chart.pageEffects.get(losing);
      if (
        lost?.type !== "field" ||
        !keys.has(FieldFilterMerges.getFilterFieldKey(lost.target))
      ) {
        return false;
      }
      const won = chart.pageEffects.get(winning);
      const { id } = chart.input.block;
      if (
        won?.type === "field" &&
        FieldFilterMerges.getFilterFieldKey(won.target) ===
          FieldFilterMerges.getFilterFieldKey(lost.target)
      ) {
        if (LegacyFilterValues.dropsStartingPredicate(losing, winning)) {
          FilterChangeReports.numbersMayChange({
            blockId: id,
            filter: losing,
            changes,
          });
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

function _reportPageMerge({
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
  merges: ReturnType<typeof FieldFilterMerges.mergeFiltersOnFields>["merges"];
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
    if (LegacyFilterValues.dropsStartingPredicate(losing, winning)) {
      FilterChangeReports.numbersMayChange({
        blockId,
        filter: losing,
        changes,
      });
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

function _getChartOwnFilters({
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
  const migrated = new Set(chart.migratedFilters.map(prop("filter")));
  const own = [...chart.ownEffects].flatMap(([filter, { target }]) => {
    return migrated.has(filter) ? [] : [{ filter, targets: [target] }];
  });
  const { survivors, merges } = FieldFilterMerges.mergeFiltersOnFields([
    ...own,
    ...chart.migratedFilters,
  ]);
  _reportOwnFilterMerges({ merges, changes, blockId });
  return survivors.map((candidate) => {
    const { filter } = candidate;
    chart.keptOwnFilters.add(filter);
    const stored = LegacyFilterValues.makeFilterFromLegacy(candidate);
    _reserveOwnFilterId({ stored, filter, usedIds, changes, blockId });
    FilterChangeReports.reportTextPattern({ filter, changes, blockId });
    FilterChangeReports.reportSelectTextMatching({ blockId, filter, changes });
    const effect = chart.ownEffects.get(filter);
    if (effect && !keepsNumbers(effect)) {
      FilterChangeReports.numbersMayChange({ blockId, filter, changes });
    }
    return { stored, legacy: filter };
  });
}

/** Combines legacy filters for the page and its charts. */
export const LegacyFilterMerges = {
  /** Merges page filters competing for the same field. */
  mergePageCandidates: _mergePageCandidates,

  /** Describes a page filter merge and any local copies. */
  reportPageMerge: _reportPageMerge,

  /** Allocates IDs and retains the surviving local filters. */
  getChartOwnFilters: _getChartOwnFilters,
};
