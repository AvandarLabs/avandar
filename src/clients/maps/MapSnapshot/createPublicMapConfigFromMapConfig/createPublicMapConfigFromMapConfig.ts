import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import { isColorColumnHiddenFromPopup } from "@/clients/maps/MapSnapshot/isColorColumnHiddenFromPopup";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";

/**
 * Cuts a query column to what a public page resolves through it: its id and
 * the result column name its features are keyed by, pinned as `outputAlias`
 * so every name lookup returns it unchanged.
 */
function _createPublicQueryColumn(column: QueryColumn.T): QueryColumn.T {
  const derivedName = QueryColumn.getDerivedColumnName(column);
  return {
    __type: "QueryColumn",
    id: column.id,
    aggregation: column.aggregation,
    outputAlias: derivedName,
    // The base column's ids, original name, and description only tell a
    // reader which dataset and workspace the data came from. A public page
    // reads a column's name through `outputAlias` and nothing else but its
    // data type, so the cast states that the rest is left out on purpose.
    baseColumn: {
      __type: "DatasetColumn",
      name: derivedName,
      dataType: column.baseColumn.dataType,
    } as QueryColumn.T["baseColumn"],
  };
}

/**
 * The color a public page paints a layer with when its popup leaves the color
 * column out. A published feature carries its class number, so a category's
 * value or a manual class bound would tell a reader what the feature's hidden
 * value is. The page colors features by class number, so each class keeps its
 * color and position. Its label, and the Other label, stay only for a visible
 * legend.
 */
function _createPublicColor({
  color,
  isLegendHidden,
}: Readonly<{
  color: MapLayer.Color;
  isLegendHidden: boolean;
}>): MapLayer.Color {
  if (color.type === "categorical") {
    return {
      ...color,
      categories: color.categories.map((category, index) => {
        return {
          ...category,
          value: `class-${index}`,
          label: isLegendHidden ? "" : category.label,
        };
      }),
      other: isLegendHidden ? { ...color.other, label: "" } : color.other,
    };
  }
  if (color.type !== "graduated") {
    return color;
  }
  const { classification } = color;
  return {
    ...color,
    // Manual breaks start as a copy of the ones computed from the data, so
    // they can be the column's real values. Only their count is kept, which
    // sets the number of classes.
    classification:
      classification.method === "manual"
        ? {
            method: "manual",
            breaks: classification.breaks.map((_breakValue, index) => {
              return index;
            }),
          }
        : classification,
    classLabels: isLegendHidden
      ? color.classLabels.map(() => {
          return undefined;
        })
      : color.classLabels,
  };
}

/**
 * Hides a layer's color values and class bounds from the public page when its
 * popup leaves the color column out, along with its legend's rows when that
 * legend is hidden. Any other layer is returned as it is.
 */
function _withoutHiddenColorValues(layer: MapLayer.T): MapLayer.T {
  const { symbology } = layer;
  if (symbology.type === "heatmap" || !isColorColumnHiddenFromPopup(layer)) {
    return layer;
  }
  // The page draws a visible legend from its rows, which already hold each
  // class's label, and never reads the bounds. The bounds, and a hidden
  // legend's rows, can be the column's real values. Do not use
  // `MapLayerUpdates.withLayerColor` here: it clears a visible legend's rows.
  const isLegendHidden = layer.legend.position === "hidden";
  return {
    ...layer,
    legend: {
      ...layer.legend,
      breaks: [],
      entries: isLegendHidden ? [] : layer.legend.entries,
    },
    symbology: {
      ...symbology,
      color: _createPublicColor({ color: symbology.color, isLegendHidden }),
    },
  } as MapLayer.T;
}

/**
 * Keeps a displaced layer's mode but not its radius. The points are already
 * displaced, so the page never reads it, and the radius would tell a reader
 * how far each published point can be from the exact one.
 */
function _createPublicLayer(layer: MapLayer.T): MapLayer.T {
  const withoutSource = {
    ..._withoutHiddenColorValues(layer),
    source: {
      ...StructuredQuery.makeEmpty(),
      queryColumns: layer.source.queryColumns.map(_createPublicQueryColumn),
    },
  };
  return layer.sensitivity.mode === "jitter"
    ? {
        ...withoutSource,
        sensitivity: { mode: "jitter", radiusMeters: 0 },
      }
    : withoutSource;
}

/**
 * Builds the config a public map page is drawn from. It keeps only the layers
 * that were published, and each keeps its styling, binding, legend, and the
 * query column names the renderer resolves paint and popup columns through.
 * Each loses its data source, filters, joins, dataset column metadata,
 * displacement radius, and the category values and class bounds of a color
 * column its popup leaves out, none of which the page has any reason to see.
 * When that layer's legend is hidden too, it also loses its legend rows and
 * its category, Other, and class labels.
 *
 * @param params The map config and the layers that were published.
 * @param params.config The map's config, with legends already baked in.
 * @param params.publishedLayerIds The ids of the layers the snapshot holds.
 * Every other layer, hidden or skipped, is left out.
 * @returns The public config.
 */
export function createPublicMapConfigFromMapConfig({
  config,
  publishedLayerIds,
}: Readonly<{
  config: AvaMapConfig.T;
  publishedLayerIds: ReadonlySet<MapLayer.Id>;
}>): AvaMapConfig.T {
  return {
    ...config,
    layers: config.layers
      .filter((layer) => {
        return publishedLayerIds.has(layer.id);
      })
      .map(_createPublicLayer),
  };
}
