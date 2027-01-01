import { isPlainObject } from "@avandar/utils";
import { normalizeSqlForSubquery } from "@avandar/utils/sql";
import { DataPageJson } from "$/models/DataPage/DataPageDocument/DataPageJson";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { doesSqlShowShares } from "$/models/DataPage/filters/doesSqlShowShares/doesSqlShowShares";
import { ChartGadgetDescriptor } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql";
import { applyDataPageFiltersToSql } from "@/views/DataPagesApp/DataPageFilterStateManager/applyDataPageFiltersToSql/applyDataPageFiltersToSql";
import { getChartFilterEffects } from "../getChartFilterEffects/getChartFilterEffects";
import { isSameAsFilteringResult } from "../isSameAsFilteringResult/isSameAsFilteringResult";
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

/** A chart and its saved inputs for `convertFilters` to compare. */
export type LegacyChartInput = { block: DataPageDocument.GadgetBlock; props: DataVizPBlockProps };
type ChartChange = Partial<Pick<DataPageDocument.GadgetBlock, "name" | "hideName" | "settings" | "pageFilters" | "ownFilters">>;
type FieldEffect = Extract<FilterEffect, { type: "field" }>;
type PageMerge = {
  losing: LegacyFilter;
  winning: LegacyFilter;
  chartsWithCopy: ChartFilters[];
  targets: DatasetField[];
};
type ChartFilters = {
  input: LegacyChartInput;
  pageEffects: Map<LegacyFilter, FilterEffect>;
  ownEffects: Map<LegacyFilter, FieldEffect>;
  migratedFilters: FilterCandidate[];
  keptOwnFilters: Set<LegacyFilter>;
  fixed: LegacyFilter[];
  canFilterSourceRows: boolean;
  resultNames: ReturnType<typeof getChartFilterEffects>["resultNames"];
  projectedResultNames: readonly string[] | undefined;
  unverifiedPageFilters: Set<LegacyFilter>;
};

function _filterRef(filter: LegacyFilter): NonNullable<ConversionChange["filterRef"]> {
  return { scope: filter.scope, ownerId: filter.blockId, id: filter.record.filterId, ...(filter.index === undefined ? {} : { index: filter.index }) };
}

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
      ? readLegacyFilter(props, blockId, props.columnName, "page")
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
        filterRef: _filterRef(previous),
        kind: "filter_removed",
        detail: `“${previous.record.label}” shared an ID with “${filter.record.label}”. One filter remains.`,
      });
    }
    registered.set(id, filter);
  });
  return [...registered.values()];
}

function _inspectChart(input: LegacyChartInput, page: readonly LegacyFilter[], fields: SourceFields, changes: ConversionChange[]): ChartFilters {
  const { props, block } = input;
  const effects = getChartFilterEffects({ props, fields });
  const fixed: LegacyFilter[] = [];
  const pageEffects = new Map<LegacyFilter, FilterEffect>();
  const ownEffects = new Map<LegacyFilter, FieldEffect>();
  const unverifiedPageFilters = new Set<LegacyFilter>();

  function addComputed(filter: LegacyFilter, name: string): void {
    if (getLegacyFilterValues(filter).length) {
      fixed.push({ ...filter, record: { ...filter.record, columnName: name } });
      changes.push({ blockId: block.id, kind: "filter_kept_in_query", filterRef: _filterRef(filter), detail: `The chart will keep ${describeLegacyFilter(filter)} in its query.` });
    } else {
      changes.push({ blockId: block.id, kind: "filter_not_followed", filterRef: _filterRef(filter), detail: `“${filter.record.label}” filters a query result with no source field.` });
    }
  }

  page.forEach((filter) => {
    if (!_isSubscribed(props, filter.record.filterId)) {
      return;
    }
    const reference = effects.getPageFilterReference(filter.record);
    if (!reference) {
      return;
    }
    const effect = effects.getEffect(reference);
    pageEffects.set(filter, effect);
    if (effect.type === "computed") {
      const name = effects.getResultName(reference);
      if (name !== undefined) {
        addComputed(filter, name);
      }
    } else if (effect.type === "none" && effects.isResultNameUncertain(reference)) {
      unverifiedPageFilters.add(filter);
      if (getLegacyFilterValues(filter).length) {
        _reportUnverifiedResult(block.id, filter, changes);
      }
    }
  });

  const localFilters: unknown[] = Array.isArray(props.localFilters) ? props.localFilters : [];
  localFilters.forEach((local, index) => {
    const localRef = isPlainObject(local) && typeof local.id === "string"
      ? { scope: "local" as const, ownerId: block.id, id: local.id, index }
      : undefined;
    const reference = isPlainObject(local)
      ? typeof local.columnId === "string" && props.columnBindingVersion === 1
        ? { columnId: local.columnId as QueryColumn.Id }
        : typeof local.columnName === "string" && local.columnName
          ? { columnName: local.columnName }
          : undefined
      : undefined;
    if (!reference) {
      changes.push({ blockId: block.id, filterRef: localRef, kind: "filter_removed", detail: "A chart filter was left out because its column could not be found." });
      return;
    }
    const columnName = effects.getResultName(reference) ?? ("columnName" in reference ? reference.columnName : "");
    const filter = readLegacyFilter(local, block.id, columnName, "local");
    if (filter) { filter.index = index; }
    if (filter && effects.isListResult(reference)) {
      changes.push({
        blockId: block.id, filterRef: localRef, kind: "filter_removed",
        detail: `“${filter.record.label}” was left out because it filters a list column.`,
      });
      return;
    }
    const effect = effects.getEffect(reference);
    if (!filter || effect.type === "none") {
      if (filter && getLegacyFilterValues(filter).length && effects.isResultNameUncertain(reference)) {
        _reportUnverifiedResult(block.id, filter, changes);
      }
      changes.push({ blockId: block.id, filterRef: localRef, kind: "filter_removed", detail: filter ? `“${filter.record.label}” had no field to filter.` : "A chart filter was left out because it was never configured." });
      return;
    }
    if (effect.type === "computed") {
      addComputed(filter, filter.record.columnName);
    } else {
      ownEffects.set(filter, effect);
    }
  });
  return {
    input, fixed, pageEffects, ownEffects, migratedFilters: [], keptOwnFilters: new Set(),
    canFilterSourceRows: effects.canFilterSourceRows, resultNames: effects.resultNames,
    projectedResultNames: effects.projectedResultNames, unverifiedPageFilters,
  };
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
    changes.push({ blockId: filter.blockId, filterRef: _filterRef(filter), kind: "filter_removed", detail: `“${filter.record.label}” had no field to filter.` });
    return [];
  });
}

function _reportTextPattern(filter: LegacyFilter, changes: ConversionChange[], blockId?: string): void {
  const [pattern] = getLegacyFilterValues(filter);
  if (filter.mode !== "contains" || !pattern) {
    return;
  }
  const differences = [
    ...(pattern.trim() !== pattern ? ["Leading and trailing spaces are removed."] : []),
    ...(/[%_]/.test(pattern) ? ["Percent signs and underscores now match themselves."] : []),
  ];
  if (differences.length) {
    changes.push({
      ...(blockId === undefined ? {} : { blockId }),
      kind: "filter_text_pattern",
      detail: `“${filter.record.label}” starts with “${pattern}”. ${differences.join(" ")}`,
    });
  }
}

function _reportSelectTextMatching(blockId: string, filter: LegacyFilter, changes: ConversionChange[]): void {
  if (filter.mode !== "contains") {
    changes.push({
      blockId, kind: "filter_text_pattern",
      detail: `“${filter.record.label}” ignores leading and trailing spaces in choices and text values. That can change which rows match a selection.`,
    });
  }
}

function _reportChartTextRisks(blockId: string, filter: LegacyFilter, changes: ConversionChange[]): void {
  _reportTextPattern(filter, changes, blockId);
  _reportSelectTextMatching(blockId, filter, changes);
}

function _reportUnverifiedResult(blockId: string, filter: LegacyFilter, changes: ConversionChange[]): void {
  changes.push({
    blockId, kind: "numbers_may_change",
    detail: `The result columns for “${filter.record.label}” could not be verified. The chart may show different numbers.`,
  });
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
    return { losing, winning, chartsWithCopy, targets };
  });
  return { page: survivors, pageMerges };
}

function _reportPageMerge({ losing, winning, chartsWithCopy, targets }: PageMerge): ConversionChange {
  const ownChartIds = chartsWithCopy.flatMap(({ input, keptOwnFilters }) => {
    return keptOwnFilters.has(losing) ? [input.block.id] : [];
  });
  const ownDetail = ownChartIds.length
    ? ` Charts with a copy of “${losing.record.label}” as their own filter: ${ownChartIds.join(", ")}.`
    : "";
  return { kind: "filter_merged", filterRef: _filterRef(losing), filterTargets: targets, detail: `${_describeMerge(losing, winning)}${ownDetail}` };
}

function _getChartOwnFilters(
  chart: ChartFilters,
  usedIds: Set<string>,
  changes: ConversionChange[],
  keepsNumbers: (effect: FieldEffect) => boolean,
): Array<{ stored: DataPageDocument.Filter; legacy: LegacyFilter }> {
  const { id: blockId } = chart.input.block;
  const migrated = new Set(chart.migratedFilters.map(({ filter }) => filter));
  const own = [...chart.ownEffects].flatMap(([filter, { target }]) => {
    return migrated.has(filter) ? [] : [{ filter, targets: [target] }];
  });
  const { survivors, merges } = mergeFiltersOnFields([...own, ...chart.migratedFilters]);
  merges.forEach(({ losing, winning, targets }) => {
    changes.push({ blockId, kind: "filter_merged", filterRef: _filterRef(losing), filterTargets: targets, detail: _describeMerge(losing, winning) });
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
      changes.push({ blockId, filterRef: _filterRef(filter), convertedFilterId: stored.id, kind: "id_changed", detail: `“${stored.label}” gets its own ID, “${stored.id}”, because “${baseId}” is already used.` });
    }
    usedIds.add(stored.id);
    _reportTextPattern(filter, changes, blockId);
    _reportSelectTextMatching(blockId, filter, changes);
    const effect = chart.ownEffects.get(filter);
    if (effect && !keepsNumbers(effect)) {
      _numbersMayChange(blockId, filter, changes);
    }
    return { stored, legacy: filter };
  });
}

function _getFixedQuery(
  block: DataPageDocument.GadgetBlock,
  fixed: readonly LegacyFilter[],
  projectedNames: readonly string[] | undefined,
  changes: ConversionChange[],
): ChartChange {
  if (!fixed.length || !isPlainObject(block.settings)) {
    return {};
  }
  const { query } = block.settings;
  if (!isPlainObject(query) || typeof query.sql !== "string") {
    return {};
  }
  const { earlierStatements, lastStatement } = GadgetSql.splitLastStatement(query.sql);
  const filtered = applyDataPageFiltersToSql({ sql: lastStatement, filters: fixed.map(({ record }) => record) });
  const rewritten = earlierStatements ? `${earlierStatements} ${filtered}` : filtered;
  const needsResultFiltering = !GadgetSql.canFilterSourceRows(query.sql) && GadgetSql.canFilterSourceRows(rewritten);
  // A parenthesized WITH keeps subsequent filters on the result, including
  // when the wrapper conceals a dataset-named WITH in the original query.
  const sql = needsResultFiltering
    ? `(WITH _ava_fixed_result AS (${rewritten}) SELECT * FROM _ava_fixed_result)`
    : rewritten;
  const settings: Record<string, unknown> = { ...block.settings, query: { ...query, sql } };
  const { columns } = block.settings;
  if (isPlainObject(columns) && columns.keyedBy === "columnId" && isPlainObject(columns.registry)) {
    const { registry } = columns;
    const saved = registry.columns;
    // An outer SELECT * preserves uniquely named result columns. Check the
    // original projection independently of the saved registry before moving
    // its SQL key, since wrapping a duplicate result name can rename it.
    if (
      registry.sqlKey === normalizeSqlForSubquery(query.sql) &&
      projectedNames?.length &&
      new Set(projectedNames.map((name) => name.toLowerCase())).size === projectedNames.length &&
      Array.isArray(saved) &&
      saved.length === projectedNames.length &&
      saved.every((column, index) => {
        return isPlainObject(column) && column.name === projectedNames[index] &&
          typeof column.id === "string" && column.id.length > 0;
      }) &&
      new Set(saved.map(({ id }) => id)).size === saved.length &&
      ChartGadgetDescriptor.open(block.settings)
    ) {
      settings.columns = { ...columns, registry: { ...registry, sqlKey: normalizeSqlForSubquery(sql) } };
    } else {
      settings.columns = { ...columns, registry: { ...registry, sqlKey: "", columns: [] } };
      if (Array.isArray(saved) && saved.length > 0) {
        changes.push({
          blockId: block.id,
          kind: "chart_bindings_cleared",
          detail: "Saved chart column bindings were cleared because they could not be verified against the current query. Chart settings may need to be reconnected to columns.",
        });
      }
    }
  }
  const values = fixed.map(describeLegacyFilter).join(", ");
  const name = block.name ? `${block.name} (${values})` : values;
  return DataPageJson.isJsonValue(settings) ? { settings, name, hideName: undefined } : {};
}

function _getScopeBlock(
  block: DataPageDocument.GadgetBlock,
  names: readonly string[] | undefined,
): DataPageDocument.GadgetBlock {
  if (!names || !isPlainObject(block.settings)) {
    return block;
  }
  // Stand in for the unfiltered result metadata the reader loads for this
  // query. The copy is used only to ask BlockFilterScope about these fields.
  const settings = {
    ...block.settings,
    columns: {
      keyedBy: "columnId",
      vizConfig: { vizType: "table" },
      registry: {
        version: 1, scopeKey: block.id, sqlKey: "",
        columns: names.map((name, index) => ({ id: `result-${index}`, name, dataType: "varchar" })),
      },
    },
  };
  return DataPageJson.isJsonValue(settings) ? { ...block, settings } : block;
}

function _getBlockSql(block: DataPageDocument.GadgetBlock): string {
  const query = isPlainObject(block.settings) ? block.settings.query : undefined;
  return isPlainObject(query) && typeof query.sql === "string" ? query.sql : "";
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
  const fixed = _getFixedQuery(block, chart.fixed, chart.projectedResultNames, changes);
  const changed = { ...block, ...fixed };
  const sql = _getBlockSql(changed);
  const canFilterSourceRows = GadgetSql.canFilterSourceRows(sql);
  const resultNames = canFilterSourceRows ? undefined : chart.resultNames.names;
  const scopeBlock = _getScopeBlock(changed, resultNames);
  const sourceIds = GadgetSql.getSources(sql).datasetIds;

  function keepsNumbers(effect: FieldEffect): boolean {
    return effect.keepsNumbers && (chart.canFilterSourceRows || !canFilterSourceRows ||
      isSameAsFilteringResult({ sql, columnName: effect.target.columnName }));
  }

  const ownCandidates = _getChartOwnFilters(chart, usedIds, changes, keepsNumbers);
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
      block: { ...scopeBlock, ownFilters },
      fields, filters: [filter], choices: { [filter.id]: { in: ["_"] } },
    });
    const ownOnOldField = oldTarget && ownCandidates.find(({ stored }) => {
      return stored.targets.some((target) => {
        return "datasetId" in target && getFilterFieldKey(target) === getFilterFieldKey(oldTarget.target);
      });
    });
    const overridden = scope.skipped.some(({ reason }) => reason === "own_filter") ||
      (!canFilterSourceRows && !chart.resultNames.complete && Boolean(ownOnOldField));
    if (overridden && oldTarget) {
      const own = ownOnOldField || ownCandidates.find(({ stored }) => stored.targets.some((target) => {
        return "datasetId" in target && filter.targets.some((applied) => {
          return "datasetId" in applied && getFilterFieldKey(applied) === getFilterFieldKey(target);
        });
      }));
      const winner = own?.legacy;
      if (winner) {
        changes.push({ blockId, kind: "filter_own_wins", detail: `The chart's own filter (${describeLegacyFilter(winner)}) takes precedence over ${describeLegacyFilter(candidate.filter)}.` });
        if (!ownOnOldField || dropsStartingPredicate(candidate.filter, winner)) {
          _numbersMayChange(blockId, candidate.filter, changes);
        }
      }
    } else if (!overridden && !_isSubscribed(props, filter.id)) {
      except.push(filter.id);
    } else if (!oldTarget && !overridden) {
      const mayReachUnverifiedAlias =
        !canFilterSourceRows && !chart.resultNames.complete && candidate.targets.some((target) => {
          return sourceIds.includes(target.datasetId) &&
            target.columnName.toLowerCase() !== candidate.filter.record.columnName.toLowerCase();
        });
      if (chart.unverifiedPageFilters.has(candidate.filter)) {
        if (scope.applied.length || mayReachUnverifiedAlias) {
          _reportChartTextRisks(blockId, candidate.filter, changes);
          if (!getLegacyFilterValues(candidate.filter).length) {
            _reportUnverifiedResult(blockId, candidate.filter, changes);
          }
        }
      } else if (scope.applied.length) {
        except.push(filter.id);
        changes.push({ blockId, kind: "filter_turned_off", detail: `“${filter.label}” is turned off for this chart because it did not filter the result.` });
      } else if (mayReachUnverifiedAlias) {
        _reportUnverifiedResult(blockId, candidate.filter, changes);
        _reportChartTextRisks(blockId, candidate.filter, changes);
      }
    } else if (oldTarget && !overridden) {
      followsFilter = true;
      const expected = getFilterFieldKey(oldTarget.target);
      const hasKnownScope = canFilterSourceRows || chart.resultNames.complete;
      const missingTarget = hasKnownScope && !scope.applied.some(({ target }) => {
        return "datasetId" in target && getFilterFieldKey(target) === expected;
      });
      const additionalTargets = (hasKnownScope
        ? scope.applied.map(({ target }) => target)
        : candidate.targets.filter(({ datasetId }) => sourceIds.includes(datasetId))
      ).flatMap((target) => "datasetId" in target && getFilterFieldKey(target) !== expected ? [target.columnName] : []);
      if (missingTarget || additionalTargets.length) {
        const additionalFields = additionalTargets.map((name) => `“${name}”`).join(", ");
        const differences = [
          ...(missingTarget ? [`It no longer filters “${oldTarget.target.columnName}”.`] : []),
          ...(additionalFields ? [hasKnownScope
            ? `It also filters ${additionalFields}.`
            : `The result columns could not be verified. It may also filter ${additionalFields}.`] : []),
        ];
        changes.push({
          blockId, kind: "numbers_may_change",
          detail: `“${filter.label}” may change this chart's numbers. ${differences.join(" ")}`,
        });
      } else if (!keepsNumbers(oldTarget)) {
        _numbersMayChange(blockId, candidate.filter, changes);
      }
      if (scope.applied.length || !missingTarget) {
        _reportChartTextRisks(blockId, candidate.filter, changes);
      }
    }
  });

  if (followsFilter && doesSqlShowShares(sql)) {
    changes.push({ blockId, kind: "share_of_total", detail: "This chart shows part of a total. A filter may change that total." });
  }
  return {
    ...fixed,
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
  charts: readonly LegacyChartInput[];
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
