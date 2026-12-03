import { clearDualAxisObstacleBands } from "../../../primitives/clearDualAxisObstacleBands";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { StormwaterMotionKind } from "../StormwaterStorageSpillTextGeometry";

/** A 2D point in Stormwater Storage Spill viewBox coordinates. */
export type StormwaterPoint = Readonly<{ x: number; y: number }>;

type StormwaterObstacleMeta = Readonly<{
  kind: "shape" | "static";
  motions: readonly StormwaterMotionKind[];
  ownerSlotId?: string;
}>;

type StormwaterBoxObstacle = StormwaterObstacleMeta &
  Readonly<{ shape: "box"; box: StockObstacleBox }>;

type StormwaterPolygonObstacle = StormwaterObstacleMeta &
  Readonly<{ shape: "polygon"; points: readonly StormwaterPoint[] }>;

type StormwaterCircleShape = Readonly<{
  shape: "circle";
  centerX: number;
  centerY: number;
  radius: number;
}>;

type StormwaterCircleObstacle = StormwaterObstacleMeta & StormwaterCircleShape;

/** Obstacles with exact geometry, sketch kind, and motion tags. */
export type StormwaterObstacle =
  | StormwaterBoxObstacle
  | StormwaterPolygonObstacle
  | StormwaterCircleObstacle;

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
export function clearStormwaterObstacleBands(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly StormwaterObstacle[],
): StockTextRectangle {
  return clearDualAxisObstacleBands({
    bands,
    baseRectangle: baseRect,
    obstacles,
  });
}

/** Checks whether `categoryRect` hits a tightened edge of `allRect`. */
export function doesStormwaterCategoryContribute(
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
export function doesStormwaterMotionStrictlyTighten(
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
