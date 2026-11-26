import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  createContourNeighbor,
  getContourSlotDiagnostic,
  type ContourPoint,
  type ContourSlotDiagnostic,
} from "../ContourSedimentRetentionTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ContourObstacle } from "./getContourObstacleBoxes";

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

function _boundsMatch(
  first: Readonly<StockTextRectangle>,
  second: Readonly<StockTextRectangle>,
): boolean {
  return (
    Math.abs(first.x - second.x) < 1e-6 &&
    Math.abs(first.y - second.y) < 1e-6 &&
    Math.abs(first.width - second.width) < 1e-6 &&
    Math.abs(first.height - second.height) < 1e-6
  );
}

function _clipPolygonHalfPlane(
  polygon: readonly ContourPoint[],
  signedDistance: (point: ContourPoint) => number,
): ContourPoint[] {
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

function _getPolygonStripBox(
  strip: readonly ContourPoint[],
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
  points: readonly ContourPoint[],
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  const verticalStrip = _clipPolygonHalfPlane(
    _clipPolygonHalfPlane(points, (point) => {
      return point.x - band.xMin;
    }),
    (point) => {
      return band.xMax - point.x;
    },
  );
  const horizontalStrip = _clipPolygonHalfPlane(
    _clipPolygonHalfPlane(points, (point) => {
      return point.y - band.yMin;
    }),
    (point) => {
      return band.yMax - point.y;
    },
  );
  return [
    ..._getPolygonStripBox(verticalStrip, "vertical", band),
    ..._getPolygonStripBox(horizontalStrip, "horizontal", band),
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

function _clearBandsAgainstObstacles(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly ContourObstacle[],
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

function _doesTighten(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly ContourObstacle[],
  predicate: (obstacle: ContourObstacle) => boolean,
): boolean {
  return !_boundsMatch(
    baseRect,
    _clearBandsAgainstObstacles(bands, baseRect, obstacles.filter(predicate)),
  );
}

function _getDifferentialDiagnostic(
  slotId: string,
  theme: ResolvedVideoTheme,
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly ContourObstacle[],
): ContourSlotDiagnostic | undefined {
  const staticRect = _clearBandsAgainstObstacles(
    bands,
    baseRect,
    obstacles.filter((obstacle) => {
      return obstacle.motion === undefined;
    }),
  );
  const hasBox = _doesTighten(bands, staticRect, obstacles, (obstacle) => {
    return obstacle.kind === "box";
  });
  const hasShape = _doesTighten(bands, baseRect, obstacles, (obstacle) => {
    return obstacle.kind === "shape";
  });
  const hasTravel = _doesTighten(bands, staticRect, obstacles, (obstacle) => {
    return obstacle.motion === "travel";
  });
  return getContourSlotDiagnostic({
    theme,
    boxNeighbor: hasBox
      ? createContourNeighbor(slotId, "sketch.box")
      : undefined,
    shapeNeighbor: hasShape
      ? createContourNeighbor(slotId, "sketch.shape")
      : undefined,
    motionNeighbor: hasTravel
      ? createContourNeighbor(slotId, "motion.travel.easing")
      : undefined,
  });
}

function _clampClearedSlot(slot: TextSlot): TextSlot {
  return slot.availableBounds
    ? {
        ...slot,
        availableBounds: getIntersectedStockBounds(
          slot.availableBounds,
          slot.availableBounds,
        ),
      }
    : slot;
}

function _clearOneSlot(
  slot: TextSlot,
  theme: ResolvedVideoTheme,
  obstacles: readonly ContourObstacle[],
): TextSlot {
  if (slot.policy === "single-line" || slot.text.trim().length === 0) {
    return slot;
  }
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const bands = getStockSlotLineBounds(slot);
  return {
    ...slot,
    availableBounds: _clearBandsAgainstObstacles(bands, baseRect, obstacles),
    ..._getDifferentialDiagnostic(
      slot.slotId,
      theme,
      bands,
      baseRect,
      obstacles,
    ),
  };
}

/**
 * Clears post-text-clearance `contour-sediment-retention` slots against exact
 * slope, barrier, steward, and ribbon shapes with differential attribution.
 */
export function clearContourTextSlots(
  slots: readonly TextSlot[],
  theme: ResolvedVideoTheme,
  obstacles: readonly ContourObstacle[],
): TextSlot[] {
  return slots
    .map((slot) => {
      return _clearOneSlot(slot, theme, obstacles);
    })
    .map(_clampClearedSlot);
}
