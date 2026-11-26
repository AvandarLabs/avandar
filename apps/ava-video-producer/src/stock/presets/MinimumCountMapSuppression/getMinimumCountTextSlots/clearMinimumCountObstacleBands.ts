import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type {
  MinimumCountObstacle,
  MinimumCountPoint,
} from "../MinimumCountMapSuppressionTextGeometry";

function _createEdgesFromRect(
  rect: Readonly<StockTextRectangle>,
): StockBoundsEdges {
  return {
    left: rect.x,
    top: rect.y,
    right: rect.x + rect.width,
    bottom: rect.y + rect.height,
  };
}

function _clipPolygonHalfPlane(
  polygon: readonly MinimumCountPoint[],
  signedDistance: (point: MinimumCountPoint) => number,
): MinimumCountPoint[] {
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
  strip: readonly MinimumCountPoint[],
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
  points: readonly MinimumCountPoint[],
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
  const deltaX = Math.abs(Math.max(band.xMin, Math.min(band.xMax, cx)) - cx);
  const deltaY = Math.abs(Math.max(band.yMin, Math.min(band.yMax, cy)) - cy);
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
            yMin: cy - chordY,
            yMax: cy + chordY,
          },
        ]
      : []),
    ...(deltaY < radius
      ? [
          {
            xMin: cx - chordX,
            xMax: cx + chordX,
            yMin: band.yMin,
            yMax: band.yMax,
          },
        ]
      : []),
  ];
}

/** Tightens `baseRect` against dual-axis clipped boxes, polygons, and discs. */
export function clearMinimumCountObstacleBands(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly MinimumCountObstacle[],
): StockTextRectangle {
  if (bands.length === 0 || obstacles.length === 0) {
    return baseRect;
  }
  return bands.reduce<StockTextRectangle>((currentRect, band) => {
    const slicedBoxes = obstacles.flatMap((obstacle) => {
      if (obstacle.shape === "box") {
        return [obstacle.box];
      }
      return obstacle.shape === "circle"
        ? _sliceCircleForBand(obstacle.cx, obstacle.cy, obstacle.radius, band)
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
export function doesMinimumCountCategoryContribute(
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

/** Shifts obstacle primitives by `(offsetX, offsetY)` for moving poses. */
export function shiftMinimumCountObstacles(
  obstacles: readonly MinimumCountObstacle[],
  offsetX: number,
  offsetY: number,
): MinimumCountObstacle[] {
  if (offsetX === 0 && offsetY === 0) {
    return [...obstacles];
  }
  return obstacles.map((obstacle) => {
    if (obstacle.shape === "box") {
      const { xMin, xMax, yMin, yMax } = obstacle.box;
      return {
        ...obstacle,
        box: {
          xMin: xMin + offsetX,
          xMax: xMax + offsetX,
          yMin: yMin + offsetY,
          yMax: yMax + offsetY,
        },
      };
    }
    if (obstacle.shape === "circle") {
      return {
        ...obstacle,
        cx: obstacle.cx + offsetX,
        cy: obstacle.cy + offsetY,
      };
    }
    return {
      ...obstacle,
      points: obstacle.points.map((point) => {
        return { x: point.x + offsetX, y: point.y + offsetY };
      }),
    };
  });
}
