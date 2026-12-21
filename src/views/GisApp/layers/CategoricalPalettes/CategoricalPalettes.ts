import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";

const DEFAULT_CATEGORICAL_PALETTE = [
  "#0072b2",
  "#e69f00",
  "#009e73",
  "#d55e00",
  "#cc79a7",
  "#56b4e9",
  "#8c564b",
  "#332288",
  "#999933",
  "#882255",
] as const;

const DEFAULT_OTHER_COLOR = "#969696";
const DEFAULT_NO_DATA_COLOR = "#ced4da";
const DEFAULT_AUTO_CLUSTER_COLOR = "#486581";

const SWATCH_COLORS = [
  ...DEFAULT_CATEGORICAL_PALETTE,
  "#969696",
  "#486581",
  "#2b8cbe",
  "#756bb1",
  "#e31a1c",
] as const;

/**
 * Qualitative colorblind-safe palette defaults and builders for categorical
 * map layer classification, such as auto-populating category classes or
 * offering swatches in the classification editor.
 */
export const CategoricalPalettes = {
  /** Ten colorblind-safe qualitative defaults (Okabe-Ito + Paul Tol Muted). */
  defaultPalette: DEFAULT_CATEGORICAL_PALETTE,

  /** Default color for uncategorized ("Other") values. */
  defaultOtherColor: DEFAULT_OTHER_COLOR,

  /** Default color for missing ("Not reported") values. */
  defaultNoDataColor: DEFAULT_NO_DATA_COLOR,

  /** Neutral steel color for multi-point cluster bubbles on classified layers. */
  defaultAutoClusterColor: DEFAULT_AUTO_CLUSTER_COLOR,

  /** Fifteen swatches offered in the categorical color picker. */
  swatchColors: SWATCH_COLORS,

  /** Returns the default qualitative color at `index`, wrapping modulo 10. */
  getColorAtIndex: (index: number): string => {
    const wrappedIndex =
      ((index % DEFAULT_CATEGORICAL_PALETTE.length) +
        DEFAULT_CATEGORICAL_PALETTE.length) %
      DEFAULT_CATEGORICAL_PALETTE.length;
    return DEFAULT_CATEGORICAL_PALETTE[wrappedIndex]!;
  },

  /**
   * Builds up to `MapLayer.defaultMaxCategoricalClasses` category specs with
   * blank display labels and sequential qualitative palette colors.
   */
  makeCategoriesFromDistinctValues: (
    values: ReadonlyArray<{ value: string }>,
  ): MapLayer.CategoryColor[] => {
    return values
      .slice(0, MapLayer.defaultMaxCategoricalClasses)
      .map((entry, index) => {
        return {
          value: entry.value,
          label: "",
          color: CategoricalPalettes.getColorAtIndex(index),
        };
      });
  },
};
