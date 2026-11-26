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
import {
  STOCK_TEXT_CANVAS,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  createObservationNeighbor,
  getObservationSlotDiagnostic,
  type ObservationSlotDiagnostic,
} from "../EnvironmentalObservationGapsTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ObservationObstacle } from "./getObservationObstacleBoxes";

type ObservationClearOptions = Readonly<{
  slots: readonly TextSlot[];
  theme: ResolvedVideoTheme;
  outerObstacles: readonly ObservationObstacle[];
  tileObstacles: readonly ObservationObstacle[];
}>;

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

function _getSlotBands(slot: TextSlot): StockSlotLineBox[] {
  if (slot.policy !== "single-line") {
    return getStockSlotLineBounds(slot);
  }
  const paint = getStockTextPaint(slot);
  return paint ? [paint] : [];
}

function _createBox(
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
): StockObstacleBox {
  return { xMin, xMax, yMin, yMax };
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
      ? [_createBox(band.xMin, band.xMax, cy - chordY, cy + chordY)]
      : []),
    ...(deltaY < radius
      ? [_createBox(cx - chordX, cx + chordX, band.yMin, band.yMax)]
      : []),
  ];
}

function _clearBandsAgainstObstacles(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly ObservationObstacle[],
): StockTextRectangle {
  if (bands.length === 0 || obstacles.length === 0) {
    return baseRect;
  }
  return bands.reduce<StockTextRectangle>((currentRect, band) => {
    const slicedBoxes = obstacles.flatMap((obstacle) => {
      return obstacle.shape === "box"
        ? [obstacle.box]
        : _sliceCircleForBand(obstacle.cx, obstacle.cy, obstacle.radius, band);
    });
    return getBoundsClearedOfObstacles({
      bands: [band],
      initial: _createEdgesFromRect(currentRect),
      obstacles: slicedBoxes,
    });
  }, baseRect);
}

function _isTileSlot(slotId: string): boolean {
  return slotId.startsWith("cells.") || slotId.endsWith(".badge");
}

function _isFilteredTextSlot(slotId: string): boolean {
  return slotId.endsWith(".number") || slotId.endsWith(".badge");
}

function _clearFiltered(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly ObservationObstacle[],
  predicate: (obstacle: ObservationObstacle) => boolean,
): StockTextRectangle {
  return _clearBandsAgainstObstacles(
    bands,
    baseRect,
    obstacles.filter(predicate),
  );
}

function _doesTighten(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly ObservationObstacle[],
  predicate: (obstacle: ObservationObstacle) => boolean,
): boolean {
  return !_boundsMatch(
    baseRect,
    _clearFiltered(bands, baseRect, obstacles, predicate),
  );
}

function _getMotionKinds(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  staticRect: Readonly<StockTextRectangle>,
  obstacles: readonly ObservationObstacle[],
  isTile: boolean,
): ReadonlyArray<"travel" | "reveal"> {
  const nonRevealRect = _clearFiltered(
    bands,
    baseRect,
    obstacles,
    (obstacle) => {
      return !(obstacle.motion?.includes("reveal") ?? false);
    },
  );
  const hasTravel =
    isTile ||
    _doesTighten(bands, staticRect, obstacles, (obstacle) => {
      return obstacle.motion?.includes("travel") ?? false;
    });
  const hasReveal = _doesTighten(
    bands,
    nonRevealRect,
    obstacles,
    (obstacle) => {
      return obstacle.motion?.includes("reveal") ?? false;
    },
  );
  return [
    ...(hasReveal ? (["reveal"] as const) : []),
    ...(hasTravel ? (["travel"] as const) : []),
  ];
}

function _getSketchFlags(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  staticRect: Readonly<StockTextRectangle>,
  obstacles: readonly ObservationObstacle[],
  isTile: boolean,
): Readonly<{ hasBox: boolean; hasShape: boolean }> {
  const nonShapeRect = _clearFiltered(
    bands,
    baseRect,
    obstacles,
    (obstacle) => {
      return obstacle.kind !== "shape";
    },
  );
  return {
    hasBox:
      isTile ||
      _doesTighten(bands, staticRect, obstacles, (obstacle) => {
        return obstacle.kind === "box";
      }),
    hasShape: _doesTighten(bands, nonShapeRect, obstacles, (obstacle) => {
      return obstacle.kind === "shape";
    }),
  };
}

function _getDifferentialDiagnostic(
  slotId: string,
  theme: ResolvedVideoTheme,
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly ObservationObstacle[],
): ObservationSlotDiagnostic | undefined {
  const isTile = _isTileSlot(slotId);
  const staticRect = _clearFiltered(bands, baseRect, obstacles, (obstacle) => {
    return obstacle.motion === undefined;
  });
  const { hasBox, hasShape } = _getSketchFlags(
    bands,
    baseRect,
    staticRect,
    obstacles,
    isTile,
  );
  const motionKinds = _getMotionKinds(
    bands,
    baseRect,
    staticRect,
    obstacles,
    isTile,
  );
  const neighbor = (flag: boolean, tokenPath: string) => {
    return flag ? createObservationNeighbor(slotId, tokenPath) : undefined;
  };
  return getObservationSlotDiagnostic({
    theme,
    textEffectRole: _isFilteredTextSlot(slotId) ? "data" : undefined,
    boxNeighbor: neighbor(hasBox, "sketch.box"),
    shapeNeighbor: neighbor(hasShape, "sketch.shape"),
    motionKinds,
    motionNeighbor: neighbor(
      motionKinds.length > 0,
      `motion.${motionKinds[0] ?? "travel"}.easing`,
    ),
  });
}

function _clearOneSlot(
  slot: TextSlot,
  options: ObservationClearOptions,
): TextSlot {
  if (slot.text.trim().length === 0) {
    return slot;
  }
  const obstacles = _isTileSlot(slot.slotId)
    ? options.tileObstacles
    : options.outerObstacles;
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const bands = _getSlotBands(slot);
  const cleared = _clearBandsAgainstObstacles(bands, baseRect, obstacles);
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(cleared, cleared),
    ..._getDifferentialDiagnostic(
      slot.slotId,
      options.theme,
      bands,
      baseRect,
      obstacles,
    ),
  };
}

/**
 * Clears post-text-clearance `environmental-observation-gaps` slots against
 * globe, tile, cloud, point-check, and team obstacles with differential
 * sketch, motion, and text-effect attribution.
 */
export function clearObservationTextSlots(
  options: ObservationClearOptions,
): TextSlot[] {
  return options.slots.map((slot) => {
    return _clearOneSlot(slot, options);
  });
}
