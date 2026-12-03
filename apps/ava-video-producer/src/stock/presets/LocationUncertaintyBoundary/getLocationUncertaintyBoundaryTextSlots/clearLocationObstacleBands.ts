import {
  clearDualAxisObstacleBands,
  type DualAxisObstacle,
} from "../../../primitives/clearDualAxisObstacleBands";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { LocationObstacle } from "./getLocationObstacleBoxes";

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

function _mapLocationObstacleToDualAxis(
  obstacle: Readonly<LocationObstacle>,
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

/** Checks whether `categoryRect` hits a tightened edge of `allRect`. */
export function doesCategoryContributeToEdge(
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

/** Tightens `baseRect` against dual-axis clipped boxes, polygons, and discs. */
export function clearLocationObstacleBands(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly LocationObstacle[],
): StockTextRectangle {
  return clearDualAxisObstacleBands({
    bands,
    baseRectangle: baseRect,
    obstacles: obstacles.map(_mapLocationObstacleToDualAxis),
  });
}

/** Extracts the numeric district index from a district slot id, if any. */
export function getDistrictIndexFromSlotId(slotId: string): number | undefined {
  const match = slotId.match(/^districts\.(\d+)\.(index|label)$/);
  return match ? Number(match[1]) : undefined;
}

/** Extracts the numeric row index from an assignment slot id, if any. */
export function getAssignmentRowIndexFromSlotId(
  slotId: string,
): number | undefined {
  const match = slotId.match(/^assignments\.(\d+)\.(rowIndex|label|district)$/);
  return match ? Number(match[1]) : undefined;
}

/** Returns `true` when `slot` carries visible non-whitespace text. */
export function hasVisibleLocationText(slot: Readonly<TextSlot>): boolean {
  return slot.policy !== "single-line" && slot.text.trim().length > 0;
}

/** Creates a plain obstacle box from one painted slot when non-empty. */
export function makePlainLocationTextObstacleFromPaint(
  options: Readonly<{
    paint: Readonly<StockObstacleBox> | undefined;
    motion?: "reveal";
  }>,
): LocationObstacle[] {
  const { paint, motion } = options;
  return paint
    ? [
        {
          shape: "box",
          box: {
            xMin: paint.xMin,
            xMax: paint.xMax,
            yMin: paint.yMin,
            yMax: paint.yMax,
          },
          kind: "plain",
          motion,
        },
      ]
    : [];
}

/** Shifts obstacle primitives vertically by `offsetY` for moving frames. */
export function shiftLocationObstaclesY(
  obstacles: readonly LocationObstacle[],
  offsetY: number,
): LocationObstacle[] {
  if (offsetY === 0) {
    return [...obstacles];
  }
  return obstacles.map((obstacle) => {
    if (obstacle.shape === "box") {
      const { xMin, xMax, yMin, yMax } = obstacle.box;
      return {
        ...obstacle,
        box: { xMin, xMax, yMin: yMin + offsetY, yMax: yMax + offsetY },
      };
    }
    if (obstacle.shape === "circle") {
      return { ...obstacle, cy: obstacle.cy + offsetY };
    }
    return {
      ...obstacle,
      points: obstacle.points.map((point) => {
        return { x: point.x, y: point.y + offsetY };
      }),
    };
  });
}
