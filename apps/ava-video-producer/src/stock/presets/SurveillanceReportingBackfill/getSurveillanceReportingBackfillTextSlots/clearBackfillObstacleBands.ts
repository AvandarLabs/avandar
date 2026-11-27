import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { BackfillMotionKind } from "../SurveillanceReportingBackfillTextGeometry";

/** Obstacles with geometry, sketch kind, and motion tags for backfill. */
export type BackfillObstacle = Readonly<{
  box: StockObstacleBox;
  kind: "box" | "shape" | "static";
  motions: readonly BackfillMotionKind[];
}>;

function _createEdgesFromRect(
  rectangle: Readonly<StockTextRectangle>,
): StockBoundsEdges {
  return {
    left: rectangle.x,
    top: rectangle.y,
    right: rectangle.x + rectangle.width,
    bottom: rectangle.y + rectangle.height,
  };
}

/** Tightens `baseRect` against all backfill obstacle boxes for `bands`. */
export function clearBackfillObstacleBands(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly BackfillObstacle[],
): StockTextRectangle {
  if (bands.length === 0 || obstacles.length === 0) {
    return baseRect;
  }
  const boxes = obstacles.map((obstacle) => {
    return obstacle.box;
  });
  return bands.reduce<StockTextRectangle>((currentRect, band) => {
    return getBoundsClearedOfObstacles({
      bands: [band],
      initial: _createEdgesFromRect(currentRect),
      obstacles: boxes,
    });
  }, baseRect);
}

/** Checks whether `categoryRect` hits a tightened edge of `allRect`. */
export function doesBackfillCategoryContribute(
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  categoryRect: Readonly<StockTextRectangle>,
): boolean {
  const baseEdges = _createEdgesFromRect(baseRect);
  const allEdges = _createEdgesFromRect(allRect);
  const categoryEdges = _createEdgesFromRect(categoryRect);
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
export function doesBackfillMotionStrictlyTighten(
  withoutMotionRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
): boolean {
  const withoutEdges = _createEdgesFromRect(withoutMotionRect);
  const allEdges = _createEdgesFromRect(allRect);
  return (
    allEdges.left > withoutEdges.left + 1e-6 ||
    allEdges.top > withoutEdges.top + 1e-6 ||
    allEdges.right < withoutEdges.right - 1e-6 ||
    allEdges.bottom < withoutEdges.bottom - 1e-6
  );
}
