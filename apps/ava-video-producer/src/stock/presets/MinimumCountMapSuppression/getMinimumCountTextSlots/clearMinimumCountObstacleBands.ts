import {
  clearDualAxisObstacleBands,
  type DualAxisObstacle,
} from "../../../primitives/clearDualAxisObstacleBands";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockBoundsEdges } from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { MinimumCountObstacle } from "../MinimumCountMapSuppressionTextGeometry";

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
  obstacle: Readonly<MinimumCountObstacle>,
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
export function clearMinimumCountObstacleBands(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly MinimumCountObstacle[],
): StockTextRectangle {
  return clearDualAxisObstacleBands({
    bands,
    baseRectangle: baseRect,
    obstacles: obstacles.map(_mapObstacleToDualAxis),
  });
}

/** Checks whether `categoryRect` hits a tightened edge of `allRect`. */
export function doesMinimumCountCategoryContribute(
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

/** Shifts obstacle primitives by `(offsetX, offsetY)` for moving poses. */
export function shiftMinimumCountObstacles(
  obstacles: readonly MinimumCountObstacle[],
  offsetX: number,
  offsetY: number,
): MinimumCountObstacle[] {
  if (offsetX === 0 && offsetY === 0) {
    return [...obstacles];
  }
  return obstacles.map((obstacle) => {
    if (obstacle.shape === "box") {
      const { xMin, xMax, yMin, yMax } = obstacle.box;
      return {
        ...obstacle,
        box: {
          xMin: xMin + offsetX,
          xMax: xMax + offsetX,
          yMin: yMin + offsetY,
          yMax: yMax + offsetY,
        },
      };
    }
    if (obstacle.shape === "circle") {
      return {
        ...obstacle,
        cx: obstacle.cx + offsetX,
        cy: obstacle.cy + offsetY,
      };
    }
    return {
      ...obstacle,
      points: obstacle.points.map((point) => {
        return { x: point.x + offsetX, y: point.y + offsetY };
      }),
    };
  });
}
