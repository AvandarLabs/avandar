import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { WorkshopMotionKind } from "../SharedWorkshopBookingTextGeometry";

/** A 2D point in Shared Workshop Booking viewBox coordinates. */
export type WorkshopPoint = Readonly<{ x: number; y: number }>;

type WorkshopObstacleMeta = Readonly<{
  kind: "box" | "shape" | "static";
  motions: readonly WorkshopMotionKind[];
}>;

type WorkshopCircleShape = Readonly<{
  shape: "circle";
  centerX: number;
  centerY: number;
  radius: number;
}>;

/** Obstacles with exact geometry, sketch kind, and motion tags. */
export type WorkshopObstacle = WorkshopObstacleMeta &
  (
    | Readonly<{ shape: "box"; box: StockObstacleBox }>
    | Readonly<{ shape: "polygon"; points: readonly WorkshopPoint[] }>
    | WorkshopCircleShape
  );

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
  polygon: readonly WorkshopPoint[],
  signedDistance: (point: WorkshopPoint) => number,
): WorkshopPoint[] {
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
  strip: readonly WorkshopPoint[],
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
  points: readonly WorkshopPoint[],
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
  centerX: number,
  centerY: number,
  radius: number,
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  const nearestX = Math.max(band.xMin, Math.min(centerX, band.xMax));
  const nearestY = Math.max(band.yMin, Math.min(centerY, band.yMax));
  const boxes: StockObstacleBox[] = [];
  if (Math.abs(centerX - nearestX) < radius) {
    const halfSpanY = Math.sqrt(
      Math.max(0, radius ** 2 - (centerX - nearestX) ** 2),
    );
    boxes.push({
      xMin: band.xMin,
      xMax: band.xMax,
      yMin: centerY - halfSpanY,
      yMax: centerY + halfSpanY,
    });
  }
  if (Math.abs(centerY - nearestY) < radius) {
    const halfSpanX = Math.sqrt(
      Math.max(0, radius ** 2 - (centerY - nearestY) ** 2),
    );
    boxes.push({
      xMin: centerX - halfSpanX,
      xMax: centerX + halfSpanX,
      yMin: band.yMin,
      yMax: band.yMax,
    });
  }
  return boxes;
}

function _appendWorkshopMotion(
  motions: readonly WorkshopMotionKind[],
  motionKind: WorkshopMotionKind,
): readonly WorkshopMotionKind[] {
  return motions.some((existing) => {
    return existing === motionKind;
  })
    ? motions
    : [...motions, motionKind];
}

/** Shifts obstacles by `(-deltaX, -deltaY)` into a moving slot's frame. */
export function shiftWorkshopObstacles(
  obstacles: readonly WorkshopObstacle[],
  deltaX: number,
  deltaY: number,
  relativeMotion?: WorkshopMotionKind,
): WorkshopObstacle[] {
  const hasRelativeShift =
    relativeMotion !== undefined &&
    (Math.abs(deltaX) > 1e-9 || Math.abs(deltaY) > 1e-9);
  return obstacles.map((obstacle) => {
    const motions = hasRelativeShift
      ? _appendWorkshopMotion(obstacle.motions, relativeMotion)
      : obstacle.motions;
    if (obstacle.shape === "box") {
      return {
        ...obstacle,
        motions,
        box: {
          xMin: obstacle.box.xMin - deltaX,
          xMax: obstacle.box.xMax - deltaX,
          yMin: obstacle.box.yMin - deltaY,
          yMax: obstacle.box.yMax - deltaY,
        },
      };
    }
    if (obstacle.shape === "polygon") {
      return {
        ...obstacle,
        motions,
        points: obstacle.points.map((point) => {
          return { x: point.x - deltaX, y: point.y - deltaY };
        }),
      };
    }
    return {
      ...obstacle,
      motions,
      centerX: obstacle.centerX - deltaX,
      centerY: obstacle.centerY - deltaY,
    };
  });
}

/** Tightens `baseRect` against dual-axis boxes, polygons, and circles. */
export function clearWorkshopObstacleBands(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly WorkshopObstacle[],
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
              obstacle.centerX,
              obstacle.centerY,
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
export function doesWorkshopCategoryContribute(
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
export function doesWorkshopMotionStrictlyTighten(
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
