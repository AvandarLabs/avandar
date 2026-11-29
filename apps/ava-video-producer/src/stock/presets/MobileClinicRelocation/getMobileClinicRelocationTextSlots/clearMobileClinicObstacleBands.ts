import {
  clearDualAxisObstacleBands,
  type DualAxisObstacle,
} from "../../../primitives/clearDualAxisObstacleBands";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockBoundsEdges } from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { MobileClinicObstacle } from "../MobileClinicRelocationTextGeometry";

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

function _mapObstacleToDualAxis(
  obstacle: Readonly<MobileClinicObstacle>,
): DualAxisObstacle {
  if (obstacle.shape === "circle") {
    return {
      shape: "circle",
      centerX: obstacle.cx,
      centerY: obstacle.cy,
      radius: obstacle.radius,
    };
  }
  return obstacle;
}

/** Tightens `baseRect` against dual-axis clipped boxes, polygons, and discs. */
export function clearMobileClinicObstacleBands(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly MobileClinicObstacle[],
): StockTextRectangle {
  return clearDualAxisObstacleBands({
    bands,
    baseRectangle: baseRect,
    obstacles: obstacles.map(_mapObstacleToDualAxis),
  });
}

/** Checks whether `categoryRect` hits a tightened edge of `allRect`. */
export function doesMobileClinicCategoryContribute(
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
