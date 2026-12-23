import { interpolateFiniteRange } from "../../numeric/interpolateFiniteRange/interpolateFiniteRange";
import { MAP_PLOT } from "./MapClusterUnfold.constants";
import type { Input } from "./MapClusterUnfold.schema";
/** Authored point and cluster endpoints share exact canvas-coordinate holds. */
export function getClusterPointPositionFromPoint({
  point,
  cluster,
  grouping,
}: Readonly<{
  point: Input["points"][number];
  cluster: Input["clusters"][number];
  grouping: number;
}>): { x: number; y: number; isStationary: boolean } {
  return {
    x: interpolateFiniteRange({
      from: MAP_PLOT.x + point.x * (MAP_PLOT.width / 100),
      to: MAP_PLOT.x + cluster.x * (MAP_PLOT.width / 100),
      progress: grouping,
    }),
    y: interpolateFiniteRange({
      from: MAP_PLOT.y + point.y * (MAP_PLOT.height / 100),
      to: MAP_PLOT.y + cluster.y * (MAP_PLOT.height / 100),
      progress: grouping,
    }),
    isStationary: point.x === cluster.x && point.y === cluster.y,
  };
}
