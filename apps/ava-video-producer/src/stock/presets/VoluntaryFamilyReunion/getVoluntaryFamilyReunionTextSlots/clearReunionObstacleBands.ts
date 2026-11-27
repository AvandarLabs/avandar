import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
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
  polygon: readonly ReunionPoint[],
  signedDistance: (point: ReunionPoint) => number,
): ReunionPoint[] {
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
  strip: readonly ReunionPoint[],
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
  points: readonly ReunionPoint[],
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
  circle: Readonly<ReunionCircleObstacle>,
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
export function doesReunionCategoryContribute(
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
export function doesReunionMotionStrictlyTighten(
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
