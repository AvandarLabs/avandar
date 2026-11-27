import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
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
  polygon: readonly SessionPoint[],
  signedDistance: (point: SessionPoint) => number,
): SessionPoint[] {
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
  strip: readonly SessionPoint[],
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
  points: readonly SessionPoint[],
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

/** Creates an exact butt-capped stroked segment polygon obstacle. */
export function createSessionSegmentObstacle(
  options: Readonly<SegmentObstacleOptions>,
): SessionObstacle[] {
  const { start, end, halfStroke, kind, motions } = options;
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const segmentLength = Math.hypot(deltaX, deltaY);
  if (segmentLength <= 1e-9) {
    return [];
  }
  const normalX = (-deltaY / segmentLength) * halfStroke;
  const normalY = (deltaX / segmentLength) * halfStroke;
  return [
    {
      shape: "polygon",
      points: [
        { x: start.x + normalX, y: start.y + normalY },
        { x: end.x + normalX, y: end.y + normalY },
        { x: end.x - normalX, y: end.y - normalY },
        { x: start.x - normalX, y: start.y - normalY },
      ],
      kind,
      motions,
    },
  ];
}

/** Tightens `baseRect` against dual-axis boxes and polygons. */
export function clearSessionObstacleBands(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly SessionObstacle[],
): StockTextRectangle {
  if (bands.length === 0 || obstacles.length === 0) {
    return baseRect;
  }
  return bands.reduce<StockTextRectangle>((currentRect, band) => {
    const slicedBoxes = obstacles.flatMap((obstacle) => {
      return obstacle.shape === "box"
        ? [obstacle.box]
        : _slicePolygonForBand(obstacle.points, band);
    });
    return getBoundsClearedOfObstacles({
      bands: [band],
      initial: _createEdgesFromRect(currentRect),
      obstacles: slicedBoxes,
    });
  }, baseRect);
}

/** Checks whether `categoryRect` hits a tightened edge of `allRect`. */
export function doesSessionCategoryContribute(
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
export function doesSessionMotionStrictlyTighten(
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
