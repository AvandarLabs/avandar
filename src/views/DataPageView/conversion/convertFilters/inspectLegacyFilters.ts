import { isPlainObject } from "@avandar/utils";
import { getChartFilterEffects } from "../getChartFilterEffects/getChartFilterEffects";
import { FieldFilterMerges } from "./FieldFilterMerges";
import { FilterChangeReports } from "./FilterChangeReports";
import { LegacyFilterValues } from "./LegacyFilterValues";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { ConversionChange } from "../ConversionChange.types";
import type { FilterEffect } from "../getChartFilterEffects/getChartFilterEffects";
import type { GenericBlock } from "../upgradeStoredConfig/upgradeStoredConfig";
import type { FilterCandidate } from "./FieldFilterMerges";
import type {
  LegacyChartInput,
  FieldEffect,
  ChartFilters,
} from "./filterConversionTypes";
import type { DatasetField, LegacyFilter } from "./LegacyFilterValues";
import type { Props as DataVizPBlockProps } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizPBlock";

/** Identifies a legacy filter in conversion reports. */
export function filterRef(
  filter: LegacyFilter,
): NonNullable<ConversionChange["filterRef"]> {
  return {
    scope: filter.scope,
    ownerId: filter.blockId,
    id: filter.record.filterId,
    ...(filter.index === undefined ? {} : { index: filter.index }),
  };
}

/** Checks whether a chart follows the specified page filter. */
export function isSubscribed({
  props,
  id,
}: Readonly<{ props: DataVizPBlockProps; id: string }>): boolean {
  const subscription = props.globalFilterSubscription;
  return (
    subscription?.mode !== "none" &&
    (subscription?.mode !== "selected" ||
      Boolean(subscription.subscribedFilterIds?.includes(id)))
  );
}

/** Reads page filter blocks in their registration order. */
export function readPageFilters({
  filterBlocks,
  changes,
}: Readonly<{
  filterBlocks: readonly GenericBlock[];
  changes: ConversionChange[];
}>): LegacyFilter[] {
  const registered = new Map<string, LegacyFilter>();
  filterBlocks.forEach(({ props }) => {
    const { id: blockId, columnName } = props;
    const filter =
      typeof props.filterId === "string" &&
      typeof columnName === "string" &&
      columnName
        ? LegacyFilterValues.readLegacyFilter(
            props,
            blockId,
            columnName,
            "page",
          )
        : undefined;
    if (!filter) {
      changes.push({
        blockId,
        kind: "filter_removed",
        detail: "A filter was left out because it was never configured.",
      });
      return;
    }
    const id = filter.record.filterId;
    const previous = registered.get(id);
    if (previous) {
      filter.record.value = previous.record.value ?? filter.record.value;
      changes.push({
        blockId: previous.blockId,
        filterRef: filterRef(previous),
        kind: "filter_removed",
        detail: `“${previous.record.label}” shared an ID with “${filter.record.label}”. One filter remains.`,
      });
    }
    registered.set(id, filter);
  });
  return [...registered.values()];
}

function _makeComputedRecorder({
  blockId,
  fixed,
  changes,
}: Readonly<{
  blockId: string;
  fixed: LegacyFilter[];
  changes: ConversionChange[];
}>) {
  return function addComputed({
    filter,
    name,
  }: Readonly<{ filter: LegacyFilter; name: string }>): void {
    if (LegacyFilterValues.getLegacyFilterValues(filter).length) {
      fixed.push({ ...filter, record: { ...filter.record, columnName: name } });
      changes.push({
        blockId,
        kind: "filter_kept_in_query",
        filterRef: filterRef(filter),
        detail: `The chart will keep ${LegacyFilterValues.describeLegacyFilter(filter)} in its query.`,
      });
    } else {
      changes.push({
        blockId,
        kind: "filter_not_followed",
        filterRef: filterRef(filter),
        detail: `“${filter.record.label}” filters a query result with no source field.`,
      });
    }
  };
}

type FilterInspectionContext = {
  props: LegacyChartInput["props"];
  block: LegacyChartInput["block"];
  effects: ReturnType<typeof getChartFilterEffects>;
  changes: ConversionChange[];
  addComputed: ReturnType<typeof _makeComputedRecorder>;
};

function _inspectPageFilters({
  context,
  page,
}: Readonly<{
  context: FilterInspectionContext;
  page: readonly LegacyFilter[];
}>) {
  const { props, block, effects, changes, addComputed } = context;
  const pageEffects = new Map<LegacyFilter, FilterEffect>();
  const unverifiedPageFilters = new Set<LegacyFilter>();
  page.forEach((filter) => {
    if (!isSubscribed({ props, id: filter.record.filterId })) {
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
        addComputed({ filter, name });
      }
    } else if (
      effect.type === "none" &&
      effects.isResultNameUncertain(reference)
    ) {
      unverifiedPageFilters.add(filter);
      if (LegacyFilterValues.getLegacyFilterValues(filter).length) {
        FilterChangeReports.reportUnverifiedResult({
          blockId: block.id,
          filter,
          changes,
        });
      }
    }
  });

  return { pageEffects, unverifiedPageFilters };
}

function _getLocalReference(
  local: unknown,
  columnBindingVersion: number,
): Parameters<FilterInspectionContext["effects"]["getEffect"]>[0] | undefined {
  return isPlainObject(local)
    ? typeof local.columnId === "string" && columnBindingVersion === 1
      ? { columnId: local.columnId }
      : typeof local.columnName === "string" && local.columnName
        ? { columnName: local.columnName }
        : undefined
    : undefined;
}

type LocalFilterRef = ConversionChange["filterRef"];

function _reportMissingLocalReference({
  context,
  localRef,
}: Readonly<{
  context: FilterInspectionContext;
  localRef: LocalFilterRef;
}>): void {
  const { block, changes } = context;
  changes.push({
    blockId: block.id,
    filterRef: localRef,
    kind: "filter_removed",
    detail:
      "A chart filter was left out because its column could not be found.",
  });
}

function _reportRemovedLocalFilter({
  context,
  filter,
  reference,
  localRef,
}: Readonly<{
  context: FilterInspectionContext;
  filter: LegacyFilter | undefined;
  reference: NonNullable<ReturnType<typeof _getLocalReference>>;
  localRef: LocalFilterRef;
}>): void {
  const { block, effects, changes } = context;
  if (
    filter &&
    LegacyFilterValues.getLegacyFilterValues(filter).length &&
    effects.isResultNameUncertain(reference)
  ) {
    FilterChangeReports.reportUnverifiedResult({
      blockId: block.id,
      filter,
      changes,
    });
  }
  changes.push({
    blockId: block.id,
    filterRef: localRef,
    kind: "filter_removed",
    detail: filter
      ? `“${filter.record.label}” had no field to filter.`
      : "A chart filter was left out because it was never configured.",
  });
}

function _getLocalFilterRef({
  local,
  blockId,
  index,
}: Readonly<{
  local: unknown;
  blockId: string;
  index: number;
}>): LocalFilterRef {
  return isPlainObject(local) && typeof local.id === "string"
    ? { scope: "local" as const, ownerId: blockId, id: local.id, index }
    : undefined;
}

function _reportRemovedListFilter({
  context,
  filter,
  localRef,
  reference,
}: Readonly<{
  context: FilterInspectionContext;
  filter: LegacyFilter;
  localRef: LocalFilterRef;
  reference: NonNullable<ReturnType<typeof _getLocalReference>>;
}>): boolean {
  const { effects, changes, block } = context;
  if (effects.isListResult(reference)) {
    changes.push({
      blockId: block.id,
      filterRef: localRef,
      kind: "filter_removed",
      detail: `“${filter.record.label}” was left out because it filters a list column.`,
    });
    return true;
  }
  return false;
}

function _inspectLocalFilter(
  options: Readonly<{
    context: FilterInspectionContext;
    local: unknown;
    index: number;
    ownEffects: Map<LegacyFilter, FieldEffect>;
  }>,
): void {
  const { context, local, index, ownEffects } = options;
  const { props, block, effects, addComputed } = context;
  const blockId = block.id;
  const localRef = _getLocalFilterRef({ local, blockId, index });
  const reference = _getLocalReference(local, props.columnBindingVersion);
  if (!reference) {
    _reportMissingLocalReference({ context, localRef });
    return;
  }
  const columnName =
    effects.getResultName(reference) ??
    ("columnName" in reference ? (reference.columnName ?? "") : "");
  const filter = LegacyFilterValues.readLegacyFilter(
    local,
    blockId,
    columnName,
    "local",
  );
  if (filter) {
    filter.index = index;
    if (_reportRemovedListFilter({ context, filter, localRef, reference })) {
      return;
    }
  }
  const effect = effects.getEffect(reference);
  if (!filter || effect.type === "none") {
    _reportRemovedLocalFilter({ context, filter, reference, localRef });
    return;
  }
  if (effect.type === "computed") {
    addComputed({ filter, name: filter.record.columnName });
  } else {
    ownEffects.set(filter, effect);
  }
}

/** Classifies legacy page and local filters for one chart. */
export function inspectChart({
  input,
  page,
  fields,
  changes,
}: Readonly<{
  input: LegacyChartInput;
  page: readonly LegacyFilter[];
  fields: SourceFields;
  changes: ConversionChange[];
}>): ChartFilters {
  const { props, block } = input;
  const effects = getChartFilterEffects({ props, fields });
  const fixed: LegacyFilter[] = [];
  const ownEffects = new Map<LegacyFilter, FieldEffect>();

  const addComputed = _makeComputedRecorder({
    blockId: block.id,
    fixed,
    changes,
  });
  const context = { props, block, effects, changes, addComputed };
  const { pageEffects, unverifiedPageFilters } = _inspectPageFilters({
    context,
    page,
  });
  const localFilters: unknown[] = Array.isArray(props.localFilters)
    ? props.localFilters
    : [];
  localFilters.forEach((local, index) => {
    _inspectLocalFilter({ context, local, index, ownEffects });
  });
  return {
    input,
    fixed,
    pageEffects,
    ownEffects,
    migratedFilters: [],
    keptOwnFilters: new Set(),
    canFilterSourceRows: effects.canFilterSourceRows,
    resultNames: effects.resultNames,
    unverifiedPageFilters,
  };
}

/** Collects page filters that still target stored fields. */
export function getPageCandidates({
  page,
  charts,
  changes,
}: Readonly<{
  page: readonly LegacyFilter[];
  charts: readonly ChartFilters[];
  changes: ConversionChange[];
}>): FilterCandidate[] {
  return page.flatMap((filter) => {
    const targets = new Map<string, DatasetField>();
    charts.forEach(({ pageEffects }) => {
      const effect = pageEffects.get(filter);
      if (effect?.type === "field") {
        const key = FieldFilterMerges.getFilterFieldKey(effect.target);
        targets.set(key, effect.target);
      }
    });
    if (targets.size) {
      return [{ filter, targets: [...targets.values()] }];
    }
    changes.push({
      blockId: filter.blockId,
      filterRef: filterRef(filter),
      kind: "filter_removed",
      detail: `“${filter.record.label}” had no field to filter.`,
    });
    return [];
  });
}
