import { clearDualAxisObstacleBands } from "../../../primitives/clearDualAxisObstacleBands";
import { getStrokeSegmentQuad } from "../../../primitives/getStrokeObstacleBoxes";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { SessionMotionKind } from "../VaccinationSessionBalanceTextGeometry";

/** A 2D point in Vaccination Session Balance viewBox coordinates. */
export type SessionPoint = Readonly<{ x: number; y: number }>;

type SessionObstacleMeta = Readonly<{
  kind: "box" | "shape" | "static";
  motions: readonly SessionMotionKind[];
}>;

type SessionBoxObstacle = SessionObstacleMeta &
  Readonly<{ shape: "box"; box: StockObstacleBox }>;

type SessionPolygonObstacle = SessionObstacleMeta &
  Readonly<{ shape: "polygon"; points: readonly SessionPoint[] }>;

/** Exact box or polygon obstacle for vaccination session scenes. */
export type SessionObstacle = SessionBoxObstacle | SessionPolygonObstacle;

type SegmentObstacleOptions = {
  start: SessionPoint;
  end: SessionPoint;
  halfStroke: number;
  kind: "box" | "shape" | "static";
  motions: readonly SessionMotionKind[];
};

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

/** Creates an exact butt-capped stroked segment polygon obstacle. */
export function createSessionSegmentObstacle(
  options: Readonly<SegmentObstacleOptions>,
): SessionObstacle[] {
  const { start, end, halfStroke, kind, motions } = options;
  const points = getStrokeSegmentQuad({
    startPoint: start,
    endPoint: end,
    halfStroke,
  });
  return points ? [{ shape: "polygon", points, kind, motions }] : [];
}

/** Tightens `baseRect` against dual-axis boxes and polygons. */
export function clearSessionObstacleBands(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly SessionObstacle[],
): StockTextRectangle {
  return clearDualAxisObstacleBands({
    bands,
    baseRectangle: baseRect,
    obstacles,
  });
}

/** Checks whether `categoryRect` hits a tightened edge of `allRect`. */
export function doesSessionCategoryContribute(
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
export function doesSessionMotionStrictlyTighten(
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
