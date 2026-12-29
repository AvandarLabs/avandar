import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";

/** Heatmap ramps available to heatmap controls callers. */
export const HEATMAP_RAMPS = {
  /** Ochre exposed by `HEATMAP_RAMPS`. */
  ochre: MapLayer.defaultHeatmapRamp,
  /** Blue exposed by `HEATMAP_RAMPS`. */
  blue: ["#eff3ff", "#bdd7e7", "#6baed6", "#2171b5", "#08306b"],
  /** Orange exposed by `HEATMAP_RAMPS`. */
  orange: ["#feedde", "#fdbe85", "#fd8d3c", "#e6550d", "#a63603"],
} as const;
