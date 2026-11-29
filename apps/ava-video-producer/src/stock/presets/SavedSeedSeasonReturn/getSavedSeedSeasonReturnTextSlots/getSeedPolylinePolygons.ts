import {
  getStrokeSegmentQuad,
  getStrokeTangentMiterJoinPolygon,
} from "../../../primitives/getStrokeObstacleBoxes";
import type { SeedMotionKind } from "../SavedSeedSeasonReturnTextGeometry";
import type { SeedObstacle, SeedPoint } from "./clearSeedObstacleBands";

type SegmentObstacleOptions = {
  start: SeedPoint;
  end: SeedPoint;
  halfStroke: number;
  kind: "box" | "shape" | "static";
  motions: readonly SeedMotionKind[];
};

type TangentJoinOptions = {
  vertex: SeedPoint;
  incomingDirection: SeedPoint;
  outgoingDirection: SeedPoint;
  halfStroke: number;
  kind: "box" | "shape" | "static";
  motions: readonly SeedMotionKind[];
};

/** Creates an exact butt-capped stroked segment quad polygon obstacle. */
export function createSeedSegmentObstacle(
  options: Readonly<SegmentObstacleOptions>,
): SeedObstacle[] {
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
export function createSeedMiterJoinObstacle(
  options: Readonly<TangentJoinOptions>,
): SeedObstacle[] {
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
