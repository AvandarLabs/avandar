import { hasQueryColumn } from "./hasQueryColumn";
import { layerMetaUpdates } from "./layerMetaUpdates";
import { withQueryColumn } from "./withQueryColumn";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";

type CategoricalColor = Extract<MapLayer.Color, { type: "categorical" }>;

function _areCategoriesEqual(
  options: Readonly<{
    first: readonly MapLayer.CategoryColor[];
    second: readonly MapLayer.CategoryColor[];
  }>,
): boolean {
  const { first, second } = options;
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
  const currentColor = layer.symbology.color;
  if (
    currentColor.value.type === "queryColumn" &&
    currentColor.value.column === column.id &&
    hasQueryColumn({ layer, column })
  ) {
    return layer;
  }
  const layerWithColumn = withQueryColumn({ layer, column });
  return layerMetaUpdates.withLayerColor({
    layer: layerWithColumn,
    color: {
      ...currentColor,
      value: { type: "queryColumn", column: column.id },
      categories: [],
      other: { ...currentColor.other, label: "" },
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
    update: (currentColor) => {
      return _areCategoriesEqual({
        first: currentColor.categories,
        second: categories,
      })
        ? currentColor
        : { ...currentColor, categories };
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
    update: (currentColor) => {
      const target = currentColor.categories[categoryIndex];
      if (!target || target.color === color) {
        return currentColor;
      }
      return {
        ...currentColor,
        categories: currentColor.categories.map((entry, index) => {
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
    update: (currentColor) => {
      const target = currentColor.categories[categoryIndex];
      if (!target || target.label === label) {
        return currentColor;
      }
      return {
        ...currentColor,
        categories: currentColor.categories.map((entry, index) => {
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
    update: (currentColor) => {
      return currentColor.other.color === color
        ? currentColor
        : { ...currentColor, other: { ...currentColor.other, color } };
    },
  });
}

function _withCategoryOtherLabel(
  options: Readonly<{ layer: MapLayer.T; label: string }>,
): MapLayer.T {
  const { layer, label } = options;
  return _withCategoricalColor({
    layer,
    update: (currentColor) => {
      return currentColor.other.label === label
        ? currentColor
        : { ...currentColor, other: { ...currentColor.other, label } };
    },
  });
}

/**
 * Immutable updaters for categorical color classification on a map layer,
 * spread onto `MapLayerUpdates`.
 */
export const categoricalColorUpdates = {
  /** Switches the categorical color column and resets categories to empty. */
  withCategoryColumn: _withCategoryColumn,
  /** Replaces the layer's categorical classes list. */
  withCategories: _withCategories,
  /** Updates one category's swatch color without changing its matched value. */
  withCategoryColor: _withCategoryColor,
  /** Updates one category's display label without changing its value. */
  withCategoryLabel: _withCategoryLabel,
  /** Updates the fallback Other category's swatch color. */
  withCategoryOtherColor: _withCategoryOtherColor,
  /** Updates the fallback Other category's display label. */
  withCategoryOtherLabel: _withCategoryOtherLabel,
};
