import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "./getBoundsClearedOfObstacles";
import type { StockTextRectangle } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { StockSlotLineBox } from "./getStockSlotLineBounds";

/** A 2D coordinate point in authored stock viewBox space. */
export type DualAxisPoint = Readonly<{ x: number; y: number }>;

/** Axis-aligned rectangular obstacle for dual-axis band clearing. */
export type DualAxisBoxObstacle = Readonly<{
  shape: "box";
  box: StockObstacleBox;
}>;

/** Convex polygon obstacle sliced along band axes during clearance. */
export type DualAxisPolygonObstacle = Readonly<{
  shape: "polygon";
  points: readonly DualAxisPoint[];
}>;

/** Circular obstacle sliced into vertical and horizontal chord boxes. */
export type DualAxisCircleObstacle = Readonly<{
  shape: "circle";
  centerX: number;
  centerY: number;
  radius: number;
}>;

/** Box, polygon, or circle obstacle for `clearDualAxisObstacleBands`. */
export type DualAxisObstacle =
  | DualAxisBoxObstacle
  | DualAxisPolygonObstacle
  | DualAxisCircleObstacle;

type ClearDualAxisObstacleBandsOptions = {
  bands: readonly StockSlotLineBox[];
  baseRectangle: Readonly<StockTextRectangle>;
  obstacles: readonly DualAxisObstacle[];
};

const HALF_PLANE_EPSILON = 1e-9;
const INTERSECTION_EPSILON = 1e-12;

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

function _clipPolygonHalfPlane(
  polygon: readonly DualAxisPoint[],
  signedDistance: (point: DualAxisPoint) => number,
): DualAxisPoint[] {
  if (polygon.length === 0) {
    return [];
  }
  return polygon.flatMap((currentPoint, index) => {
    const previousPoint =
      polygon[(index - 1 + polygon.length) % polygon.length];
    const currentDistance = signedDistance(currentPoint);
    const previousDistance = signedDistance(previousPoint);
    const isCurrentInside = currentDistance >= -HALF_PLANE_EPSILON;
    const isPreviousInside = previousDistance >= -HALF_PLANE_EPSILON;
    const denominator = previousDistance - currentDistance;
    const intersectionPoint =
      isCurrentInside !== isPreviousInside &&
      Math.abs(denominator) > INTERSECTION_EPSILON
        ? {
            x:
              previousPoint.x +
              (previousDistance / denominator) *
                (currentPoint.x - previousPoint.x),
            y:
              previousPoint.y +
              (previousDistance / denominator) *
                (currentPoint.y - previousPoint.y),
          }
        : undefined;
    return [
      ...(intersectionPoint ? [intersectionPoint] : []),
      ...(isCurrentInside ? [currentPoint] : []),
    ];
  });
}

function _getPolygonStripBox(
  strip: readonly DualAxisPoint[],
  axis: "vertical" | "horizontal",
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  if (strip.length === 0) {
    return [];
  }
  if (axis === "vertical") {
    const yCoordinates = strip.map((point) => {
      return point.y;
    });
    return [
      {
        xMin: band.xMin,
        xMax: band.xMax,
        yMin: Math.min(...yCoordinates),
        yMax: Math.max(...yCoordinates),
      },
    ];
  }
  const xCoordinates = strip.map((point) => {
    return point.x;
  });
  return [
    {
      xMin: Math.min(...xCoordinates),
      xMax: Math.max(...xCoordinates),
      yMin: band.yMin,
      yMax: band.yMax,
    },
  ];
}

function _slicePolygonForBand(
  points: readonly DualAxisPoint[],
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  const xCoordinates = points.map((point) => {
    return point.x;
  });
  const yCoordinates = points.map((point) => {
    return point.y;
  });
  const overlapsX =
    Math.max(...xCoordinates) > band.xMin &&
    Math.min(...xCoordinates) < band.xMax;
  const overlapsY =
    Math.max(...yCoordinates) > band.yMin &&
    Math.min(...yCoordinates) < band.yMax;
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
    ..._getPolygonStripBox(verticalStrip, "vertical", band),
    ..._getPolygonStripBox(horizontalStrip, "horizontal", band),
  ];
}

function _sliceCircleForBand(
  circle: Readonly<DualAxisCircleObstacle>,
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  const { centerX, centerY, radius } = circle;
  const clampedX = Math.max(band.xMin, Math.min(band.xMax, centerX));
  const clampedY = Math.max(band.yMin, Math.min(band.yMax, centerY));
  const deltaX = Math.abs(clampedX - centerX);
  const deltaY = Math.abs(clampedY - centerY);
  const chordY =
    deltaX < radius ? Math.sqrt(radius * radius - deltaX * deltaX) : 0;
  const chordX =
    deltaY < radius ? Math.sqrt(radius * radius - deltaY * deltaY) : 0;
  return [
    ...(deltaX < radius
      ? [
          {
            xMin: band.xMin,
            xMax: band.xMax,
            yMin: centerY - chordY,
            yMax: centerY + chordY,
          },
        ]
      : []),
    ...(deltaY < radius
      ? [
          {
            xMin: centerX - chordX,
            xMax: centerX + chordX,
            yMin: band.yMin,
            yMax: band.yMax,
          },
        ]
      : []),
  ];
}

function _sliceObstacleForBand(
  obstacle: Readonly<DualAxisObstacle>,
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  if (obstacle.shape === "box") {
    return [obstacle.box];
  }
  if (obstacle.shape === "circle") {
    return _sliceCircleForBand(obstacle, band);
  }
  return _slicePolygonForBand(obstacle.points, band);
}

/**
 * Tightens `baseRectangle` against dual-axis clipped boxes, convex polygons,
 * and circles for each stroked text line band.
 *
 * Use it in stock text slot producers that clear diagonal strokes, curved
 * boundaries, or discs against multi-line text bands, for example map or
 * diagram obstacle clearance passes.
 */
export function clearDualAxisObstacleBands(
  options: Readonly<ClearDualAxisObstacleBandsOptions>,
): StockTextRectangle {
  const { bands, baseRectangle, obstacles } = options;
  if (bands.length === 0 || obstacles.length === 0) {
    return baseRectangle;
  }
  return bands.reduce<StockTextRectangle>((currentRectangle, band) => {
    const slicedBoxes = obstacles.flatMap((obstacle) => {
      return _sliceObstacleForBand(obstacle, band);
    });
    return getBoundsClearedOfObstacles({
      bands: [band],
      initial: _createEdgesFromRectangle(currentRectangle),
      obstacles: slicedBoxes,
    });
  }, baseRectangle);
}
