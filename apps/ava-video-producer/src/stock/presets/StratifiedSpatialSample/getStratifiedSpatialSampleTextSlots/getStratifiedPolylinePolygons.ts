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

const SVG_MITER_LIMIT = 4;

function _normalizeVector(
  vector: StratifiedPoint,
): StratifiedPoint | undefined {
  const magnitude = Math.hypot(vector.x, vector.y);
  return magnitude > 1e-9
    ? { x: vector.x / magnitude, y: vector.y / magnitude }
    : undefined;
}

function _getOuterCorner(
  vertex: StratifiedPoint,
  unitEdge: StratifiedPoint,
  unitBisector: StratifiedPoint,
  halfStroke: number,
): StratifiedPoint {
  const normalX = -unitEdge.y;
  const normalY = unitEdge.x;
  const sign =
    normalX * unitBisector.x + normalY * unitBisector.y >= 0 ? 1 : -1;
  return {
    x: vertex.x + sign * normalX * halfStroke,
    y: vertex.y + sign * normalY * halfStroke,
  };
}

/** Creates an exact butt-capped stroked segment quad polygon obstacle. */
export function createStratifiedSegmentObstacle(
  options: Readonly<SegmentObstacleOptions>,
): StratifiedObstacle[] {
  const { start, end, halfStroke, kind, motions } = options;
  const unit = _normalizeVector({ x: end.x - start.x, y: end.y - start.y });
  if (!unit) {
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
  const offsetX = -unit.y * halfStroke;
  const offsetY = unit.x * halfStroke;
  return [
    {
      shape: "polygon",
      points: [
        { x: start.x + offsetX, y: start.y + offsetY },
        { x: end.x + offsetX, y: end.y + offsetY },
        { x: end.x - offsetX, y: end.y - offsetY },
        { x: start.x - offsetX, y: start.y - offsetY },
      ],
      kind,
      motions,
    },
  ];
}

/** Creates an exact 4-vertex SVG miter quad or 3-vertex bevel fallback. */
export function createStratifiedMiterJoinObstacle(
  options: Readonly<TangentJoinOptions>,
): StratifiedObstacle[] {
  const { vertex, incomingDirection, outgoingDirection, halfStroke } = options;
  const unitIn = _normalizeVector(incomingDirection);
  const unitOut = _normalizeVector(outgoingDirection);
  if (!unitIn || !unitOut) {
    return [];
  }
  const bisectorX = -(unitIn.x + unitOut.x);
  const bisectorY = -(unitIn.y + unitOut.y);
  const bisectorLength = Math.hypot(bisectorX, bisectorY);
  const sinHalfAngle =
    Math.hypot(unitIn.x - unitOut.x, unitIn.y - unitOut.y) / 2;
  if (sinHalfAngle <= 1e-9 || bisectorLength <= 1e-9) {
    return [];
  }
  const unitBisector = {
    x: bisectorX / bisectorLength,
    y: bisectorY / bisectorLength,
  };
  const firstCorner = _getOuterCorner(vertex, unitIn, unitBisector, halfStroke);
  const secondCorner = _getOuterCorner(
    vertex,
    unitOut,
    unitBisector,
    halfStroke,
  );
  const miterDistance = halfStroke / sinHalfAngle;
  const points: readonly StratifiedPoint[] =
    1 / sinHalfAngle > SVG_MITER_LIMIT
      ? [vertex, firstCorner, secondCorner]
      : [
          vertex,
          firstCorner,
          {
            x: vertex.x + unitBisector.x * miterDistance,
            y: vertex.y + unitBisector.y * miterDistance,
          },
          secondCorner,
        ];
  return [
    { shape: "polygon", points, kind: options.kind, motions: options.motions },
  ];
}
