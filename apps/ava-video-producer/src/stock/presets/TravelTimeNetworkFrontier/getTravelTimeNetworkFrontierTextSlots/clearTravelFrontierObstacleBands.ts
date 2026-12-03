import { clearDualAxisObstacleBands } from "../../../primitives/clearDualAxisObstacleBands";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { TravelFrontierMotionKind } from "../TravelTimeNetworkFrontierTextGeometry";

/** A 2D point in Travel Time Network Frontier viewBox coordinates. */
export type TravelPoint = Readonly<{ x: number; y: number }>;

type TravelObstacleMeta = Readonly<{
  kind: "shape" | "static";
  motions: readonly TravelFrontierMotionKind[];
}>;

type TravelBoxObstacle = TravelObstacleMeta &
  Readonly<{ shape: "box"; box: StockObstacleBox }>;

type TravelPolygonObstacle = TravelObstacleMeta &
  Readonly<{ shape: "polygon"; points: readonly TravelPoint[] }>;

type TravelCircleFields = {
  shape: "circle";
  centerX: number;
  centerY: number;
  radius: number;
};

type TravelCircleObstacle = TravelObstacleMeta & Readonly<TravelCircleFields>;

/** Exact box, polygon, or circle obstacle for network frontier scenes. */
export type TravelFrontierObstacle =
  | TravelBoxObstacle
  | TravelPolygonObstacle
  | TravelCircleObstacle;

function _createEdgesFromRectangle(
  rectangle: Readonly<StockTextRectangle>,
): StockBoundsEdges {
  return {
    left: rectangle.x,
    top: rectangle.y,
    right: rectangle.x + rectangle.width,
    bottom: rectangle.y + rectangle.height,
  };
}

/** Tightens `baseRect` against dual-axis boxes, polygons, and circles. */
export function clearTravelFrontierObstacleBands(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly TravelFrontierObstacle[],
): StockTextRectangle {
  return clearDualAxisObstacleBands({
    bands,
    baseRectangle: baseRect,
    obstacles,
  });
}

/** Checks whether `categoryRect` hits a tightened edge of `allRect`. */
export function doesTravelFrontierCategoryContribute(
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  categoryRect: Readonly<StockTextRectangle>,
): boolean {
  const baseEdges = _createEdgesFromRectangle(baseRect);
  const allEdges = _createEdgesFromRectangle(allRect);
  const categoryEdges = _createEdgesFromRectangle(categoryRect);
  return (
    (allEdges.left > baseEdges.left + 1e-6 &&
      Math.abs(categoryEdges.left - allEdges.left) < 1e-6) ||
    (allEdges.top > baseEdges.top + 1e-6 &&
      Math.abs(categoryEdges.top - allEdges.top) < 1e-6) ||
    (allEdges.right < baseEdges.right - 1e-6 &&
      Math.abs(categoryEdges.right - allEdges.right) < 1e-6) ||
    (allEdges.bottom < baseEdges.bottom - 1e-6 &&
      Math.abs(categoryEdges.bottom - allEdges.bottom) < 1e-6)
  );
}

/** Checks whether motion obstacles strictly tighten any edge beyond static. */
export function doesTravelFrontierMotionStrictlyTighten(
  withoutMotionRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
): boolean {
  const withoutEdges = _createEdgesFromRectangle(withoutMotionRect);
  const allEdges = _createEdgesFromRectangle(allRect);
  return (
    allEdges.left > withoutEdges.left + 1e-6 ||
    allEdges.top > withoutEdges.top + 1e-6 ||
    allEdges.right < withoutEdges.right - 1e-6 ||
    allEdges.bottom < withoutEdges.bottom - 1e-6
  );
}
