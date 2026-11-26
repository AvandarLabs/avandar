import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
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

function _clipPolygonHalfPlane(
  polygon: readonly BallotPoint[],
  signedDistance: (point: BallotPoint) => number,
): BallotPoint[] {
  if (polygon.length === 0) {
    return [];
  }
  return polygon.flatMap((current, index) => {
    const prior = polygon[(index - 1 + polygon.length) % polygon.length];
    const currentDist = signedDistance(current);
    const priorDist = signedDistance(prior);
    const currentInside = currentDist >= -1e-9;
    const priorInside = priorDist >= -1e-9;
    const denominator = priorDist - currentDist;
    const intersection =
      currentInside !== priorInside && Math.abs(denominator) > 1e-12
        ? {
            x: prior.x + (priorDist / denominator) * (current.x - prior.x),
            y: prior.y + (priorDist / denominator) * (current.y - prior.y),
          }
        : undefined;
    return [
      ...(intersection ? [intersection] : []),
      ...(currentInside ? [current] : []),
    ];
  });
}

function _getStripBox(
  strip: readonly BallotPoint[],
  axis: "vertical" | "horizontal",
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  if (strip.length === 0) {
    return [];
  }
  if (axis === "vertical") {
    const ys = strip.map((point) => {
      return point.y;
    });
    return [
      {
        xMin: band.xMin,
        xMax: band.xMax,
        yMin: Math.min(...ys),
        yMax: Math.max(...ys),
      },
    ];
  }
  const xs = strip.map((point) => {
    return point.x;
  });
  return [
    {
      xMin: Math.min(...xs),
      xMax: Math.max(...xs),
      yMin: band.yMin,
      yMax: band.yMax,
    },
  ];
}

function _slicePolygonForBand(
  points: readonly BallotPoint[],
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  const xs = points.map((point) => {
    return point.x;
  });
  const ys = points.map((point) => {
    return point.y;
  });
  const overlapsX = Math.max(...xs) > band.xMin && Math.min(...xs) < band.xMax;
  const overlapsY = Math.max(...ys) > band.yMin && Math.min(...ys) < band.yMax;
  const verticalStrip = overlapsX
    ? _clipPolygonHalfPlane(
        _clipPolygonHalfPlane(points, (point) => {
          return point.x - band.xMin;
        }),
        (point) => {
          return band.xMax - point.x;
        },
      )
    : [];
  const horizontalStrip = overlapsY
    ? _clipPolygonHalfPlane(
        _clipPolygonHalfPlane(points, (point) => {
          return point.y - band.yMin;
        }),
        (point) => {
          return band.yMax - point.y;
        },
      )
    : [];
  return [
    ..._getStripBox(verticalStrip, "vertical", band),
    ..._getStripBox(horizontalStrip, "horizontal", band),
  ];
}

function _sliceCircleForBand(
  cx: number,
  cy: number,
  radius: number,
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  const nearestX = Math.max(band.xMin, Math.min(cx, band.xMax));
  const nearestY = Math.max(band.yMin, Math.min(cy, band.yMax));
  const boxes: StockObstacleBox[] = [];
  if (Math.abs(cx - nearestX) < radius) {
    const halfSpanY = Math.sqrt(
      Math.max(0, radius ** 2 - (cx - nearestX) ** 2),
    );
    boxes.push({
      xMin: band.xMin,
      xMax: band.xMax,
      yMin: cy - halfSpanY,
      yMax: cy + halfSpanY,
    });
  }
  if (Math.abs(cy - nearestY) < radius) {
    const halfSpanX = Math.sqrt(
      Math.max(0, radius ** 2 - (cy - nearestY) ** 2),
    );
    boxes.push({
      xMin: cx - halfSpanX,
      xMax: cx + halfSpanX,
      yMin: band.yMin,
      yMax: band.yMax,
    });
  }
  return boxes;
}

/** Tightens `baseRect` against dual-axis boxes, polygons, and circles. */
export function clearBallotObstacleBands(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly BallotObstacle[],
): StockTextRectangle {
  if (bands.length === 0 || obstacles.length === 0) {
    return baseRect;
  }
  return bands.reduce<StockTextRectangle>((currentRect, band) => {
    const slicedBoxes = obstacles.flatMap((obstacle) => {
      return obstacle.shape === "box"
        ? [obstacle.box]
        : obstacle.shape === "polygon"
          ? _slicePolygonForBand(obstacle.points, band)
          : _sliceCircleForBand(
              obstacle.cx,
              obstacle.cy,
              obstacle.radius,
              band,
            );
    });
    return getBoundsClearedOfObstacles({
      bands: [band],
      initial: _createEdgesFromRect(currentRect),
      obstacles: slicedBoxes,
    });
  }, baseRect);
}

/** Checks whether `categoryRect` hits a tightened edge of `allRect`. */
export function doesBallotCategoryContribute(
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
export function doesBallotMotionStrictlyTighten(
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
