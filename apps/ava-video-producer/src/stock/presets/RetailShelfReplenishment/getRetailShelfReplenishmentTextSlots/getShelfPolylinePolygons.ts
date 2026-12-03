import { getStrokeObstaclePolygons } from "../../../primitives/getStrokeObstacleBoxes";
import type {
  ShelfMotionKind,
  ShelfObstacle,
  ShelfPoint,
} from "../RetailShelfReplenishmentTextGeometry";

type PolylineObstacleOptions = {
  points: readonly ShelfPoint[];
  halfStroke: number;
  kind: "box" | "shape" | "static";
  motions: readonly ShelfMotionKind[];
  roundCaps?: boolean;
};

function _createRoundCapObstacles(
  points: readonly ShelfPoint[],
  halfStroke: number,
  kind: "box" | "shape" | "static",
  motions: readonly ShelfMotionKind[],
): ShelfObstacle[] {
  const firstPoint = points[0];
  const lastPoint = points[points.length - 1];
  return [
    {
      shape: "circle",
      cx: firstPoint.x,
      cy: firstPoint.y,
      radius: halfStroke,
      kind,
      motions,
    },
    {
      shape: "circle",
      cx: lastPoint.x,
      cy: lastPoint.y,
      radius: halfStroke,
      kind,
      motions,
    },
  ];
}

/** Creates stroked segment and SVG miter (or bevel) polyline obstacles. */
export function getShelfPolylinePolygons(
  options: Readonly<PolylineObstacleOptions>,
): ShelfObstacle[] {
  const { points, halfStroke, kind, motions, roundCaps = false } = options;
  if (points.length < 2) {
    return [];
  }
  const polygons: ShelfObstacle[] = getStrokeObstaclePolygons({
    points,
    halfStroke,
  }).map((polygon) => {
    return { shape: "polygon", points: polygon, kind, motions };
  });
  return roundCaps
    ? [
        ...polygons,
        ..._createRoundCapObstacles(points, halfStroke, kind, motions),
      ]
    : polygons;
}
