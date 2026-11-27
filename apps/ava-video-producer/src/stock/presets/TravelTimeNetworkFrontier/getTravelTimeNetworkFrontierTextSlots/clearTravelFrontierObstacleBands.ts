import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { TravelFrontierMotionKind } from "../TravelTimeNetworkFrontierTextGeometry";

/** A 2D point in Travel Time Network Frontier viewBox coordinates. */
export type TravelPoint = Readonly<{ x: number; y: number }>;

type TravelObstacleMeta = Readonly<{
  kind: "shape" | "static";
  motions: readonly TravelFrontierMotionKind[];
}>;

type TravelBoxObstacle = TravelObstacleMeta &
  Readonly<{ shape: "box"; box: StockObstacleBox }>;

type TravelPolygonObstacle = TravelObstacleMeta &
  Readonly<{ shape: "polygon"; points: readonly TravelPoint[] }>;

type TravelCircleFields = {
  shape: "circle";
  centerX: number;
  centerY: number;
  radius: number;
};

type TravelCircleObstacle = TravelObstacleMeta & Readonly<TravelCircleFields>;

/** Exact box, polygon, or circle obstacle for network frontier scenes. */
export type TravelFrontierObstacle =
  | TravelBoxObstacle
  | TravelPolygonObstacle
  | TravelCircleObstacle;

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
  polygon: readonly TravelPoint[],
  signedDistance: (point: TravelPoint) => number,
): TravelPoint[] {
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
  strip: readonly TravelPoint[],
  axis: "vertical" | "horizontal",
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  if (strip.length === 0) {
    return [];
  }
  if (axis === "vertical") {
    const yValues = strip.map((point) => {
      return point.y;
    });
    return [
      {
        xMin: band.xMin,
        xMax: band.xMax,
        yMin: Math.min(...yValues),
        yMax: Math.max(...yValues),
      },
    ];
  }
  const xValues = strip.map((point) => {
    return point.x;
  });
  return [
    {
      xMin: Math.min(...xValues),
      xMax: Math.max(...xValues),
      yMin: band.yMin,
      yMax: band.yMax,
    },
  ];
}

function _slicePolygonForBand(
  points: readonly TravelPoint[],
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  const xValues = points.map((point) => {
    return point.x;
  });
  const yValues = points.map((point) => {
    return point.y;
  });
  const overlapsX =
    Math.max(...xValues) > band.xMin && Math.min(...xValues) < band.xMax;
  const overlapsY =
    Math.max(...yValues) > band.yMin && Math.min(...yValues) < band.yMax;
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
  circle: Readonly<TravelCircleObstacle>,
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  const boxes: StockObstacleBox[] = [];
  const closestX = Math.max(band.xMin, Math.min(circle.centerX, band.xMax));
  const deltaX = Math.abs(circle.centerX - closestX);
  if (deltaX < circle.radius) {
    const spanY = Math.sqrt(circle.radius * circle.radius - deltaX * deltaX);
    boxes.push({
      xMin: band.xMin,
      xMax: band.xMax,
      yMin: circle.centerY - spanY,
      yMax: circle.centerY + spanY,
    });
  }
  const closestY = Math.max(band.yMin, Math.min(circle.centerY, band.yMax));
  const deltaY = Math.abs(circle.centerY - closestY);
  if (deltaY < circle.radius) {
    const spanX = Math.sqrt(circle.radius * circle.radius - deltaY * deltaY);
    boxes.push({
      xMin: circle.centerX - spanX,
      xMax: circle.centerX + spanX,
      yMin: band.yMin,
      yMax: band.yMax,
    });
  }
  return boxes;
}

/** Tightens `baseRect` against dual-axis boxes, polygons, and circles. */
export function clearTravelFrontierObstacleBands(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly TravelFrontierObstacle[],
): StockTextRectangle {
  if (bands.length === 0 || obstacles.length === 0) {
    return baseRect;
  }
  return bands.reduce<StockTextRectangle>((currentRect, band) => {
    const slicedBoxes = obstacles.flatMap((obstacle) => {
      if (obstacle.shape === "box") {
        return [obstacle.box];
      }
      if (obstacle.shape === "circle") {
        return _sliceCircleForBand(obstacle, band);
      }
      return _slicePolygonForBand(obstacle.points, band);
    });
    return getBoundsClearedOfObstacles({
      bands: [band],
      initial: _createEdgesFromRect(currentRect),
      obstacles: slicedBoxes,
    });
  }, baseRect);
}

/** Checks whether `categoryRect` hits a tightened edge of `allRect`. */
export function doesTravelFrontierCategoryContribute(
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
export function doesTravelFrontierMotionStrictlyTighten(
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
