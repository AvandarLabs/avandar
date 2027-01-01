import { isPlainObject, traverse } from "@avandar/utils";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { analyzeDataPageCharts } from "@/clients/dataPages/analyzeDataPageCharts/analyzeDataPageCharts";
import { DataPageMapBlocks } from "@/clients/dataPages/DataPageMapBlocks/DataPageMapBlocks";
import { collectDataVizNodes } from "@/clients/dataPages/findDataPageTile/findDataPageTile";
import { getChartFilterEffects } from "./getChartFilterEffects/getChartFilterEffects";
import { getBlockLayout, getVisibleLayoutChildren } from "./convertBlocks/convertLayoutBlock";
import { readLegacyFilter } from "./convertFilters/legacyFilterValues";
import { upgradeStoredConfig } from "./upgradeStoredConfig/upgradeStoredConfig";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { Props as DataVizProps } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizPBlock";
import type { GenericBlock } from "./upgradeStoredConfig/upgradeStoredConfig";
import type { ConversionChange } from "./ConversionChange.types";

type FilterRef = NonNullable<ConversionChange["filterRef"]>;

function _sameFilter(a: FilterRef | undefined, b: FilterRef): boolean {
  return a?.scope === b.scope && a.ownerId === b.ownerId && a.id === b.id && a.index === b.index;
}

function _getVisibility(config: unknown, changes: readonly ConversionChange[]): {
  visible: ReadonlyMap<object, { type: string; id: string }>;
  suppressed: Set<object>;
} {
  const visible = new Map<object, { type: string; id: string }>();
  const visit = (value: unknown): void => {
    if (!isPlainObject(value) || typeof value.type !== "string" || !isPlainObject(value.props) || typeof value.props.id !== "string") { return; }
    visible.set(value.props, { type: value.type, id: value.props.id });
    const layout = getBlockLayout(value as GenericBlock);
    if (layout) { getVisibleLayoutChildren(layout).forEach(visit); }
  };
  if (isPlainObject(config) && Array.isArray(config.content)) { config.content.forEach(visit); }
  const remaining = new Map<string, number>();
  changes.forEach((change) => {
    if (change.kind === "block_hidden" && change.blockId) {
      remaining.set(change.blockId, (remaining.get(change.blockId) ?? 0) + 1);
    }
  });
  const suppressed = new Set<object>();
  traverse(config, (node) => {
    if (!isPlainObject(node) || typeof node.type !== "string" || !isPlainObject(node.props) || typeof node.props.id !== "string" || visible.has(node.props)) { return; }
    const id = node.props.id;
    const count = remaining.get(id) ?? 0;
    if (count > 0) {
      remaining.set(id, count - 1);
      suppressed.add(node.props);
    }
  });
  return { visible, suppressed };
}

function _getConvertedIds(options: Readonly<{
  visible: ReadonlyMap<object, { type: string; id: string }>;
  changes: readonly ConversionChange[];
  type: "DataViz" | "Map";
}>): Map<object, string> {
  const { visible, changes, type } = options;
  const sources = new Map<string, object[]>();
  for (const [props, block] of visible) {
    if (block.type !== type) { continue; }
    const occurrences = sources.get(block.id) ?? [];
    occurrences.push(props);
    sources.set(block.id, occurrences);
  }
  const ids = new Map<object, string>();
  for (const [oldId, occurrences] of sources) {
    const renamed = changes.flatMap((change) =>
      change.kind === "id_changed" &&
      change.previousBlockId === oldId &&
      change.previousBlockType === type &&
      change.blockId !== undefined ? [change.blockId] : [],
    );
    // The allocator keeps the saved ID for the first occurrence when it is
    // available. Subsequent occurrences are renamed in conversion order.
    const candidates = renamed.length === occurrences.length ? renamed : [oldId, ...renamed];
    occurrences.forEach((props, index) => {
      const id = candidates[index];
      if (id !== undefined) { ids.set(props, id); }
    });
  }
  return ids;
}

/** Compares a converted page with the legacy readers and reports unexplained differences. */
export function compareWithOldReaders(options: Readonly<{
  config: unknown; document: DataPageDocument.T; changes: readonly ConversionChange[];
  fields?: SourceFields;
}>): string[] {
  const { config, document, changes } = options;
  const { visible, suppressed } = _getVisibility(config, changes);
  const gadgets = DataPageDocument.getGadgetBlocks(document);
  const charts = gadgets.filter((block) => block.kind === "chart");
  const maps = gadgets.filter((block) => block.kind === "map");
  const oldNodes = collectDataVizNodes(config);
  const upgraded = upgradeStoredConfig(config);
  const upgradedNodes = collectDataVizNodes(upgraded.status === "ready" ? upgraded.page : config);
  const chartIds = _getConvertedIds({ visible, changes, type: "DataViz" });
  const mappings = oldNodes.map(({ props }) => ({ oldId: typeof props.id === "string" ? props.id : "", id: chartIds.get(props) }));
  const usedCharts = new Set(mappings.map(({ id }) => id));
  const mismatches: string[] = [];
  const analyze = (node: unknown) => analyzeDataPageCharts(node)[0];
  mappings.forEach(({ oldId, id }, index) => {
    const source = oldNodes[index];
    if (!source || suppressed.has(source.props)) { return; }
    const old = analyze(upgradedNodes[index] ?? source);
    const block = charts.find((chart) => chart.id === id);
    const current = block && analyze({ type: "DataViz", props: { id: block.id, nlQuery: { rawSql: isPlainObject(block.settings) && isPlainObject(block.settings.query) ? block.settings.query.sql : undefined } } });
    if (!block) { mismatches.push(`Missing chart ${oldId}`); }
    if (!old) { mismatches.push(`Chart ${oldId} query was not compared: no readable query`); }
    else if (old.analysis.status === "error") { mismatches.push(`Chart ${oldId} query was not compared: ${old.analysis.reason}`); }
    if (block && !current) { mismatches.push(`Converted chart ${block.id} query was not compared: no readable query`); }
    else if (current?.analysis.status === "error") { mismatches.push(`Converted chart ${block?.id} query was not compared: ${current.analysis.reason}`); }
    if (old?.analysis.status !== "ok" || (block && current?.analysis.status !== "ok")) { return; }
    const before = old.analysis.datasetIds;
    const after = current?.analysis.status === "ok" ? current.analysis.datasetIds : [];
    before.filter((dataset) => !after.includes(dataset)).forEach((dataset) => mismatches.push(`Missing dataset ${dataset} in chart ${oldId}`));
    after.filter((dataset) => !before.includes(dataset)).forEach((dataset) => mismatches.push(`Unexpected dataset ${dataset} in chart ${id}`));
  });
  charts.filter((chart) => !usedCharts.has(chart.id)).forEach((chart) => {
    mismatches.push(`Unexpected chart ${chart.id}`);
    const current = analyze({ type: "DataViz", props: { id: chart.id, nlQuery: { rawSql: isPlainObject(chart.settings) && isPlainObject(chart.settings.query) ? chart.settings.query.sql : undefined } } });
    if (!current) { mismatches.push(`Converted chart ${chart.id} query was not compared: no readable query`); }
    else if (current.analysis.status === "error") { mismatches.push(`Converted chart ${chart.id} query was not compared: ${current.analysis.reason}`); }
    else { current.analysis.datasetIds.forEach((dataset) => mismatches.push(`Unexpected dataset ${dataset} in chart ${chart.id}`)); }
  });
  const oldMaps = new Map<object, ReturnType<typeof DataPageMapBlocks.getMapBlocks>[number]>();
  traverse(config, (node) => {
    if (!isPlainObject(node) || node.type !== "Map" || !isPlainObject(node.props)) { return; }
    const block = DataPageMapBlocks.getMapBlocks(node)[0];
    if (block) { oldMaps.set(node.props, block); }
  });
  const mapIds = _getConvertedIds({ visible, changes, type: "Map" });
  const usedMaps = new Set<string>();
  for (const props of visible.keys()) {
    const block = oldMaps.get(props);
    if (!block) { continue; }
    const id = mapIds.get(props);
    if (id !== undefined) { usedMaps.add(id); }
    const converted = maps.find((map) => map.id === id);
    if (!converted) { mismatches.push(`Missing map ${block.blockId}`); }
    else if (converted.settings.mapId !== block.settings.mapId) { mismatches.push(`Map ${block.blockId} has a different map id`); }
  }
  oldMaps.forEach((block, props) => {
    if (!visible.has(props) && !suppressed.has(props)) { mismatches.push(`Missing map ${block.blockId}`); }
  });
  maps.filter((map) => !usedMaps.has(map.id)).forEach((map) => mismatches.push(`Unexpected map ${map.id}`));

  const allFilters = [...document.filters, ...gadgets.flatMap((block) => block.ownFilters ?? [])];
  const datasets: Record<string, string[]> = {};
  allFilters.forEach((filter) => filter.targets.forEach((target) => {
    if ("datasetId" in target) {
      const names = (datasets[target.datasetId] ??= []);
      if (!names.includes(target.columnName)) { names.push(target.columnName); }
    }
  }));
  const checkFilter = (props: Record<string, unknown>, ref: FilterRef, chartIndex?: number): void => {
    if (suppressed.has(props)) { return; }
    const mappedOwner = chartIndex === undefined ? ref.ownerId : mappings[chartIndex]?.id ?? ref.ownerId;
    const convertedRef = { ...ref, ownerId: mappedOwner };
    const related = changes.filter((change) => _sameFilter(change.filterRef, convertedRef) || _sameFilter(change.filterRef, ref));
    const convertedId = related.find((change) => change.kind === "id_changed")?.convertedFilterId ?? ref.id;
    const filters = ref.scope === "page" ? document.filters : charts.find((chart) => chart.id === mappedOwner)?.ownFilters ?? [];
    const filter = filters.find((item) => item.id === convertedId);
    const name = typeof props.columnName === "string" ? props.columnName : "";
    let expected: { datasetId: string; columnName: string } | undefined;
    if (chartIndex !== undefined && upgradedNodes[chartIndex]) {
      const chartProps = upgradedNodes[chartIndex].props as unknown as DataVizProps;
      const reference = chartProps.columnBindingVersion === 1 && typeof props.columnId === "string"
        ? { columnId: props.columnId as never }
        : name ? { columnName: name } : undefined;
      if (reference) {
        const effect = getChartFilterEffects({ props: chartProps, fields: options.fields ?? { datasets, caseTypes: {} } }).getEffect(reference);
        if (effect.type === "field") { expected = effect.target; }
      }
    }
    const includesTarget = (target: { datasetId: string; columnName: string }): boolean => {
      return Boolean(filter?.targets.some((item) => "datasetId" in item && item.datasetId === target.datasetId && item.columnName === target.columnName)) || related.some((change) => change.kind === "filter_merged" && change.filterTargets?.some((item) => item.datasetId === target.datasetId && item.columnName === target.columnName));
    };
    const pageExpected = ref.scope === "page" && options.fields && name
      ? upgradedNodes.flatMap(({ props: raw }, index) => {
          const source = oldNodes[index];
          if (source && suppressed.has(source.props)) { return []; }
          const chartProps = raw as unknown as DataVizProps;
          const subscription = chartProps.globalFilterSubscription;
          if (subscription?.mode === "none" || (subscription?.mode === "selected" && !subscription.subscribedFilterIds?.includes(ref.id))) { return []; }
          const legacy = readLegacyFilter(props, ref.ownerId, name, "page");
          if (!legacy) { return []; }
          const effects = getChartFilterEffects({ props: chartProps, fields: options.fields! });
          const reference = effects.getPageFilterReference(legacy.record);
          const effect = reference && effects.getEffect(reference);
          return effect?.type === "field" ? [effect.target] : [];
        })
      : [];
    const expectedTargets = [...(expected ? [expected] : []), ...pageExpected];
    const explainedRemoval = related.some((change) => ["filter_removed", "filter_kept_in_query", "filter_not_followed"].includes(change.kind)) || (ref.scope === "page" && changes.some((change) => change.kind === "filter_removed" && change.blockId === ref.ownerId));
    if (!filter && (related.some((change) => change.kind === "filter_removed") || (ref.scope === "page" && changes.some((change) => change.kind === "filter_removed" && change.blockId === ref.ownerId)))) { return; }
    if (!filter && !expectedTargets.length && explainedRemoval) { return; }
    if (!filter && !expectedTargets.length && related.some((change) => change.kind === "filter_merged")) {
      mismatches.push(`Filter ${ref.id} on ${ref.ownerId} fields were not compared: source fields could not be determined`);
      return;
    }
    const missingTarget = expectedTargets.some((target) => !includesTarget(target));
    const missingControl = !filter && expectedTargets.length === 0;
    if (missingTarget || missingControl || (filter && !filter.targets.length)) {
      const field = name || (typeof props.columnId === "string" ? props.columnId : ref.id);
      mismatches.push(`Missing filter field ${field} (${ref.scope} ${ref.id} on ${ref.ownerId})`);
    } else if (chartIndex !== undefined && !expected) {
      mismatches.push(`Filter ${ref.id} on ${ref.ownerId} field was not compared: source field could not be determined`);
    }
  };
  traverse(config, (node) => {
    if (!isPlainObject(node) || node.type !== "Filter" || !isPlainObject(node.props)) { return; }
    const { id, filterId } = node.props;
    if (typeof id === "string" && typeof filterId === "string" && filterId) { checkFilter(node.props, { scope: "page", ownerId: id, id: filterId }); }
  });
  oldNodes.forEach(({ props }, index) => {
    if (suppressed.has(props) || typeof props.id !== "string" || !Array.isArray(props.localFilters)) { return; }
    const ownerId = props.id;
    props.localFilters.forEach((filter: unknown, filterIndex: number) => {
      if (isPlainObject(filter) && typeof filter.id === "string" && filter.id) { checkFilter(filter, { scope: "local", ownerId, id: filter.id, index: filterIndex }, index); }
    });
  });
  return mismatches;
}
