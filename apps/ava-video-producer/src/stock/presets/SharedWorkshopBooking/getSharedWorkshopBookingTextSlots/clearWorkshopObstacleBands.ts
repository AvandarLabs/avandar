import { clearDualAxisObstacleBands } from "../../../primitives/clearDualAxisObstacleBands";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { WorkshopMotionKind } from "../SharedWorkshopBookingTextGeometry";

/** A 2D point in Shared Workshop Booking viewBox coordinates. */
export type WorkshopPoint = Readonly<{ x: number; y: number }>;

type WorkshopObstacleMeta = Readonly<{
  kind: "box" | "shape" | "static";
  motions: readonly WorkshopMotionKind[];
}>;

type WorkshopCircleShape = Readonly<{
  shape: "circle";
  centerX: number;
  centerY: number;
  radius: number;
}>;

/** Obstacles with exact geometry, sketch kind, and motion tags. */
export type WorkshopObstacle = WorkshopObstacleMeta &
  (
    | Readonly<{ shape: "box"; box: StockObstacleBox }>
    | Readonly<{ shape: "polygon"; points: readonly WorkshopPoint[] }>
    | WorkshopCircleShape
  );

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

function _appendWorkshopMotion(
  motions: readonly WorkshopMotionKind[],
  motionKind: WorkshopMotionKind,
): readonly WorkshopMotionKind[] {
  return motions.some((existing) => {
    return existing === motionKind;
  })
    ? motions
    : [...motions, motionKind];
}

/** Shifts obstacles by `(-deltaX, -deltaY)` into a moving slot's frame. */
export function shiftWorkshopObstacles(
  obstacles: readonly WorkshopObstacle[],
  deltaX: number,
  deltaY: number,
  relativeMotion?: WorkshopMotionKind,
): WorkshopObstacle[] {
  const hasRelativeShift =
    relativeMotion !== undefined &&
    (Math.abs(deltaX) > 1e-9 || Math.abs(deltaY) > 1e-9);
  return obstacles.map((obstacle) => {
    const motions = hasRelativeShift
      ? _appendWorkshopMotion(obstacle.motions, relativeMotion)
      : obstacle.motions;
    if (obstacle.shape === "box") {
      return {
        ...obstacle,
        motions,
        box: {
          xMin: obstacle.box.xMin - deltaX,
          xMax: obstacle.box.xMax - deltaX,
          yMin: obstacle.box.yMin - deltaY,
          yMax: obstacle.box.yMax - deltaY,
        },
      };
    }
    if (obstacle.shape === "polygon") {
      return {
        ...obstacle,
        motions,
        points: obstacle.points.map((point) => {
          return { x: point.x - deltaX, y: point.y - deltaY };
        }),
      };
    }
    return {
      ...obstacle,
      motions,
      centerX: obstacle.centerX - deltaX,
      centerY: obstacle.centerY - deltaY,
    };
  });
}

/** Tightens `baseRect` against dual-axis boxes, polygons, and circles. */
export function clearWorkshopObstacleBands(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly WorkshopObstacle[],
): StockTextRectangle {
  return clearDualAxisObstacleBands({
    bands,
    baseRectangle: baseRect,
    obstacles,
  });
}

/** Checks whether `categoryRect` hits a tightened edge of `allRect`. */
export function doesWorkshopCategoryContribute(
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
export function doesWorkshopMotionStrictlyTighten(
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
