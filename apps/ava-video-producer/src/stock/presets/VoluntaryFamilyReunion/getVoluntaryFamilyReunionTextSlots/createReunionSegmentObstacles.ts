import type { ReunionMotionKind } from "../VoluntaryFamilyReunionTextGeometry";
import type {
  ReunionObstacle,
  ReunionPoint,
} from "./clearReunionObstacleBands";

type SegmentObstacleOptions = {
  start: ReunionPoint;
  end: ReunionPoint;
  halfStroke: number;
  cap: "butt" | "round";
  kind: "box" | "shape" | "static";
  motions: readonly ReunionMotionKind[];
};

function _createRoundCaps(
  options: Readonly<SegmentObstacleOptions>,
  segmentLength: number,
): ReunionObstacle[] {
  const { start, end, halfStroke, kind, motions } = options;
  const startCap: ReunionObstacle = {
    shape: "circle",
    centerX: start.x,
    centerY: start.y,
    radius: halfStroke,
    kind,
    motions,
  };
  return segmentLength > 1e-9
    ? [
        startCap,
        {
          shape: "circle",
          centerX: end.x,
          centerY: end.y,
          radius: halfStroke,
          kind,
          motions,
        },
      ]
    : [startCap];
}

/** Creates exact butt-capped or round-capped stroked segment obstacles. */
export function createReunionSegmentObstacles(
  options: Readonly<SegmentObstacleOptions>,
): ReunionObstacle[] {
  const { start, end, halfStroke, cap, kind, motions } = options;
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const segmentLength = Math.hypot(deltaX, deltaY);
  const roundCaps =
    cap === "round" ? _createRoundCaps(options, segmentLength) : [];
  if (segmentLength <= 1e-9) {
    return roundCaps;
  }
  const normalX = (-deltaY / segmentLength) * halfStroke;
  const normalY = (deltaX / segmentLength) * halfStroke;
  const quad: ReunionObstacle = {
    shape: "polygon",
    points: [
      { x: start.x + normalX, y: start.y + normalY },
      { x: end.x + normalX, y: end.y + normalY },
      { x: end.x - normalX, y: end.y - normalY },
      { x: start.x - normalX, y: start.y - normalY },
    ],
    kind,
    motions,
  };
  return [quad, ...roundCaps];
}
