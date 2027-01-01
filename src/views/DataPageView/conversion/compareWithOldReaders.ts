import { isPlainObject, propEq, traverse } from "@avandar/utils";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { ChartGadgetDescriptor } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import { collectDataVizNodes } from "@/clients/dataPages/findDataPageTile/findDataPageTile";
import { compareChartReaders } from "./compareChartReaders";
import { compareFilterReaders } from "./compareFilterReaders";
import { compareMapReaders } from "./compareMapReaders";
import { LegacyBlockLayout } from "./convertBlocks/LegacyBlockLayout";
import { upgradeStoredConfig } from "./upgradeStoredConfig/upgradeStoredConfig";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { ConversionChange } from "./ConversionChange.types";
import type { GenericBlock } from "./upgradeStoredConfig/upgradeStoredConfig";
import type { DataVizNode } from "@/clients/dataPages/findDataPageTile/findDataPageTile";

function _getVisibility({
  config,
  changes,
}: Readonly<{ config: unknown; changes: readonly ConversionChange[] }>): {
  visible: ReadonlyMap<object, { type: string; id: string }>;
  suppressed: Set<object>;
} {
  const visible = new Map<object, { type: string; id: string }>();
  const visit = (value: unknown): void => {
    if (
      !isPlainObject(value) ||
      typeof value.type !== "string" ||
      !isPlainObject(value.props) ||
      typeof value.props.id !== "string"
    ) {
      return;
    }
    visible.set(value.props, { type: value.type, id: value.props.id });
    const layout = LegacyBlockLayout.getBlockLayout(value as GenericBlock);
    if (layout) {
      LegacyBlockLayout.getVisibleLayoutChildren(layout).forEach(visit);
    }
  };
  if (isPlainObject(config) && Array.isArray(config.content)) {
    config.content.forEach(visit);
  }
  const suppressed = _getSuppressedBlocks({ config, changes, visible });
  return { visible, suppressed };
}

function _getSuppressedBlocks({
  config,
  changes,
  visible,
}: Readonly<{
  config: unknown;
  changes: readonly ConversionChange[];
  visible: ReadonlyMap<object, { type: string; id: string }>;
}>): Set<object> {
  const remaining = new Map<string, number>();
  changes.forEach((change) => {
    if (change.kind === "block_hidden" && change.blockId) {
      remaining.set(change.blockId, (remaining.get(change.blockId) ?? 0) + 1);
    }
  });
  const suppressed = new Set<object>();
  traverse(config, (node) => {
    if (
      !isPlainObject(node) ||
      typeof node.type !== "string" ||
      !isPlainObject(node.props) ||
      typeof node.props.id !== "string" ||
      visible.has(node.props)
    ) {
      return;
    }
    const id = node.props.id;
    const count = remaining.get(id) ?? 0;
    if (count > 0) {
      remaining.set(id, count - 1);
      suppressed.add(node.props);
    }
  });
  return suppressed;
}

function _getConvertedIds(
  options: Readonly<{
    visible: ReadonlyMap<object, { type: string; id: string }>;
    changes: readonly ConversionChange[];
    type: "DataViz" | "Map";
  }>,
): Map<object, string> {
  const { visible, changes, type } = options;
  const sources = new Map<string, object[]>();
  visible.forEach((block, props) => {
    if (block.type !== type) {
      return;
    }
    const occurrences = sources.get(block.id) ?? [];
    occurrences.push(props);
    sources.set(block.id, occurrences);
  });
  const ids = new Map<object, string>();
  sources.forEach((occurrences, oldId) => {
    const renamed = changes.flatMap((change) => {
      return change.kind === "id_changed" &&
        change.previousBlockId === oldId &&
        change.previousBlockType === type &&
        change.blockId !== undefined
        ? [change.blockId]
        : [];
    });
    // The allocator keeps the saved ID for the first occurrence when it is
    // available. Subsequent occurrences are renamed in conversion order.
    const candidates =
      renamed.length === occurrences.length ? renamed : [oldId, ...renamed];
    occurrences.forEach((props, index) => {
      const id = candidates[index];
      if (id !== undefined) {
        ids.set(props, id);
      }
    });
  });
  return ids;
}

function _mapOldChartIds({
  oldNodes,
  chartIds,
}: Readonly<{
  oldNodes: readonly DataVizNode[];
  chartIds: ReadonlyMap<object, string>;
}>) {
  return oldNodes.map(({ props }) => {
    return {
      oldId: typeof props.id === "string" ? props.id : "",
      id: chartIds.get(props),
    };
  });
}

function _inLegacyReadingOrder(config: unknown): unknown {
  if (!isPlainObject(config)) {
    return config;
  }
  const { root, content, zones } = config;
  // The raw and upgraded walks pair occurrences by position. Keep the
  // original props objects so visibility and allocated IDs still match.
  return { root, content, zones };
}

/** Gives the upgraded walk the stored order of each block's slots. */
function _withStoredKeyOrder({
  stored,
  upgraded,
}: Readonly<{ stored: unknown; upgraded: unknown }>): unknown {
  if (Array.isArray(stored) && Array.isArray(upgraded)) {
    return upgraded.map((item: unknown, index) => {
      return _withStoredKeyOrder({ stored: stored[index], upgraded: item });
    });
  }
  if (!isPlainObject(stored) || !isPlainObject(upgraded)) {
    return upgraded;
  }
  const keys = new Set([...Object.keys(stored), ...Object.keys(upgraded)]);
  return Object.fromEntries(
    [...keys].flatMap((key) => {
      return Object.hasOwn(upgraded, key)
        ? [
            [
              key,
              _withStoredKeyOrder({
                stored: stored[key],
                upgraded: upgraded[key],
              }),
            ],
          ]
        : [];
    }),
  );
}

function _getEmptiedChartIds({
  charts,
  changes,
}: Readonly<{
  charts: readonly DataPageDocument.GadgetBlock[];
  changes: readonly ConversionChange[];
}>): Set<string> {
  const reportedEmpty = new Set(
    changes.flatMap(({ blockId, kind }) => {
      return kind === "chart_query_removed" && blockId ? [blockId] : [];
    }),
  );
  return new Set(
    charts.flatMap(({ id, settings }) => {
      return reportedEmpty.has(id) &&
        ChartGadgetDescriptor.open(settings)?.isReady === false
        ? [id]
        : [];
    }),
  );
}

function _suppressEmptiedCharts({
  oldNodes,
  mappings,
  emptiedChartIds,
  suppressed,
}: Readonly<{
  oldNodes: readonly DataVizNode[];
  mappings: ReturnType<typeof _mapOldChartIds>;
  emptiedChartIds: ReadonlySet<string>;
  suppressed: ReadonlySet<object>;
}>): Set<object> {
  const filterSuppressed = new Set(suppressed);
  oldNodes.forEach(({ props }, index) => {
    const id = mappings[index]?.id;
    if (id !== undefined && emptiedChartIds.has(id)) {
      filterSuppressed.add(props);
    }
  });
  return filterSuppressed;
}

function _readLegacyNodes(config: unknown) {
  const orderedConfig = _inLegacyReadingOrder(config);
  const oldNodes = collectDataVizNodes(orderedConfig);
  const upgraded = upgradeStoredConfig(config);
  const upgradedNodes =
    upgraded.status === "ready"
      ? collectDataVizNodes(
          _withStoredKeyOrder({
            stored: orderedConfig,
            upgraded: _inLegacyReadingOrder(upgraded.page),
          }),
        )
      : oldNodes;
  return { orderedConfig, oldNodes, upgradedNodes };
}

/** Reports unexplained differences from the legacy readers. */
export function compareWithOldReaders(
  options: Readonly<{
    config: unknown;
    document: DataPageDocument.T;
    changes: readonly ConversionChange[];
    fields?: SourceFields;
  }>,
): string[] {
  const { config, document, changes } = options;
  const { visible, suppressed } = _getVisibility({ config, changes });
  const gadgets = DataPageDocument.getGadgetBlocks(document);
  const charts = gadgets.filter(propEq("kind", "chart"));
  const maps = gadgets.filter(propEq("kind", "map"));
  const { orderedConfig, oldNodes, upgradedNodes } = _readLegacyNodes(config);
  const chartIds = _getConvertedIds({ visible, changes, type: "DataViz" });
  const mappings = _mapOldChartIds({ oldNodes, chartIds });
  const mapIds = _getConvertedIds({ visible, changes, type: "Map" });
  const emptiedChartIds = _getEmptiedChartIds({ charts, changes });
  const chartComparison = { mappings, oldNodes, upgradedNodes, charts };
  return [
    ...compareChartReaders({ ...chartComparison, emptiedChartIds, suppressed }),
    ...compareMapReaders({ config, visible, suppressed, maps, mapIds }),
    ...compareFilterReaders({
      ...options,
      config: orderedConfig,
      ...chartComparison,
      gadgets,
      suppressed: _suppressEmptiedCharts({
        oldNodes,
        mappings,
        emptiedChartIds,
        suppressed,
      }),
    }),
  ];
}
