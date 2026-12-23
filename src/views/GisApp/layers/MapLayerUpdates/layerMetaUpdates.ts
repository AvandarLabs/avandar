import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { GraduatedRamps } from "@/views/GisApp/layers/GraduatedRamps/GraduatedRamps";

type GraduatedClassification = Extract<
  MapLayer.Color,
  { type: "graduated" }
>["classification"];

/** Whether two classifications cut the values into the same intervals. */
function _isSameClassification({
  first,
  second,
}: {
  first: GraduatedClassification;
  second: GraduatedClassification;
}): boolean {
  if (first.method !== second.method) {
    return false;
  }
  if (first.method === "manual" && second.method === "manual") {
    return (
      first.breaks.length === second.breaks.length &&
      first.breaks.every((breakValue, index) => {
        return breakValue === second.breaks[index];
      })
    );
  }
  return (
    MapLayer.getGraduatedClassCount(first) ===
    MapLayer.getGraduatedClassCount(second)
  );
}

/**
 * Whether two colors sort features into the same categories, so that only
 * their labels or swatch colors can differ.
 */
function _hasSameCategories(
  options: Readonly<{ current: MapLayer.Color; color: MapLayer.Color }>,
): boolean {
  const { current, color } = options;
  return (
    current.type === "categorical" &&
    color.type === "categorical" &&
    current.value === color.value &&
    current.categories.length === color.categories.length &&
    current.categories.every((category, index) => {
      return category.value === color.categories[index]?.value;
    })
  );
}

/**
 * Drops class labels that the caller left untouched when the classification
 * changed, because a label written for one interval must not move to another.
 */
function _clearStaleClassLabels(
  options: Readonly<{ current: MapLayer.Color; color: MapLayer.Color }>,
): MapLayer.Color {
  const { current, color } = options;
  if (
    current.type !== "graduated" ||
    color.type !== "graduated" ||
    color.classLabels !== current.classLabels ||
    _isSameClassification({
      first: color.classification,
      second: current.classification,
    })
  ) {
    return color;
  }
  const classCount = MapLayer.getGraduatedClassCount(color.classification);
  return {
    ...color,
    classLabels: Array.from({ length: classCount }, () => {
      return undefined;
    }),
  };
}

/**
 * Replaces color behavior and invalidates its derived legend output, unless
 * the categories are unchanged: the legend then stays on screen until it is
 * rebuilt, which continuous typing in a label would otherwise delay. A
 * graduated color is fitted to one color and one label per class, and its
 * labels are cleared when the classification intervals change.
 */
function withLayerColor(
  options: Readonly<{ layer: MapLayer.T; color: MapLayer.Color }>,
): MapLayer.T {
  const { layer, color } = options;
  if (layer.symbology.type === "heatmap") {
    return layer;
  }
  const nextColor = _clearStaleClassLabels({
    current: layer.symbology.color,
    color,
  });
  return {
    ...layer,
    symbology: {
      ...layer.symbology,
      color:
        nextColor.type === "graduated"
          ? GraduatedRamps.fitColorToClassCount(nextColor)
          : nextColor,
    },
    legend: _hasSameCategories({ current: layer.symbology.color, color })
      ? layer.legend
      : { ...layer.legend, breaks: [], entries: [] },
  } as MapLayer.T;
}

/** Applies finite, strictly increasing manual classification cuts. */
function withManualBreaks(
  options: Readonly<{ layer: MapLayer.T; breaks: readonly number[] }>,
): MapLayer.T {
  const { layer, breaks } = options;
  if (layer.symbology.type === "heatmap") {
    return layer;
  }
  const color = layer.symbology.color;
  const isValid = breaks.every((breakValue, index) => {
    return (
      Number.isFinite(breakValue) &&
      (index === 0 || breakValue > breaks[index - 1]!)
    );
  });
  if (color.type !== "graduated" || !isValid) {
    return layer;
  }
  return withLayerColor({
    layer,
    color: {
      ...color,
      classification: { method: "manual", breaks },
    },
  });
}

/** Sets the layer's spatial privacy policy. */
function withSensitivity(
  options: Readonly<{
    layer: MapLayer.T;
    sensitivity: MapLayer.Sensitivity;
  }>,
): MapLayer.T {
  const { layer, sensitivity } = options;
  return MapLayer.withSensitivity(layer, sensitivity);
}

/** Replaces the layer's filter tree. */
function withFilters(
  options: Readonly<{
    layer: MapLayer.T;
    filters: MapLayer.T["source"]["filters"];
  }>,
): MapLayer.T {
  const { layer, filters } = options;
  if (filters === layer.source.filters) {
    return layer;
  }
  return { ...layer, source: { ...layer.source, filters } };
}

/** Sets whether the map AOI excludes this layer's features. */
function _withApplyAoiFilter(
  options: Readonly<{ layer: MapLayer.T; applyAoiFilter: boolean }>,
): MapLayer.T {
  const { layer, applyAoiFilter } = options;
  return applyAoiFilter === layer.applyAoiFilter
    ? layer
    : { ...layer, applyAoiFilter };
}

/** Patches the layer's legend. */
function withLegend(
  options: Readonly<{
    layer: MapLayer.T;
    legend: Partial<MapLayer.Legend>;
  }>,
): MapLayer.T {
  const { layer, legend } = options;
  return { ...layer, legend: { ...layer.legend, ...legend } };
}

/** Renames the layer, keeping its legend title in step until it diverges. */
function withName(
  options: Readonly<{ layer: MapLayer.T; name: string }>,
): MapLayer.T {
  const { layer, name } = options;
  if (name === layer.name) {
    return layer;
  }
  const legend =
    layer.legend.title === layer.name
      ? { ...layer.legend, title: name }
      : layer.legend;
  return { ...layer, name, legend };
}

/** Shows or hides the layer. */
function withVisibility(
  options: Readonly<{ layer: MapLayer.T; isVisible: boolean }>,
): MapLayer.T {
  const { layer, isVisible } = options;
  return isVisible === layer.isVisible ? layer : { ...layer, isVisible };
}

/** Classification, legend, sensitivity, filter, name, and visibility. */
export const layerMetaUpdates = {
  /** With layer color exposed by `layerMetaUpdates`. */
  withLayerColor,
  /** With manual breaks exposed by `layerMetaUpdates`. */
  withManualBreaks,
  /** With sensitivity exposed by `layerMetaUpdates`. */
  withSensitivity,
  /** With filters exposed by `layerMetaUpdates`. */
  withFilters,
  /** With apply aoi filter exposed by `layerMetaUpdates`. */
  withApplyAoiFilter: _withApplyAoiFilter,
  /** With legend exposed by `layerMetaUpdates`. */
  withLegend,
  /** With name exposed by `layerMetaUpdates`. */
  withName,
  /** With visibility exposed by `layerMetaUpdates`. */
  withVisibility,
};
