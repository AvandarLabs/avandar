import { getStrokeObstacleBoxes } from "../../../primitives/getStrokeObstacleBoxes";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { CarbonPoint } from "../CarbonStorageAccountingTextGeometry";

/** Returns butt-cap and SVG miter/bevel obstacle boxes for an open polyline. */
export function getCarbonPolylineObstacleBoxes(
  points: readonly CarbonPoint[],
  halfStroke: number,
): StockObstacleBox[] {
  return getStrokeObstacleBoxes({
    points,
    halfStroke,
    minimumLength: 1e-9,
  });
}
