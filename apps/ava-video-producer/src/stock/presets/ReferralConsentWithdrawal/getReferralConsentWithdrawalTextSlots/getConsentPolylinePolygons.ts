import {
  getStrokeObstaclePolygons,
  getStrokeSegmentQuad,
} from "../../../primitives/getStrokeObstacleBoxes";
import type {
  ConsentMotionKind,
  ConsentSegment,
} from "../ReferralConsentWithdrawalTextGeometry";
import type {
  ConsentObstacle,
  ConsentPoint,
} from "./clearConsentObstacleBands";

type PolylineObstacleOptions = {
  points: readonly ConsentPoint[];
  halfStroke: number;
  kind: "box" | "shape" | "static";
  motions: readonly ConsentMotionKind[];
};

/** Creates stroked segment and SVG miter (or bevel) polyline obstacles. */
export function getConsentPolylinePolygons(
  options: Readonly<PolylineObstacleOptions>,
): ConsentObstacle[] {
  const { points, halfStroke, kind, motions } = options;
  return getStrokeObstaclePolygons({ points, halfStroke }).map((polygon) => {
    return { shape: "polygon", points: polygon, kind, motions };
  });
}

/** Creates round-capped segment obstacles (quad plus endpoint circles). */
export function createConsentRoundSegmentObstacles(
  segment: ConsentSegment,
  halfStroke: number,
  kind: "box" | "shape" | "static",
): ConsentObstacle[] {
  const motions: readonly ConsentMotionKind[] = segment.isMoving
    ? ["entrance"]
    : [];
  const quad = getStrokeSegmentQuad({
    startPoint: { x: segment.x1, y: segment.y1 },
    endPoint: { x: segment.x2, y: segment.y2 },
    halfStroke,
  });
  return [
    ...(quad
      ? [{ shape: "polygon" as const, points: quad, kind, motions }]
      : []),
    {
      shape: "circle",
      cx: segment.x1,
      cy: segment.y1,
      radius: halfStroke,
      kind,
      motions,
    },
    {
      shape: "circle",
      cx: segment.x2,
      cy: segment.y2,
      radius: halfStroke,
      kind,
      motions,
    },
  ];
}
