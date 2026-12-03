import { clearDualAxisObstacleBands } from "../../../primitives/clearDualAxisObstacleBands";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { ReunionMotionKind } from "../VoluntaryFamilyReunionTextGeometry";

/** A 2D point in Voluntary Family Reunion viewBox coordinates. */
export type ReunionPoint = Readonly<{ x: number; y: number }>;

type ReunionObstacleMeta = Readonly<{
  kind: "box" | "shape" | "static";
  motions: readonly ReunionMotionKind[];
}>;

type ReunionBoxObstacle = ReunionObstacleMeta &
  Readonly<{ shape: "box"; box: StockObstacleBox }>;

type ReunionPolygonObstacle = ReunionObstacleMeta &
  Readonly<{ shape: "polygon"; points: readonly ReunionPoint[] }>;

type ReunionCircleFields = {
  shape: "circle";
  centerX: number;
  centerY: number;
  radius: number;
};

type ReunionCircleObstacle = ReunionObstacleMeta &
  Readonly<ReunionCircleFields>;

/** Exact box, polygon, or circle obstacle for voluntary reunion scenes. */
export type ReunionObstacle =
  | ReunionBoxObstacle
  | ReunionPolygonObstacle
  | ReunionCircleObstacle;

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

/** Shifts a reunion obstacle horizontally by `-shiftX` and attaches motions. */
export function shiftReunionObstacleX(
  obstacle: Readonly<ReunionObstacle>,
  shiftX: number,
  extraMotions: readonly ReunionMotionKind[],
): ReunionObstacle {
  const motions =
    extraMotions.length === 0
      ? obstacle.motions
      : [...new Set([...obstacle.motions, ...extraMotions])];
  if (obstacle.shape === "box") {
    return {
      ...obstacle,
      box: {
        xMin: obstacle.box.xMin - shiftX,
        xMax: obstacle.box.xMax - shiftX,
        yMin: obstacle.box.yMin,
        yMax: obstacle.box.yMax,
      },
      motions,
    };
  }
  if (obstacle.shape === "circle") {
    return { ...obstacle, centerX: obstacle.centerX - shiftX, motions };
  }
  return {
    ...obstacle,
    points: obstacle.points.map((point) => {
      return { x: point.x - shiftX, y: point.y };
    }),
    motions,
  };
}

/** Tightens `baseRect` against dual-axis boxes, polygons, and circles. */
export function clearReunionObstacleBands(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly ReunionObstacle[],
): StockTextRectangle {
  return clearDualAxisObstacleBands({
    bands,
    baseRectangle: baseRect,
    obstacles,
  });
}

/** Checks whether `categoryRect` hits a tightened edge of `allRect`. */
export function doesReunionCategoryContribute(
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
export function doesReunionMotionStrictlyTighten(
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
