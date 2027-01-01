import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { doesSqlShowShares } from "$/models/DataPage/filters/doesSqlShowShares/doesSqlShowShares";
import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql";
import { isSameAsFilteringResult } from "../isSameAsFilteringResult/isSameAsFilteringResult";
import {
  describeChangedTargets,
  getAdditionalTargets,
  scopeAppliesToField,
} from "./comparePageFilterTargets";
import { getFixedQuery, getScopeBlock, getBlockSql } from "./convertChartQuery";
import { isSubscribed } from "./inspectLegacyFilters";
import {
  describeLegacyFilter,
  dropsStartingPredicate,
  getLegacyFilterValues,
  makeFilterFromLegacy,
} from "./legacyFilterValues";
import { getFilterFieldKey } from "./mergeFiltersOnFields";
import { getChartOwnFilters } from "./mergeLegacyFilters";
import {
  reportChartTextRisks,
  reportUnverifiedResult,
  numbersMayChange,
} from "./reportFilterChanges";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { ConversionChange } from "../ConversionChange.types";
import type {
  ChartChange,
  FieldEffect,
  ChartFilters,
} from "./filterConversionTypes";
import type { FilterCandidate } from "./mergeFiltersOnFields";

type GetChartChangeOptions = {
  chart: ChartFilters;
  page: readonly FilterCandidate[];
  fields: SourceFields;
  usedIds: Set<string>;
  changes: ConversionChange[];
};

function _prepareChart({
  chart,
  usedIds,
  changes,
}: Readonly<Pick<GetChartChangeOptions, "chart" | "usedIds" | "changes">>) {
  const { block } = chart.input;
  const fixed = getFixedQuery({
    block,
    fixed: chart.fixed,
    projectedNames: chart.projectedResultNames,
    changes,
  });
  const changed = { ...block, ...fixed };
  const sql = getBlockSql(changed);
  const canFilterSourceRows = GadgetSql.canFilterSourceRows(sql);
  const resultNames = canFilterSourceRows ? undefined : chart.resultNames.names;
  const scopeBlock = getScopeBlock({ block: changed, names: resultNames });
  const sourceIds = GadgetSql.getSources(sql).datasetIds;

  function keepsNumbers(effect: FieldEffect): boolean {
    return (
      effect.keepsNumbers &&
      (chart.canFilterSourceRows ||
        !canFilterSourceRows ||
        isSameAsFilteringResult({ sql, columnName: effect.target.columnName }))
    );
  }

  const ownCandidates = getChartOwnFilters({
    chart,
    usedIds,
    changes,
    keepsNumbers,
  });
  return {
    fixed,
    sql,
    canFilterSourceRows,
    scopeBlock,
    sourceIds,
    keepsNumbers,
    ownCandidates,
    ownFilters: ownCandidates.map(({ stored }) => {
      return stored;
    }),
  };
}

type ChartSetup = ReturnType<typeof _prepareChart>;
type PageFilterCheck = Pick<
  GetChartChangeOptions,
  "chart" | "fields" | "changes"
> & {
  setup: ChartSetup;
  candidate: FilterCandidate;
  except: string[];
};

function _readPageFilter({
  candidate,
  chart,
  fields,
  setup,
}: Readonly<Omit<PageFilterCheck, "changes" | "except">>) {
  const { scopeBlock, ownFilters, ownCandidates, canFilterSourceRows } = setup;
  const filter = makeFilterFromLegacy(candidate);
  const old = chart.pageEffects.get(candidate.filter);
  const oldTarget =
    old?.type === "field" &&
    filter.targets.some((target) => {
      return (
        "datasetId" in target &&
        getFilterFieldKey(old.target) === getFilterFieldKey(target)
      );
    })
      ? old
      : undefined;
  const scope = BlockFilterScope.get({
    block: { ...scopeBlock, ownFilters },
    fields,
    filters: [filter],
    choices: { [filter.id]: { in: ["_"] } },
  });
  const ownOnOldField =
    oldTarget &&
    ownCandidates.find(({ stored }) => {
      return stored.targets.some((target) => {
        return (
          "datasetId" in target &&
          getFilterFieldKey(target) === getFilterFieldKey(oldTarget.target)
        );
      });
    });
  const overridden =
    scope.skipped.some(({ reason }) => {
      return reason === "own_filter";
    }) ||
    (!canFilterSourceRows &&
      !chart.resultNames.complete &&
      Boolean(ownOnOldField));
  return { filter, oldTarget, scope, ownOnOldField, overridden };
}

type PageFilterEvidence = ReturnType<typeof _readPageFilter>;

function _reportOwnFilterOverride({
  check,
  evidence,
}: Readonly<{
  check: PageFilterCheck;
  evidence: PageFilterEvidence;
}>): void {
  const {
    candidate,
    chart,
    changes,
    setup: { ownCandidates },
  } = check;
  const { filter, ownOnOldField } = evidence;
  const blockId = chart.input.block.id;
  const own =
    ownOnOldField ||
    ownCandidates.find(({ stored }) => {
      return stored.targets.some((target) => {
        return (
          "datasetId" in target &&
          filter.targets.some((applied) => {
            return (
              "datasetId" in applied &&
              getFilterFieldKey(applied) === getFilterFieldKey(target)
            );
          })
        );
      });
    });
  const winner = own?.legacy;
  if (winner) {
    changes.push({
      blockId,
      kind: "filter_own_wins",
      detail: `The chart's own filter (${describeLegacyFilter(winner)}) takes precedence over ${describeLegacyFilter(candidate.filter)}.`,
    });
    if (!ownOnOldField || dropsStartingPredicate(candidate.filter, winner)) {
      numbersMayChange({ blockId, filter: candidate.filter, changes });
    }
  }
}

function _mayReachUnverifiedAlias({
  chart,
  candidate,
  canFilterSourceRows,
  sourceIds,
}: Readonly<{
  chart: ChartFilters;
  candidate: FilterCandidate;
  canFilterSourceRows: boolean;
  sourceIds: ChartSetup["sourceIds"];
}>): boolean {
  return (
    !canFilterSourceRows &&
    !chart.resultNames.complete &&
    candidate.targets.some((target) => {
      return (
        sourceIds.includes(target.datasetId) &&
        target.columnName.toLowerCase() !==
          candidate.filter.record.columnName.toLowerCase()
      );
    })
  );
}

function _checkUnknownTarget({
  check,
  evidence,
}: Readonly<{
  check: PageFilterCheck;
  evidence: PageFilterEvidence;
}>): void {
  const {
    candidate,
    chart,
    changes,
    except,
    setup: { canFilterSourceRows, sourceIds },
  } = check;
  const { filter, scope } = evidence;
  const blockId = chart.input.block.id;
  const mayReachUnverifiedAlias = _mayReachUnverifiedAlias({
    chart,
    candidate,
    canFilterSourceRows,
    sourceIds,
  });
  if (chart.unverifiedPageFilters.has(candidate.filter)) {
    if (scope.applied.length || mayReachUnverifiedAlias) {
      reportChartTextRisks({ blockId, filter: candidate.filter, changes });
      if (!getLegacyFilterValues(candidate.filter).length) {
        reportUnverifiedResult({
          blockId,
          filter: candidate.filter,
          changes,
        });
      }
    }
  } else if (scope.applied.length) {
    except.push(filter.id);
    changes.push({
      blockId,
      kind: "filter_turned_off",
      detail: `“${filter.label}” is turned off for this chart because it did not filter the result.`,
    });
  } else if (mayReachUnverifiedAlias) {
    reportUnverifiedResult({ blockId, filter: candidate.filter, changes });
    reportChartTextRisks({ blockId, filter: candidate.filter, changes });
  }
}

function _checkKnownTarget(
  options: Readonly<{
    check: PageFilterCheck;
    evidence: PageFilterEvidence;
    oldTarget: FieldEffect;
  }>,
): void {
  const { check, evidence, oldTarget } = options;
  const { candidate, chart, changes, setup } = check;
  const { canFilterSourceRows, sourceIds, keepsNumbers } = setup;
  const { filter, scope } = evidence;
  const blockId = chart.input.block.id;
  const expected = getFilterFieldKey(oldTarget.target);
  const hasKnownScope = canFilterSourceRows || chart.resultNames.complete;
  const missingTarget =
    hasKnownScope && !scopeAppliesToField({ scope, expected });
  const additionalTargets = getAdditionalTargets({
    hasKnownScope,
    scope,
    candidate,
    sourceIds,
    expected,
  });
  if (missingTarget || additionalTargets.length) {
    const differences = describeChangedTargets({
      additionalTargets,
      missingTarget,
      oldTarget,
      hasKnownScope,
    });
    changes.push({
      blockId,
      kind: "numbers_may_change",
      detail: `“${filter.label}” may change this chart's numbers. ${differences.join(" ")}`,
    });
  } else if (!keepsNumbers(oldTarget)) {
    numbersMayChange({ blockId, filter: candidate.filter, changes });
  }
  if (scope.applied.length || !missingTarget) {
    reportChartTextRisks({ blockId, filter: candidate.filter, changes });
  }
}

function _compareOnePageFilter(check: Readonly<PageFilterCheck>): boolean {
  const evidence = _readPageFilter(check);
  const { oldTarget, overridden, filter } = evidence;
  if (overridden) {
    if (oldTarget) {
      _reportOwnFilterOverride({ check, evidence });
    }
    return false;
  }
  if (!isSubscribed({ props: check.chart.input.props, id: filter.id })) {
    check.except.push(filter.id);
    return false;
  }
  if (!oldTarget) {
    _checkUnknownTarget({ check, evidence });
    return false;
  }
  _checkKnownTarget({ check, evidence, oldTarget });
  return true;
}

function _comparePageFilters({
  chart,
  page,
  fields,
  changes,
  setup,
  except,
}: Readonly<
  Omit<PageFilterCheck, "candidate"> & Pick<GetChartChangeOptions, "page">
>): boolean {
  let followsFilter = false;
  page.forEach((candidate) => {
    if (
      _compareOnePageFilter({
        candidate,
        chart,
        fields,
        changes,
        setup,
        except,
      })
    ) {
      followsFilter = true;
    }
  });
  return followsFilter;
}

/** Converts a chart’s own filters and page filter subscription. */
export function getChartChange({
  chart,
  page,
  fields,
  usedIds,
  changes,
}: Readonly<GetChartChangeOptions>): ChartChange {
  const setup = _prepareChart({ chart, usedIds, changes });
  const { fixed, ownFilters, sql } = setup;
  const { block, props } = chart.input;
  const blockId = block.id;
  const except: string[] = [];
  const isOptedOut = props.globalFilterSubscription?.mode === "none";
  const followsFilter =
    !isOptedOut &&
    _comparePageFilters({ chart, page, fields, changes, setup, except });

  if ((ownFilters.length > 0 || followsFilter) && doesSqlShowShares(sql)) {
    changes.push({
      blockId,
      kind: "share_of_total",
      detail:
        "This chart shows part of a total. A filter may change that total.",
    });
  }
  return {
    ...fixed,
    ...(ownFilters.length ? { ownFilters } : {}),
    ...(isOptedOut
      ? { pageFilters: "none" }
      : except.length
        ? { pageFilters: { except } }
        : {}),
  };
}
