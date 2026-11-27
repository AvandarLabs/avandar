import type { TravelFrontierMotionKind } from "../TravelTimeNetworkFrontierTextGeometry";
import type {
  TravelFrontierObstacle,
  TravelPoint,
} from "./clearTravelFrontierObstacleBands";

type SegmentObstacleOptions = {
  start: TravelPoint;
  end: TravelPoint;
  halfStroke: number;
  cap: "butt" | "round";
  kind: "shape" | "static";
  motions: readonly TravelFrontierMotionKind[];
};

function _createRoundCaps(
  options: Readonly<SegmentObstacleOptions>,
  segmentLength: number,
): TravelFrontierObstacle[] {
  const { start, end, halfStroke, kind, motions } = options;
  const startCap: TravelFrontierObstacle = {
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
export function createTravelSegmentObstacles(
  options: Readonly<SegmentObstacleOptions>,
): TravelFrontierObstacle[] {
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
  const quad: TravelFrontierObstacle = {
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
