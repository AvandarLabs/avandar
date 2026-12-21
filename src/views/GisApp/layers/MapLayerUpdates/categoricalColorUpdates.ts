import { hasQueryColumn } from "./hasQueryColumn";
import { layerMetaUpdates } from "./layerMetaUpdates";
import { withQueryColumn } from "./withQueryColumn";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";

type CategoricalColor = Extract<MapLayer.Color, { type: "categorical" }>;

function _areCategoriesEqual(
  first: readonly MapLayer.CategoryColor[],
  second: readonly MapLayer.CategoryColor[],
): boolean {
  return (
    first.length === second.length &&
    first.every((entry, index) => {
      const other = second[index];
      return (
        other !== undefined &&
        entry.value === other.value &&
        entry.color === other.color &&
        entry.label === other.label
      );
    })
  );
}

function _withCategoricalColor(
  options: Readonly<{
    layer: MapLayer.T;
    update: (color: CategoricalColor) => CategoricalColor;
  }>,
): MapLayer.T {
  const { layer, update } = options;
  if (
    layer.symbology.type === "heatmap" ||
    layer.symbology.color.type !== "categorical"
  ) {
    return layer;
  }
  const nextColor = update(layer.symbology.color);
  if (nextColor === layer.symbology.color) {
    return layer;
  }
  return layerMetaUpdates.withLayerColor({
    layer,
    color: nextColor,
  });
}

function _withCategoryColumn(
  options: Readonly<{ layer: MapLayer.T; column: QueryColumn.T }>,
): MapLayer.T {
  const { layer, column } = options;
  if (
    layer.symbology.type === "heatmap" ||
    layer.symbology.color.type !== "categorical"
  ) {
    return layer;
  }
  const current = layer.symbology.color;
  if (
    current.value.type === "queryColumn" &&
    current.value.column === column.id &&
    hasQueryColumn({ layer, column })
  ) {
    return layer;
  }
  const layerWithColumn = withQueryColumn({ layer, column });
  return layerMetaUpdates.withLayerColor({
    layer: layerWithColumn,
    color: {
      ...current,
      value: { type: "queryColumn", column: column.id },
      categories: [],
      other: { ...current.other, label: "" },
    },
  });
}

function _withCategories(
  options: Readonly<{
    layer: MapLayer.T;
    categories: readonly MapLayer.CategoryColor[];
  }>,
): MapLayer.T {
  const { layer, categories } = options;
  return _withCategoricalColor({
    layer,
    update: (current) => {
      return _areCategoriesEqual(current.categories, categories)
        ? current
        : { ...current, categories };
    },
  });
}

function _withCategoryColor(
  options: Readonly<{
    layer: MapLayer.T;
    categoryIndex: number;
    color: string;
  }>,
): MapLayer.T {
  const { layer, categoryIndex, color } = options;
  return _withCategoricalColor({
    layer,
    update: (current) => {
      const target = current.categories[categoryIndex];
      if (!target || target.color === color) {
        return current;
      }
      return {
        ...current,
        categories: current.categories.map((entry, index) => {
          return index === categoryIndex ? { ...entry, color } : entry;
        }),
      };
    },
  });
}

function _withCategoryLabel(
  options: Readonly<{
    layer: MapLayer.T;
    categoryIndex: number;
    label: string;
  }>,
): MapLayer.T {
  const { layer, categoryIndex, label } = options;
  return _withCategoricalColor({
    layer,
    update: (current) => {
      const target = current.categories[categoryIndex];
      if (!target || target.label === label) {
        return current;
      }
      return {
        ...current,
        categories: current.categories.map((entry, index) => {
          return index === categoryIndex ? { ...entry, label } : entry;
        }),
      };
    },
  });
}

function _withCategoryOtherColor(
  options: Readonly<{ layer: MapLayer.T; color: string }>,
): MapLayer.T {
  const { layer, color } = options;
  return _withCategoricalColor({
    layer,
    update: (current) => {
      return current.other.color === color
        ? current
        : { ...current, other: { ...current.other, color } };
    },
  });
}

function _withCategoryOtherLabel(
  options: Readonly<{ layer: MapLayer.T; label: string }>,
): MapLayer.T {
  const { layer, label } = options;
  return _withCategoricalColor({
    layer,
    update: (current) => {
      return current.other.label === label
        ? current
        : { ...current, other: { ...current.other, label } };
    },
  });
}

/**
 * Immutable updaters for categorical color classification on a map layer,
 * spread onto `MapLayerUpdates`.
 */
export const categoricalColorUpdates = {
  withCategoryColumn: _withCategoryColumn,
  withCategories: _withCategories,
  withCategoryColor: _withCategoryColor,
  withCategoryLabel: _withCategoryLabel,
  withCategoryOtherColor: _withCategoryOtherColor,
  withCategoryOtherLabel: _withCategoryOtherLabel,
};
