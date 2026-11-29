import { getStrokeObstaclePolygons } from "../../../primitives/getStrokeObstacleBoxes";
import type { WorkshopMotionKind } from "../SharedWorkshopBookingTextGeometry";
import type {
  WorkshopObstacle,
  WorkshopPoint,
} from "./clearWorkshopObstacleBands";

type PolylineObstacleOptions = {
  points: readonly WorkshopPoint[];
  halfStroke: number;
  kind: "box" | "shape" | "static";
  motions: readonly WorkshopMotionKind[];
};

/** Creates stroked segment and SVG miter (or bevel) polyline obstacles. */
export function getWorkshopPolylinePolygons(
  options: Readonly<PolylineObstacleOptions>,
): WorkshopObstacle[] {
  const { points, halfStroke, kind, motions } = options;
  return getStrokeObstaclePolygons({ points, halfStroke }).map((polygon) => {
    return { shape: "polygon", points: polygon, kind, motions };
  });
}
