import {
  clearDualAxisObstacleBands,
  type DualAxisObstacle,
} from "../../../primitives/clearDualAxisObstacleBands";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { BallotMotionKind } from "../ResidentBudgetBallotsTextGeometry";

/** A 2D point in Resident Budget Ballots viewBox coordinates. */
export type BallotPoint = Readonly<{ x: number; y: number }>;

type BallotBoxObstacle = Readonly<{
  shape: "box";
  box: StockObstacleBox;
  kind: "box" | "shape" | "static";
  motions: readonly BallotMotionKind[];
}>;

type BallotPolygonObstacle = Readonly<{
  shape: "polygon";
  points: readonly BallotPoint[];
  kind: "box" | "shape" | "static";
  motions: readonly BallotMotionKind[];
}>;

type BallotCircleObstacle = Readonly<{
  shape: "circle";
  cx: number;
  cy: number;
  radius: number;
  kind: "box" | "shape" | "static";
  motions: readonly BallotMotionKind[];
}>;

/** Obstacles with exact geometry, sketch kind, and motion tags. */
export type BallotObstacle =
  | BallotBoxObstacle
  | BallotPolygonObstacle
  | BallotCircleObstacle;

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
  obstacle: Readonly<BallotObstacle>,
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

/** Tightens `baseRect` against dual-axis boxes, polygons, and circles. */
export function clearBallotObstacleBands(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly BallotObstacle[],
): StockTextRectangle {
  return clearDualAxisObstacleBands({
    bands,
    baseRectangle: baseRect,
    obstacles: obstacles.map(_mapObstacleToDualAxis),
  });
}

/** Checks whether `categoryRect` hits a tightened edge of `allRect`. */
export function doesBallotCategoryContribute(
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
export function doesBallotMotionStrictlyTighten(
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

/** Shifts one obstacle vertically by `-deltaY` into display group coords. */
export function shiftBallotObstacleY(
  obstacle: Readonly<BallotObstacle>,
  deltaY: number,
): BallotObstacle {
  if (obstacle.shape === "box") {
    return {
      ...obstacle,
      box: {
        ...obstacle.box,
        yMin: obstacle.box.yMin - deltaY,
        yMax: obstacle.box.yMax - deltaY,
      },
    };
  }
  if (obstacle.shape === "polygon") {
    return {
      ...obstacle,
      points: obstacle.points.map((point) => {
        return { x: point.x, y: point.y - deltaY };
      }),
    };
  }
  return { ...obstacle, cy: obstacle.cy - deltaY };
}
