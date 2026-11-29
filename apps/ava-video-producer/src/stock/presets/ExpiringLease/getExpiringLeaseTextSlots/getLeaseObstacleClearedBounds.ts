import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { getStockTextPaint } from "../../../primitives/stockTextSlots";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  LeaseCircleObstacle,
  LeaseRouteCorridor,
  LeaseSceneObstacles,
} from "../ExpiringLeaseTextGeometry";

type LineBand = { xMin: number; xMax: number; yMin: number; yMax: number };
type SpanRange = { min: number; max: number };
type CapsuleAxisQuery = {
  aStart: number;
  aEnd: number;
  bStart: number;
  bEnd: number;
  radius: number;
  bandStart: number;
  bandEnd: number;
};

function _clampNumber(value: number, lower: number, upper: number): number {
  return Math.max(lower, Math.min(upper, value));
}

function _getDistanceToInterval(
  value: number,
  lower: number,
  upper: number,
): number {
  return value < lower ? lower - value : value > upper ? value - upper : 0;
}

function _getConstantAxisSpan(
  query: Readonly<CapsuleAxisQuery>,
): SpanRange | undefined {
  const { aStart, bStart, bEnd, radius, bandStart, bandEnd } = query;
  if (bandEnd <= aStart - radius || bandStart >= aStart + radius) {
    return undefined;
  }
  const deltaAxis = _getDistanceToInterval(aStart, bandStart, bandEnd);
  const chord = Math.sqrt(Math.max(0, radius * radius - deltaAxis * deltaAxis));
  return {
    min: Math.min(bStart, bEnd) - chord,
    max: Math.max(bStart, bEnd) + chord,
  };
}

function _getCapsuleSpanOverInterval(
  query: Readonly<CapsuleAxisQuery>,
): SpanRange | undefined {
  if (query.aStart === query.aEnd) {
    return _getConstantAxisSpan(query);
  }
  const { radius, bandStart, bandEnd } = query;
  const ascending = query.aStart < query.aEnd;
  const a0 = ascending ? query.aStart : query.aEnd;
  const a1 = ascending ? query.aEnd : query.aStart;
  const b0 = ascending ? query.bStart : query.bEnd;
  const b1 = ascending ? query.bEnd : query.bStart;
  const deltaAxis = a1 - a0;
  const deltaCross = b1 - b0;
  const tMin = Math.max(0, (bandStart - radius - a0) / deltaAxis);
  const tMax = Math.min(1, (bandEnd + radius - a0) / deltaAxis);
  if (tMin > tMax) {
    return undefined;
  }
  const tangentShift =
    (radius * Math.abs(deltaCross)) / Math.hypot(deltaAxis, deltaCross);
  const samples = [
    tMin,
    tMax,
    _clampNumber((bandStart - a0) / deltaAxis, tMin, tMax),
    _clampNumber((bandEnd - a0) / deltaAxis, tMin, tMax),
    _clampNumber((bandStart - a0 - tangentShift) / deltaAxis, tMin, tMax),
    _clampNumber((bandEnd - a0 + tangentShift) / deltaAxis, tMin, tMax),
  ];
  return samples.reduce<SpanRange>(
    (range, parameter) => {
      const axisValue = a0 + parameter * deltaAxis;
      const crossValue = b0 + parameter * deltaCross;
      const deltaA = _getDistanceToInterval(axisValue, bandStart, bandEnd);
      const chord = Math.sqrt(Math.max(0, radius * radius - deltaA * deltaA));
      return {
        min: Math.min(range.min, crossValue - chord),
        max: Math.max(range.max, crossValue + chord),
      };
    },
    { min: Number.POSITIVE_INFINITY, max: Number.NEGATIVE_INFINITY },
  );
}

function _clampSideForCircle(
  bounds: StockTextRectangle,
  band: LineBand,
  circle: LeaseCircleObstacle,
): StockTextRectangle {
  const topEdge = circle.centerY - circle.radius;
  const bottomEdge = circle.centerY + circle.radius;
  if (band.yMax <= topEdge || band.yMin >= bottomEdge) {
    return bounds;
  }
  const distanceY = _getDistanceToInterval(
    circle.centerY,
    band.yMin,
    band.yMax,
  );
  const chordHalf = Math.sqrt(
    Math.max(0, circle.radius * circle.radius - distanceY * distanceY),
  );
  const clampedRight =
    band.xMin < circle.centerX
      ? Math.min(bounds.x + bounds.width, circle.centerX - chordHalf)
      : bounds.x + bounds.width;
  return { ...bounds, width: Math.max(0.01, clampedRight - bounds.x) };
}

function _clampVerticalForCircle(
  bounds: StockTextRectangle,
  band: LineBand,
  circle: LeaseCircleObstacle,
  slotY: number,
): StockTextRectangle {
  const leftEdge = circle.centerX - circle.radius;
  const rightEdge = circle.centerX + circle.radius;
  if (band.xMax <= leftEdge || band.xMin >= rightEdge) {
    return bounds;
  }
  if (slotY < circle.centerY) {
    const clampedBottom = Math.min(
      bounds.y + bounds.height,
      circle.centerY - circle.radius,
    );
    return { ...bounds, height: Math.max(0.01, clampedBottom - bounds.y) };
  }
  const clampedTop = Math.max(bounds.y, circle.centerY + circle.radius);
  return {
    ...bounds,
    y: clampedTop,
    height: Math.max(0.01, bounds.y + bounds.height - clampedTop),
  };
}

function _clampSideForRoute(
  bounds: StockTextRectangle,
  band: LineBand,
  route: LeaseRouteCorridor,
): StockTextRectangle {
  const horizontalSpan = _getCapsuleSpanOverInterval({
    aStart: route.startY,
    aEnd: route.endY,
    bStart: route.startX,
    bEnd: route.endX,
    radius: route.radius,
    bandStart: band.yMin,
    bandEnd: band.yMax,
  });
  if (!horizontalSpan || band.xMin >= horizontalSpan.max) {
    return bounds;
  }
  const clampedRight = Math.min(bounds.x + bounds.width, horizontalSpan.min);
  return { ...bounds, width: Math.max(0.01, clampedRight - bounds.x) };
}

function _clampVerticalForRoute(
  bounds: StockTextRectangle,
  band: LineBand,
  route: LeaseRouteCorridor,
  slotY: number,
): StockTextRectangle {
  const verticalSpan = _getCapsuleSpanOverInterval({
    aStart: route.startX,
    aEnd: route.endX,
    bStart: route.startY,
    bEnd: route.endY,
    radius: route.radius,
    bandStart: band.xMin,
    bandEnd: band.xMax,
  });
  if (!verticalSpan) {
    return bounds;
  }
  if (slotY < (route.startY + route.endY) / 2) {
    const clampedBottom = Math.min(bounds.y + bounds.height, verticalSpan.min);
    return { ...bounds, height: Math.max(0.01, clampedBottom - bounds.y) };
  }
  const clampedTop = Math.max(bounds.y, verticalSpan.max);
  return {
    ...bounds,
    y: clampedTop,
    height: Math.max(0.01, bounds.y + bounds.height - clampedTop),
  };
}

function _getVerticalBands(slot: TextSlot): LineBand[] {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  return getStockSlotLineBounds(slot);
}

/**
 * Clamps a slot rectangle against every socket ring, holder collar, pool dock,
 * and the holder-to-dock route and moving token corridor in 2D.
 */
export function getLeaseObstacleClearedBounds(
  slot: TextSlot,
  baseBounds: StockTextRectangle,
  obstacles: Readonly<LeaseSceneObstacles>,
  sideOnly = false,
): StockTextRectangle {
  return _getVerticalBands(slot).reduce<StockTextRectangle>(
    (currentBounds, band) => {
      const circleCleared = obstacles.circles.reduce<StockTextRectangle>(
        (updatedBounds, circle) => {
          return sideOnly
            ? _clampSideForCircle(updatedBounds, band, circle)
            : _clampVerticalForCircle(updatedBounds, band, circle, slot.y);
        },
        currentBounds,
      );
      return sideOnly
        ? _clampSideForRoute(circleCleared, band, obstacles.route)
        : _clampVerticalForRoute(circleCleared, band, obstacles.route, slot.y);
    },
    baseBounds,
  );
}
