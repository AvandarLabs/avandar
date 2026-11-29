import {
  getStrokeMiterJoinBox,
  getStrokeSegmentBox,
  type StrokePoint,
} from "../../../primitives/getStrokeObstacleBoxes";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";

type TuplePoint2D = readonly [number, number];

const EDGE_FILTER_DILATE = 2;

/**
 * Returns butt-cap edge and 4-vertex SVG miter / 3-vertex bevel corner boxes
 * for a projected catchment footprint polygon, plus `EdgeFilter` 2px dilation.
 */
export function getCatchmentPolygonStrokeBoxes(
  polygon: readonly TuplePoint2D[],
  halfStroke: number,
): StockObstacleBox[] {
  const projected: StrokePoint[] = polygon.map(([x, y]) => {
    return { x: 70 + x * 4.8, y: 160 + y * 2.8 };
  });
  const count = projected.length;
  return projected.flatMap((vertexPoint, index) => {
    const previousPoint = projected[(index + count - 1) % count];
    const nextPoint = projected[(index + 1) % count];
    const miterBox = getStrokeMiterJoinBox({
      previousPoint,
      vertexPoint,
      nextPoint,
      halfStroke,
    });
    return [
      getStrokeSegmentBox({
        startPoint: vertexPoint,
        endPoint: nextPoint,
        halfStroke,
        minimumLength: 1e-9,
      }),
      ...(miterBox ? [miterBox] : []),
      {
        xMin: vertexPoint.x - EDGE_FILTER_DILATE,
        xMax: vertexPoint.x + EDGE_FILTER_DILATE,
        yMin: vertexPoint.y - EDGE_FILTER_DILATE,
        yMax: vertexPoint.y + EDGE_FILTER_DILATE,
      },
    ];
  });
}
