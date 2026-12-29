import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";

const CATEGORY_VALUE_PREFIX = "__avandar_category_value";

/**
 * Appends a number to `name` when a used name already has it. SQL ignores
 * letter case in column names, so names that differ only in case also clash.
 */
function _buildUnusedName(
  options: Readonly<{ name: string; usedNames: readonly string[] }>,
): string | undefined {
  const { name, usedNames } = options;
  const lowerCaseUsedNames = new Set(
    usedNames.map((usedName) => {
      return usedName.toLowerCase();
    }),
  );
  // One more candidate than there are used names, so one is always free.
  const candidates = [
    name,
    ...usedNames.map((_, index) => {
      return `${name}_${index + 2}`;
    }),
  ];
  return candidates.find((candidate) => {
    return !lowerCaseUsedNames.has(candidate.toLowerCase());
  });
}

/**
 * The feature property that carries a category value SQL computed for a layer:
 * an aggregated cell's most common value, or a BIGINT's exact text.
 *
 * Only a query compiler should ask for the name. Whether a value was computed
 * at all depends on the query, so everything that reads the features takes the
 * name from the query's own result instead.
 */
export const CategoryValueProperty = {
  /**
   * The name for a layer's computed category value, or `undefined` when the
   * layer is not colored by a column's categories. No column the layer
   * queries has this name.
   *
   * @param layer The layer whose color column names the property.
   */
  getNameFromLayer: (layer: MapLayer.T): string | undefined => {
    if (
      layer.symbology.type === "heatmap" ||
      layer.symbology.color.type !== "categorical"
    ) {
      return undefined;
    }
    const colorColumnId = MapLayer.getClassifiedColorColumnId(layer);
    return colorColumnId
      ? _buildUnusedName({
          name: `${CATEGORY_VALUE_PREFIX}_${colorColumnId}`,
          usedNames: layer.source.queryColumns.map(
            QueryColumn.getDerivedColumnName,
          ),
        })
      : undefined;
  },
};
