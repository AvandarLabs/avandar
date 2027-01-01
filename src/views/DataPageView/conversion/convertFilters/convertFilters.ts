import { isPlainObject } from "@avandar/utils";
import { DataPageJson } from "$/models/DataPage/DataPageDocument/DataPageJson";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { doesSqlShowShares } from "$/models/DataPage/filters/doesSqlShowShares/doesSqlShowShares";
import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql";
import { applyDataPageFiltersToSql } from "@/views/DataPagesApp/DataPageFilterStateManager/applyDataPageFiltersToSql/applyDataPageFiltersToSql";
import { getChartFilterEffects } from "../getChartFilterEffects/getChartFilterEffects";
import {
  describeLegacyFilter,
  dropsStartingPredicate,
  getLegacyFilterValues,
  makeFilterFromLegacy,
  readLegacyFilter,
} from "./legacyFilterValues";
import { getFilterFieldKey, mergeFiltersOnFields } from "./mergeFiltersOnFields";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { Props as DataVizPBlockProps } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizPBlock";
import type { ConversionChange } from "../ConversionChange.types";
import type { FilterEffect } from "../getChartFilterEffects/getChartFilterEffects";
import type { GenericBlock } from "../upgradeStoredConfig/upgradeStoredConfig";
import type { DatasetField, LegacyFilter } from "./legacyFilterValues";
import type { FilterCandidate } from "./mergeFiltersOnFields";

type ChartInput = { block: DataPageDocument.GadgetBlock; props: DataVizPBlockProps };
type ChartChange = Partial<Pick<DataPageDocument.GadgetBlock, "name" | "hideName" | "settings" | "pageFilters" | "ownFilters">>;
type FieldEffect = Extract<FilterEffect, { type: "field" }>;
type PageMerge = {
  losing: LegacyFilter;
  winning: LegacyFilter;
  chartsWithCopy: ChartFilters[];
};
type ChartFilters = {
  input: ChartInput;
  pageEffects: Map<LegacyFilter, FilterEffect>;
  ownEffects: Map<LegacyFilter, FieldEffect>;
  migratedFilters: FilterCandidate[];
  keptOwnFilters: Set<LegacyFilter>;
  fixed: LegacyFilter[];
  defersToResult: boolean;
};

function _isSubscribed(props: DataVizPBlockProps, id: string): boolean {
  const subscription = props.globalFilterSubscription;
  return subscription?.mode !== "none" && (
    subscription?.mode !== "selected" || Boolean(subscription.subscribedFilterIds?.includes(id))
  );
}

function _readPageFilters(filterBlocks: readonly GenericBlock[], changes: ConversionChange[]): LegacyFilter[] {
  const registered = new Map<string, LegacyFilter>();
  filterBlocks.forEach(({ props }) => {
    const blockId = props.id;
    const filter = typeof props.filterId === "string" && typeof props.columnName === "string" && props.columnName
      ? readLegacyFilter(props, blockId, props.columnName)
      : undefined;
    if (!filter) {
      changes.push({ blockId, kind: "filter_removed", detail: "A filter was left out because it was never configured." });
      return;
    }
    const id = filter.record.filterId;
    const previous = registered.get(id);
    if (previous) {
      filter.record.value = previous.record.value ?? filter.record.value;
      changes.push({
        blockId: previous.blockId,
        kind: "filter_removed",
        detail: `“${previous.record.label}” shared an ID with “${filter.record.label}”. One filter remains.`,
      });
    }
    registered.set(id, filter);
  });
  return [...registered.values()];
}

function _inspectChart(input: ChartInput, page: readonly LegacyFilter[], fields: SourceFields, changes: ConversionChange[]): ChartFilters {
  const { props, block } = input;
  const effects = getChartFilterEffects({ props, fields });
  const fixed: LegacyFilter[] = [];
  const pageEffects = new Map<LegacyFilter, FilterEffect>();
  const ownEffects = new Map<LegacyFilter, FieldEffect>();

  function addComputed(filter: LegacyFilter, name: string): void {
    if (getLegacyFilterValues(filter).length) {
      fixed.push({ ...filter, record: { ...filter.record, columnName: name } });
      changes.push({ blockId: block.id, kind: "filter_kept_in_query", detail: `The chart will keep ${describeLegacyFilter(filter)} in its query.` });
    } else {
      changes.push({ blockId: block.id, kind: "filter_not_followed", detail: `“${filter.record.label}” filters a query result with no source field.` });
    }
  }

  page.forEach((filter) => {
    if (!_isSubscribed(props, filter.record.filterId)) {
      return;
    }
    const reference = { columnName: filter.record.columnName };
    const effect = effects.getEffect(reference);
    pageEffects.set(filter, effect);
    if (effect.type === "computed") {
      addComputed(filter, effects.getResultName(reference) ?? reference.columnName);
    }
  });

  const localFilters: unknown[] = Array.isArray(props.localFilters) ? props.localFilters : [];
  localFilters.forEach((local) => {
    const reference = isPlainObject(local)
      ? typeof local.columnId === "string" && props.columnBindingVersion === 1
        ? { columnId: local.columnId as QueryColumn.Id }
        : typeof local.columnName === "string" && local.columnName
          ? { columnName: local.columnName }
          : undefined
      : undefined;
    if (!reference) {
      changes.push({ blockId: block.id, kind: "filter_removed", detail: "A chart filter was left out because its column could not be found." });
      return;
    }
    const columnName = effects.getResultName(reference);
    const filter = readLegacyFilter(local, block.id, columnName ?? "");
    const effect = effects.getEffect(reference);
    if (!filter || effect.type === "none") {
      changes.push({ blockId: block.id, kind: "filter_removed", detail: filter ? `“${filter.record.label}” had no field to filter.` : "A chart filter was left out because it was never configured." });
      return;
    }
    if (effect.type === "computed") {
      addComputed(filter, filter.record.columnName);
    } else {
      ownEffects.set(filter, effect);
    }
  });
  return { input, fixed, pageEffects, ownEffects, migratedFilters: [], keptOwnFilters: new Set(), defersToResult: effects.defersToResult };
}

function _getPageCandidates(page: readonly LegacyFilter[], charts: readonly ChartFilters[], changes: ConversionChange[]): FilterCandidate[] {
  return page.flatMap((filter) => {
    const targets = new Map<string, DatasetField>();
    charts.forEach(({ pageEffects }) => {
      const effect = pageEffects.get(filter);
      if (effect?.type === "field") {
        targets.set(getFilterFieldKey(effect.target), effect.target);
      }
    });
    if (targets.size) {
      return [{ filter, targets: [...targets.values()] }];
    }
    changes.push({ blockId: filter.blockId, kind: "filter_removed", detail: `“${filter.record.label}” had no field to filter.` });
    return [];
  });
}

function _reportTextPattern(filter: LegacyFilter, changes: ConversionChange[], blockId?: string): void {
  const [pattern] = getLegacyFilterValues(filter);
  if (filter.mode === "contains" && pattern && /[%_]/.test(pattern)) {
    changes.push({
      ...(blockId === undefined ? {} : { blockId }),
      kind: "filter_text_pattern",
      detail: `“${filter.record.label}” starts with “${pattern}”. Percent signs and underscores now match themselves.`,
    });
  }
}

function _numbersMayChange(blockId: string, filter: LegacyFilter, changes: ConversionChange[]): void {
  changes.push({ blockId, kind: "numbers_may_change", detail: `The chart may show different numbers with “${filter.record.label}”.` });
}

function _describeMerge(losing: LegacyFilter, winning: LegacyFilter): string {
  return `Kept “${describeLegacyFilter(winning)}” on the shared field and removed “${describeLegacyFilter(losing)}” from it.`;
}

function _mergePageCandidates(
  candidates: readonly FilterCandidate[],
  charts: readonly ChartFilters[],
  changes: ConversionChange[],
): { page: FilterCandidate[]; pageMerges: PageMerge[] } {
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
      if (won?.type === "field" && getFilterFieldKey(won.target) === getFilterFieldKey(lost.target)) {
        if (dropsStartingPredicate(losing, winning)) {
          _numbersMayChange(id, losing, changes);
        }
        return false;
      }
      chart.migratedFilters.push({ filter: losing, targets: [lost.target] });
      chart.ownEffects.set(losing, lost);
      return true;
    });
    return { losing, winning, chartsWithCopy };
  });
  return { page: survivors, pageMerges };
}

function _reportPageMerge({ losing, winning, chartsWithCopy }: PageMerge): ConversionChange {
  const ownChartIds = chartsWithCopy.flatMap(({ input, keptOwnFilters }) => {
    return keptOwnFilters.has(losing) ? [input.block.id] : [];
  });
  const ownDetail = ownChartIds.length
    ? ` Charts with a copy of “${losing.record.label}” as their own filter: ${ownChartIds.join(", ")}.`
    : "";
  return { kind: "filter_merged", detail: `${_describeMerge(losing, winning)}${ownDetail}` };
}

function _getChartOwnFilters(chart: ChartFilters, usedIds: Set<string>, changes: ConversionChange[]): Array<{ stored: DataPageDocument.Filter; legacy: LegacyFilter }> {
  const { id: blockId } = chart.input.block;
  const migrated = new Set(chart.migratedFilters.map(({ filter }) => filter));
  const own = [...chart.ownEffects].flatMap(([filter, { target }]) => {
    return migrated.has(filter) ? [] : [{ filter, targets: [target] }];
  });
  const { survivors, merges } = mergeFiltersOnFields([...own, ...chart.migratedFilters]);
  merges.forEach(({ losing, winning }) => {
    changes.push({ blockId, kind: "filter_merged", detail: _describeMerge(losing, winning) });
    if (dropsStartingPredicate(losing, winning)) {
      _numbersMayChange(blockId, losing, changes);
    }
  });
  return survivors.map((candidate) => {
    const { filter } = candidate;
    chart.keptOwnFilters.add(filter);
    const stored = makeFilterFromLegacy(candidate);
    const baseId = stored.id;
    let suffix = 2;
    while (usedIds.has(stored.id)) {
      stored.id = `${baseId}--${suffix}`;
      suffix += 1;
    }
    if (stored.id !== baseId) {
      changes.push({ blockId, kind: "id_changed", detail: `“${stored.label}” gets its own ID, “${stored.id}”, because “${baseId}” is already used.` });
    }
    usedIds.add(stored.id);
    _reportTextPattern(filter, changes, blockId);
    const effect = chart.ownEffects.get(filter);
    if (effect && !effect.keepsNumbers) {
      _numbersMayChange(blockId, filter, changes);
    }
    return { stored, legacy: filter };
  });
}

function _getFixedQuery(block: DataPageDocument.GadgetBlock, fixed: readonly LegacyFilter[]): ChartChange {
  if (!fixed.length || !isPlainObject(block.settings)) {
    return {};
  }
  const { query } = block.settings;
  if (!isPlainObject(query) || typeof query.sql !== "string") {
    return {};
  }
  const { earlierStatements, lastStatement } = GadgetSql.splitLastStatement(query.sql);
  const sql = applyDataPageFiltersToSql({ sql: lastStatement, filters: fixed.map(({ record }) => record) });
  const settings = { ...block.settings, query: { ...query, sql: `${earlierStatements}${sql}` } };
  const values = fixed.map(describeLegacyFilter).join(", ");
  const name = block.name ? `${block.name} (${values})` : values;
  return DataPageJson.isJsonValue(settings) ? { settings, name, hideName: undefined } : {};
}

function _getChartChange(
  chart: ChartFilters,
  page: readonly FilterCandidate[],
  fields: SourceFields,
  usedIds: Set<string>,
  changes: ConversionChange[],
): ChartChange {
  const { block, props } = chart.input;
  const { id: blockId } = block;
  const ownCandidates = _getChartOwnFilters(chart, usedIds, changes);
  const ownFilters = ownCandidates.map(({ stored }) => stored);
  const except: string[] = [];
  const isOptedOut = props.globalFilterSubscription?.mode === "none";
  let followsFilter = ownFilters.length > 0;
  page.forEach((candidate) => {
    if (isOptedOut) {
      return;
    }
    const filter = makeFilterFromLegacy(candidate);
    const old = chart.pageEffects.get(candidate.filter);
    const oldTarget = old?.type === "field" && filter.targets.some((target) => {
      return "datasetId" in target && getFilterFieldKey(old.target) === getFilterFieldKey(target);
    }) ? old : undefined;
    const scope = BlockFilterScope.get({
      block: { ...block, ownFilters },
      fields, filters: [filter], choices: { [filter.id]: { in: ["_"] } },
    });
    const ownOnOldField = oldTarget && ownCandidates.find(({ stored }) => {
      return stored.targets.some((target) => {
        return "datasetId" in target && getFilterFieldKey(target) === getFilterFieldKey(oldTarget.target);
      });
    });
    const overridden = scope.skipped.some(({ reason }) => reason === "own_filter") ||
      (chart.defersToResult && Boolean(ownOnOldField));
    if (overridden && oldTarget) {
      const own = ownOnOldField || ownCandidates.find(({ stored }) => stored.targets.some((target) => {
        return "datasetId" in target && filter.targets.some((applied) => {
          return "datasetId" in applied && getFilterFieldKey(applied) === getFilterFieldKey(target);
        });
      }));
      const winner = own?.legacy;
      if (winner) {
        changes.push({ blockId, kind: "filter_own_wins", detail: `The chart's own filter (${describeLegacyFilter(winner)}) takes precedence over ${describeLegacyFilter(candidate.filter)}.` });
        if (dropsStartingPredicate(candidate.filter, winner)) {
          _numbersMayChange(blockId, candidate.filter, changes);
        }
      }
    } else if (!overridden && !_isSubscribed(props, filter.id)) {
      except.push(filter.id);
    } else if (!oldTarget && !chart.defersToResult && scope.applied.length) {
      except.push(filter.id);
      changes.push({ blockId, kind: "filter_turned_off", detail: `“${filter.label}” is turned off for this chart because it did not filter the result.` });
    } else if (oldTarget && !overridden) {
      followsFilter = true;
      if (!oldTarget.keepsNumbers) {
        _numbersMayChange(blockId, candidate.filter, changes);
      }
    }
  });

  const sql = props.nlQuery?.rawSql;
  if (followsFilter && typeof sql === "string" && doesSqlShowShares(sql)) {
    changes.push({ blockId, kind: "share_of_total", detail: "This chart shows part of a total. A filter may change that total." });
  }
  return {
    ..._getFixedQuery(block, chart.fixed),
    ...(ownFilters.length ? { ownFilters } : {}),
    ...(isOptedOut ? { pageFilters: "none" } : except.length ? { pageFilters: { except } } : {}),
  };
}

/**
 * Converts visible legacy filter blocks and chart filters into page filters,
 * chart settings changes, and differences to include in the dry-run report.
 */
export function convertFilters({
  filterBlocks,
  charts,
  fields,
}: Readonly<{
  filterBlocks: readonly GenericBlock[];
  charts: readonly ChartInput[];
  fields: SourceFields;
}>): {
  filters: DataPageDocument.Filter[];
  chartChanges: Map<string, ChartChange>;
  changes: ConversionChange[];
} {
  const changes: ConversionChange[] = [];
  const legacy = _readPageFilters(filterBlocks, changes);
  const chartFilters = charts.map((chart) => _inspectChart(chart, legacy, fields, changes));
  const candidates = _getPageCandidates(legacy, chartFilters, changes);
  const { page, pageMerges } = _mergePageCandidates(candidates, chartFilters, changes);
  const filters = page.map((candidate) => {
    const filter = makeFilterFromLegacy(candidate);
    changes.push({ kind: "filter_moved", detail: `“${filter.label}” moved to the page's filter bar.` });
    _reportTextPattern(candidate.filter, changes);
    return filter;
  });

  const usedIds = new Set(filters.map(({ id }) => id));
  const chartChanges = new Map<string, ChartChange>();
  chartFilters.forEach((chart) => {
    const change = _getChartChange(chart, page, fields, usedIds, changes);
    if (Object.keys(change).length > 0) {
      chartChanges.set(chart.input.block.id, change);
    }
  });
  return { filters, chartChanges, changes: [...changes, ...pageMerges.map(_reportPageMerge)] };
}
