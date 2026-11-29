import {
  getStrokeSegmentQuad,
  getStrokeTangentMiterJoinPolygon,
} from "../../../primitives/getStrokeObstacleBoxes";
import type { StratifiedMotionKind } from "../StratifiedSpatialSampleTextGeometry";
import type {
  StratifiedObstacle,
  StratifiedPoint,
} from "./clearStratifiedObstacleBands";

type SegmentObstacleOptions = {
  start: StratifiedPoint;
  end: StratifiedPoint;
  halfStroke: number;
  kind: "shape" | "static";
  motions: readonly StratifiedMotionKind[];
};

type TangentJoinOptions = {
  vertex: StratifiedPoint;
  incomingDirection: StratifiedPoint;
  outgoingDirection: StratifiedPoint;
  halfStroke: number;
  kind: "shape" | "static";
  motions: readonly StratifiedMotionKind[];
};

/** Creates an exact butt-capped stroked segment quad polygon obstacle. */
export function createStratifiedSegmentObstacle(
  options: Readonly<SegmentObstacleOptions>,
): StratifiedObstacle[] {
  const { start, end, halfStroke, kind, motions } = options;
  const points = getStrokeSegmentQuad({
    startPoint: start,
    endPoint: end,
    halfStroke,
  });
  if (!points) {
    return [
      {
        shape: "box",
        box: {
          xMin: start.x - halfStroke,
          xMax: start.x + halfStroke,
          yMin: start.y - halfStroke,
          yMax: start.y + halfStroke,
        },
        kind,
        motions,
      },
    ];
  }
  return [{ shape: "polygon", points, kind, motions }];
}

/** Creates an exact 4-vertex SVG miter quad or 3-vertex bevel fallback. */
export function createStratifiedMiterJoinObstacle(
  options: Readonly<TangentJoinOptions>,
): StratifiedObstacle[] {
  const {
    vertex,
    incomingDirection,
    outgoingDirection,
    halfStroke,
    kind,
    motions,
  } = options;
  const points = getStrokeTangentMiterJoinPolygon({
    vertexPoint: vertex,
    incomingDirection,
    outgoingDirection,
    halfStroke,
  });
  return points ? [{ shape: "polygon", points, kind, motions }] : [];
}
