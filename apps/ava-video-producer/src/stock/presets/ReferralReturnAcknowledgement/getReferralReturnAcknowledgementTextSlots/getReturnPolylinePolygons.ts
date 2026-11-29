import { getStrokeObstaclePolygons } from "../../../primitives/getStrokeObstacleBoxes";
import type {
  ReturnMotionKind,
  ReturnObstacle,
  ReturnPoint,
} from "../ReferralReturnAcknowledgementTextGeometry";

type PolylineObstacleOptions = {
  points: readonly ReturnPoint[];
  halfStroke: number;
  kind: "box" | "shape" | "static";
  motions: readonly ReturnMotionKind[];
};

/** Creates stroked segment and SVG miter (or bevel) polyline obstacles. */
export function getReturnPolylinePolygons(
  options: Readonly<PolylineObstacleOptions>,
): ReturnObstacle[] {
  const { points, halfStroke, kind, motions } = options;
  return getStrokeObstaclePolygons({ points, halfStroke }).map((polygon) => {
    return { shape: "polygon", points: polygon, kind, motions };
  });
}
