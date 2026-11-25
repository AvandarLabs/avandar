import type { StockTextRectangle } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { StockSlotLineBox } from "./getStockSlotLineBounds";

/** Axis-aligned 2D bounding box in authored viewBox coordinates. */
export type StockObstacleBox = Readonly<{
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}>;

/** Four directional edges of an available stock text rectangle. */
export type StockBoundsEdges = Readonly<{
  left: number;
  top: number;
  right: number;
  bottom: number;
}>;

type ClearedBoundsOptions = {
  bands: readonly StockSlotLineBox[];
  initial: Readonly<StockBoundsEdges>;
  obstacles: readonly StockObstacleBox[];
};

function _doIntervalsOverlap(
  firstMin: number,
  firstMax: number,
  secondMin: number,
  secondMax: number,
): boolean {
  return firstMin < secondMax && secondMin < firstMax;
}

function _applyOverlappingObstacle(
  edges: StockBoundsEdges,
  band: Readonly<StockSlotLineBox>,
  obstacle: Readonly<StockObstacleBox>,
): StockBoundsEdges {
  const straddlesVertically =
    obstacle.yMin <= band.yMin && obstacle.yMax >= band.yMax;
  if (straddlesVertically && obstacle.xMin > band.xMin) {
    return { ...edges, right: Math.min(edges.right, obstacle.xMin) };
  }
  if (straddlesVertically && obstacle.xMax < band.xMax) {
    return { ...edges, left: Math.max(edges.left, obstacle.xMax) };
  }
  return obstacle.yMin <= band.yMin
    ? { ...edges, top: Math.max(edges.top, obstacle.yMax) }
    : { ...edges, bottom: Math.min(edges.bottom, obstacle.yMin) };
}

function _applyOneObstacle(
  edges: StockBoundsEdges,
  band: Readonly<StockSlotLineBox>,
  obstacle: Readonly<StockObstacleBox>,
): StockBoundsEdges {
  const overlapX = _doIntervalsOverlap(
    band.xMin,
    band.xMax,
    obstacle.xMin,
    obstacle.xMax,
  );
  const overlapY = _doIntervalsOverlap(
    band.yMin,
    band.yMax,
    obstacle.yMin,
    obstacle.yMax,
  );
  if (overlapX && overlapY) {
    return _applyOverlappingObstacle(edges, band, obstacle);
  }
  if (overlapX) {
    return obstacle.yMax <= band.yMin
      ? { ...edges, top: Math.max(edges.top, obstacle.yMax) }
      : { ...edges, bottom: Math.min(edges.bottom, obstacle.yMin) };
  }
  if (overlapY) {
    return obstacle.xMax <= band.xMin
      ? { ...edges, left: Math.max(edges.left, obstacle.xMax) }
      : { ...edges, right: Math.min(edges.right, obstacle.xMin) };
  }
  return edges;
}

function _createRectangleFromEdges(
  edges: Readonly<StockBoundsEdges>,
): StockTextRectangle {
  return {
    x: edges.left,
    y: edges.top,
    width: Math.max(0.01, edges.right - edges.left),
    height: Math.max(0.01, edges.bottom - edges.top),
  };
}

/**
 * Tightens an initial text rectangle against 2D obstacle boxes using per-line
 * stroked text bands, clamped to a `0.01` px minimum span on each axis.
 *
 * Multi-line wraps collapse into a single union rectangle, so obstacles inside
 * an L-shaped wrap cutout are treated conservatively without false negatives.
 * Use it in stock text slot producers that verify 2D ink clearance against
 * nearby lines, cards, badges, or animated shapes.
 */
export function getBoundsClearedOfObstacles(
  options: Readonly<ClearedBoundsOptions>,
): StockTextRectangle {
  const { bands, initial, obstacles } = options;
  if (bands.length === 0 || obstacles.length === 0) {
    return _createRectangleFromEdges(initial);
  }
  const tightened = bands.reduce<StockBoundsEdges>((current, band) => {
    return obstacles.reduce<StockBoundsEdges>((edges, obstacle) => {
      return _applyOneObstacle(edges, band, obstacle);
    }, current);
  }, initial);
  return _createRectangleFromEdges(tightened);
}
