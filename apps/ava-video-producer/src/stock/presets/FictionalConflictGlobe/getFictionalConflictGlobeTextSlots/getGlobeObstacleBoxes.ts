import {
  GLOBE_UNIT_HALF_STROKE,
  type GlobeFramePose,
  type GlobePoint,
  type GlobeThemeMetrics,
} from "../FictionalConflictGlobeTextGeometry";
import { getGlobeLeaderPolygons } from "./getGlobeLeaderPolygons";

/** Exact 2D polygon or circle obstacle with sketch and motion tags. */
export type GlobeObstacle =
  | Readonly<{
      shape: "circle";
      cx: number;
      cy: number;
      radius: number;
      kind: "shape";
      motion?: "travel";
    }>
  | Readonly<{
      shape: "polygon";
      points: readonly GlobePoint[];
      kind: "shape";
      motion?: "travel";
    }>;

function _createCrossArm(points: readonly GlobePoint[]): GlobeObstacle {
  return { shape: "polygon", points, kind: "shape", motion: "travel" };
}

function _createCrossObstacles(
  x: number,
  y: number,
  halfStroke: number,
): GlobeObstacle[] {
  const offset = halfStroke / Math.SQRT2;
  const arms: GlobeObstacle[] = [
    _createCrossArm([
      { x: x - 7 - offset, y: y - 7 + offset },
      { x: x + 7 - offset, y: y + 7 + offset },
      { x: x + 7 + offset, y: y + 7 - offset },
      { x: x - 7 + offset, y: y - 7 - offset },
    ]),
    _createCrossArm([
      { x: x + 7 - offset, y: y - 7 - offset },
      { x: x - 7 - offset, y: y + 7 - offset },
      { x: x - 7 + offset, y: y + 7 + offset },
      { x: x + 7 + offset, y: y - 7 + offset },
    ]),
  ];
  const caps: GlobeObstacle[] = [
    { cx: x - 7, cy: y - 7 },
    { cx: x + 7, cy: y + 7 },
    { cx: x + 7, cy: y - 7 },
    { cx: x - 7, cy: y + 7 },
  ].map(({ cx, cy }) => {
    return {
      shape: "circle",
      cx,
      cy,
      radius: halfStroke,
      kind: "shape",
      motion: "travel",
    };
  });
  return [...arms, ...caps];
}

/** Collects exact globe surface circle, incident crosses, and bent leaders. */
export function getGlobeObstacleBoxes(
  timeline: readonly GlobeFramePose[],
  metrics: GlobeThemeMetrics,
): GlobeObstacle[] {
  const globeCircle: GlobeObstacle = {
    shape: "circle",
    cx: 390,
    cy: 285,
    radius: 195 + metrics.surfaceHalf,
    kind: "shape",
  };
  const incidentObstacles = timeline.flatMap((pose) => {
    if (!pose.visible) {
      return [];
    }
    return pose.incidents.flatMap((incident) => {
      if (!incident.visible) {
        return [];
      }
      const cross = _createCrossObstacles(
        incident.x,
        incident.y,
        metrics.emphasisHalf,
      );
      const leaderPolygons: GlobeObstacle[] = incident.leaderPath
        ? getGlobeLeaderPolygons(
            incident.leaderPath,
            GLOBE_UNIT_HALF_STROKE,
          ).map((points) => {
            return {
              shape: "polygon",
              points,
              kind: "shape",
              motion: "travel",
            };
          })
        : [];
      return [...cross, ...leaderPolygons];
    });
  });
  return [globeCircle, ...incidentObstacles];
}
