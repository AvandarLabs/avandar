import {
  GLOBE_UNIT_HALF_STROKE,
  getGlobeLeaderBoxes,
  type GlobeFramePose,
  type GlobeThemeMetrics,
} from "../FictionalConflictGlobeTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";

/** Collects globe surface, incident cross, and bent leader obstacles. */
export function getGlobeObstacleBoxes(
  timeline: readonly GlobeFramePose[],
  metrics: Readonly<GlobeThemeMetrics>,
): StockObstacleBox[] {
  const globeRadius = 195 + metrics.surfaceHalf;
  const globeBox: StockObstacleBox = {
    xMin: 390 - globeRadius,
    xMax: 390 + globeRadius,
    yMin: 285 - globeRadius,
    yMax: 285 + globeRadius,
  };
  const crossRadius = 7 + metrics.emphasisHalf;
  const incidentBoxes = timeline.flatMap((pose) => {
    if (!pose.visible) {
      return [];
    }
    return pose.incidents.flatMap((incident) => {
      if (!incident.visible) {
        return [];
      }
      const crossBox: StockObstacleBox = {
        xMin: incident.x - crossRadius,
        xMax: incident.x + crossRadius,
        yMin: incident.y - crossRadius,
        yMax: incident.y + crossRadius,
      };
      const leaderBoxes = incident.leaderPath
        ? getGlobeLeaderBoxes(incident.leaderPath, GLOBE_UNIT_HALF_STROKE)
        : [];
      return [crossBox, ...leaderBoxes];
    });
  });
  return [globeBox, ...incidentBoxes];
}
