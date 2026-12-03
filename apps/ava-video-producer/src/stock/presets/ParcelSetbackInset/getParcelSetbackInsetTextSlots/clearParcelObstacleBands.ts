import { clearDualAxisObstacleBands } from "../../../primitives/clearDualAxisObstacleBands";
import { getStrokeSegmentQuad } from "../../../primitives/getStrokeObstacleBoxes";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockBoundsEdges } from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type {
  ParcelObstacle,
  ParcelPoint,
} from "../ParcelSetbackInsetTextGeometry";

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

/** Creates a butt-capped convex quad for a stroked leader segment. */
export function createParcelSegmentQuad(
  start: Readonly<ParcelPoint>,
  end: Readonly<ParcelPoint>,
  halfWidth: number,
): readonly ParcelPoint[] {
  return (
    getStrokeSegmentQuad({
      startPoint: start,
      endPoint: end,
      halfStroke: halfWidth,
    }) ?? []
  );
}

/** Tightens `baseRect` against dual-axis clipped boxes and stroked polygons. */
export function clearParcelObstacleBands(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly ParcelObstacle[],
): StockTextRectangle {
  return clearDualAxisObstacleBands({
    bands,
    baseRectangle: baseRect,
    obstacles,
  });
}

/** Checks whether `categoryRect` hits a tightened edge of `allRect`. */
export function doesParcelCategoryContribute(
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

/**
 * Checks whether `allRect` is strictly tighter on any edge than
 * `withoutMotionRect`, preventing static-edge ties from triggering motion
 * diagnostics.
 */
export function doesParcelMotionStrictlyTighten(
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
