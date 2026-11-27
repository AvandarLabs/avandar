import type { ShadeMotionKind } from "../StreetShadeInstallationTextGeometry";
import type { ShadeObstacle, ShadePoint } from "./clearShadeObstacleBands";

type TangentJoinOptions = {
  vertex: ShadePoint;
  incomingDirection: ShadePoint;
  outgoingDirection: ShadePoint;
  halfStroke: number;
  kind: "box" | "shape" | "static";
  motions: readonly ShadeMotionKind[];
};

const SVG_MITER_LIMIT = 4;

function _normalizeVector(vector: ShadePoint): ShadePoint | undefined {
  const magnitude = Math.hypot(vector.x, vector.y);
  return magnitude > 1e-9
    ? { x: vector.x / magnitude, y: vector.y / magnitude }
    : undefined;
}

function _getOuterCorner(
  vertex: ShadePoint,
  unitEdge: ShadePoint,
  unitBisector: ShadePoint,
  halfStroke: number,
): ShadePoint {
  const normalX = -unitEdge.y;
  const normalY = unitEdge.x;
  const sign =
    normalX * unitBisector.x + normalY * unitBisector.y >= 0 ? 1 : -1;
  return {
    x: vertex.x + sign * normalX * halfStroke,
    y: vertex.y + sign * normalY * halfStroke,
  };
}

/** Creates an exact 4-vertex SVG miter quad or 3-vertex bevel fallback. */
export function createShadeMiterJoinObstacle(
  options: Readonly<TangentJoinOptions>,
): ShadeObstacle[] {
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
  const points: readonly ShadePoint[] =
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
