import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";

function _withSpreadsStackedPoints(
  options: Readonly<{ layer: MapLayer.T; spreadsStackedPoints: boolean }>,
): MapLayer.T {
  const { layer, spreadsStackedPoints } = options;
  if (layer.spreadsStackedPoints === spreadsStackedPoints) {
    return layer;
  }
  return { ...layer, spreadsStackedPoints };
}

/** Updates to whether a layer fans out points that share one location. */
export const spreadStackedPointsUpdates = {
  /**
   * Records the author's choice. Once set, it replaces the default that
   * depends on the dataset's location settings.
   */
  withSpreadsStackedPoints: _withSpreadsStackedPoints,
};
