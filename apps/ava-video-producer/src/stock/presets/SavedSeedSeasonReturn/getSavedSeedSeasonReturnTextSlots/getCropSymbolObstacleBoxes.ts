import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../SavedSeedSeasonReturn.schema";

type Point = Readonly<{ x: number; y: number }>;

const MITER_LIMIT = 4;

function _evalCubic1d(
  p0: number,
  p1: number,
  p2: number,
  p3: number,
  t: number,
): number {
  const inv = 1 - t;
  return (
    inv * inv * inv * p0 +
    3 * inv * inv * t * p1 +
    3 * inv * t * t * p2 +
    t * t * t * p3
  );
}

function _getQuadraticRoots(a: number, b: number, c: number): number[] {
  if (Math.abs(a) < 1e-12) {
    return Math.abs(b) < 1e-12 ? [] : [-c / b];
  }
  const disc = b * b - 4 * a * c;
  if (disc < 0) {
    return [];
  }
  const sqrtDisc = Math.sqrt(disc);
  return [(-b - sqrtDisc) / (2 * a), (-b + sqrtDisc) / (2 * a)];
}

function _getCubicExtrema1d(
  p0: number,
  p1: number,
  p2: number,
  p3: number,
): { min: number; max: number } {
  const roots = _getQuadraticRoots(
    -p0 + 3 * p1 - 3 * p2 + p3,
    2 * (p0 - 2 * p1 + p2),
    p1 - p0,
  );
  const values = [
    p0,
    p3,
    ...roots
      .filter((root) => {
        return root > 0 && root < 1;
      })
      .map((root) => {
        return _evalCubic1d(p0, p1, p2, p3, root);
      }),
  ];
  return { min: Math.min(...values), max: Math.max(...values) };
}

function _getMiterOutset(
  inVec: Point,
  outVec: Point,
  strokeHalf: number,
): number {
  const inLen = Math.hypot(inVec.x, inVec.y);
  const outLen = Math.hypot(outVec.x, outVec.y);
  if (inLen === 0 || outLen === 0) {
    return strokeHalf;
  }
  const sinHalfAngle =
    Math.hypot(
      inVec.x / inLen - outVec.x / outLen,
      inVec.y / inLen - outVec.y / outLen,
    ) / 2;
  if (sinHalfAngle <= 1e-12 || 1 / sinHalfAngle > MITER_LIMIT) {
    return strokeHalf;
  }
  return strokeHalf / sinHalfAngle;
}

function _getSegmentBox(
  start: Point,
  end: Point,
  strokeHalf: number,
): StockObstacleBox {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) {
    return {
      xMin: start.x - strokeHalf,
      xMax: start.x + strokeHalf,
      yMin: start.y - strokeHalf,
      yMax: start.y + strokeHalf,
    };
  }
  const padX = (Math.abs(dy) / length) * strokeHalf;
  const padY = (Math.abs(dx) / length) * strokeHalf;
  return {
    xMin: Math.min(start.x, end.x) - padX,
    xMax: Math.max(start.x, end.x) + padX,
    yMin: Math.min(start.y, end.y) - padY,
    yMax: Math.max(start.y, end.y) + padY,
  };
}

function _getBeanBoxes(strokeHalf: number): StockObstacleBox[] {
  const x1 = _getCubicExtrema1d(422, 402, 402, 414);
  const y1 = _getCubicExtrema1d(82, 80, 102, 100);
  const x2 = _getCubicExtrema1d(414, 430, 414, 422);
  const y2 = _getCubicExtrema1d(100, 98, 89, 82);
  const closeMiter = _getMiterOutset(
    { x: 8, y: -7 },
    { x: -20, y: -2 },
    strokeHalf,
  );
  const cuspMiter = _getMiterOutset(
    { x: 12, y: -2 },
    { x: 16, y: -2 },
    strokeHalf,
  );
  return [
    {
      xMin: Math.min(x1.min, x2.min) - strokeHalf,
      xMax: Math.max(x1.max, x2.max) + strokeHalf,
      yMin: Math.min(y1.min, y2.min) - strokeHalf,
      yMax: Math.max(y1.max, y2.max) + strokeHalf,
    },
    {
      xMin: 422 - closeMiter,
      xMax: 422 + closeMiter,
      yMin: 82 - closeMiter,
      yMax: 82 + closeMiter,
    },
    {
      xMin: 414 - cuspMiter,
      xMax: 414 + cuspMiter,
      yMin: 100 - cuspMiter,
      yMax: 100 + cuspMiter,
    },
  ];
}

/**
 * Computes exact SVG obstacle boxes for the authored bean cubic Bezier or
 * grain line-segment crop symbol at the active stroke half-width.
 */
export function getCropSymbolObstacleBoxes(
  symbol: Input["crop"]["symbol"],
  defaultHalf: number,
): StockObstacleBox[] {
  if (symbol === "bean") {
    return _getBeanBoxes(defaultHalf);
  }
  return [
    _getSegmentBox({ x: 414, y: 80 }, { x: 414, y: 102 }, defaultHalf),
    _getSegmentBox({ x: 414, y: 88 }, { x: 406, y: 82 }, defaultHalf),
    _getSegmentBox({ x: 414, y: 94 }, { x: 422, y: 86 }, defaultHalf),
  ];
}
