import {
  getStrokeSegmentQuad,
  getStrokeTangentMiterJoinPolygon,
} from "../../../primitives/getStrokeObstacleBoxes";
import type { StormwaterMotionKind } from "../StormwaterStorageSpillTextGeometry";
import type {
  StormwaterObstacle,
  StormwaterPoint,
} from "./clearStormwaterObstacleBands";

type SegmentObstacleOptions = {
  start: StormwaterPoint;
  end: StormwaterPoint;
  halfStroke: number;
  kind: "shape" | "static";
  motions: readonly StormwaterMotionKind[];
};

type TangentJoinOptions = {
  vertex: StormwaterPoint;
  incomingDirection: StormwaterPoint;
  outgoingDirection: StormwaterPoint;
  halfStroke: number;
  kind: "shape" | "static";
  motions: readonly StormwaterMotionKind[];
};

/** Creates an exact butt-capped stroked segment quad polygon obstacle. */
export function createStormwaterSegmentObstacle(
  options: Readonly<SegmentObstacleOptions>,
): StormwaterObstacle[] {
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
export function createStormwaterMiterJoinObstacle(
  options: Readonly<TangentJoinOptions>,
): StormwaterObstacle[] {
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
