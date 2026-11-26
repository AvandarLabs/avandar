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
  createGlobeNeighbor,
  getGlobeSlotDiagnostic,
  type GlobePoint,
  type GlobeSlotDiagnostic,
} from "../FictionalConflictGlobeTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { GlobeObstacle } from "./getGlobeObstacleBoxes";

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
  polygon: readonly GlobePoint[],
  signedDistance: (point: GlobePoint) => number,
): GlobePoint[] {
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
  strip: readonly GlobePoint[],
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
  points: readonly GlobePoint[],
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
  const clampedX = Math.max(band.xMin, Math.min(band.xMax, cx));
  const deltaX = Math.abs(clampedX - cx);
  const verticalBox: StockObstacleBox[] =
    deltaX < radius
      ? [
          {
            xMin: band.xMin,
            xMax: band.xMax,
            yMin: cy - Math.sqrt(radius * radius - deltaX * deltaX),
            yMax: cy + Math.sqrt(radius * radius - deltaX * deltaX),
          },
        ]
      : [];
  const clampedY = Math.max(band.yMin, Math.min(band.yMax, cy));
  const deltaY = Math.abs(clampedY - cy);
  const horizontalBox: StockObstacleBox[] =
    deltaY < radius
      ? [
          {
            xMin: cx - Math.sqrt(radius * radius - deltaY * deltaY),
            xMax: cx + Math.sqrt(radius * radius - deltaY * deltaY),
            yMin: band.yMin,
            yMax: band.yMax,
          },
        ]
      : [];
  return [...verticalBox, ...horizontalBox];
}

function _clearBandsAgainstObstacles(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly GlobeObstacle[],
): StockTextRectangle {
  if (bands.length === 0 || obstacles.length === 0) {
    return baseRect;
  }
  return bands.reduce<StockTextRectangle>((currentRect, band) => {
    const slicedBoxes = obstacles.flatMap((obstacle) => {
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

function _getDifferentialDiagnostic(
  slotId: string,
  theme: ResolvedVideoTheme,
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly GlobeObstacle[],
): GlobeSlotDiagnostic | undefined {
  const staticObstacles = obstacles.filter((obstacle) => {
    return obstacle.motion === undefined;
  });
  const staticRect = _clearBandsAgainstObstacles(
    bands,
    baseRect,
    staticObstacles,
  );
  const travelObstacles = obstacles.filter((obstacle) => {
    return obstacle.motion === "travel";
  });
  const hasShape = !_boundsMatch(
    baseRect,
    _clearBandsAgainstObstacles(bands, baseRect, obstacles),
  );
  const hasTravel = !_boundsMatch(
    staticRect,
    _clearBandsAgainstObstacles(bands, staticRect, travelObstacles),
  );
  return getGlobeSlotDiagnostic({
    theme,
    shapeNeighbor: hasShape
      ? createGlobeNeighbor(slotId, "sketch.shape")
      : undefined,
    motionNeighbor: hasTravel
      ? createGlobeNeighbor(slotId, "motion.travel.easing")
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
  obstacles: readonly GlobeObstacle[],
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
 * Clears post-text-clearance `fictional-conflict-globe` slots against exact
 * globe circle, incident crosses, and bent leaders with differential tagging.
 */
export function clearGlobeTextSlots(
  slots: readonly TextSlot[],
  theme: ResolvedVideoTheme,
  obstacles: readonly GlobeObstacle[],
): TextSlot[] {
  return slots
    .map((slot) => {
      return _clearOneSlot(slot, theme, obstacles);
    })
    .map(_clampClearedSlot);
}
