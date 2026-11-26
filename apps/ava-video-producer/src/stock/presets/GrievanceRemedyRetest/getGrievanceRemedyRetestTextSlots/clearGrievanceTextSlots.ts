import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  createGrievanceNeighbor,
  getGrievanceSlotDiagnostic,
  type GrievanceSlotDiagnostic,
} from "../GrievanceRemedyRetestTextGeometry";
import {
  sliceGrievanceCircleForBand,
  sliceGrievancePolygonForBand,
} from "./getGrievancePolylinePolygons";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { GrievanceObstacle } from "./getGrievanceObstacleBoxes";

/** Per-slot obstacle list paired with a post-text-clearance slot. */
export type GrievanceClearEntry = Readonly<{
  slot: TextSlot;
  obstacles: readonly GrievanceObstacle[];
}>;

type GrievanceDiagnosticCheck = Readonly<{
  slotId: string;
  theme: ResolvedVideoTheme;
  bands: readonly StockSlotLineBox[];
  baseRect: StockTextRectangle;
  allRect: StockTextRectangle;
  obstacles: readonly GrievanceObstacle[];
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

function _clearBandsAgainstObstacles(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly GrievanceObstacle[],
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
        ? sliceGrievanceCircleForBand(
            obstacle.cx,
            obstacle.cy,
            obstacle.radius,
            band,
          )
        : sliceGrievancePolygonForBand(obstacle.points, band);
    });
    return getBoundsClearedOfObstacles({
      bands: [band],
      initial: _createEdgesFromRect(currentRect),
      obstacles: slicedBoxes,
    });
  }, baseRect);
}

function _contributesToEdge(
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

function _matchesCategoryEdge(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  obstacles: readonly GrievanceObstacle[],
  predicate: (obstacle: GrievanceObstacle) => boolean,
): boolean {
  return _contributesToEdge(
    baseRect,
    allRect,
    _clearBandsAgainstObstacles(bands, baseRect, obstacles.filter(predicate)),
  );
}

function _isBoxObstacle(item: GrievanceObstacle): boolean {
  return item.kind === "box";
}

function _isShapeObstacle(item: GrievanceObstacle): boolean {
  return item.kind === "shape";
}

function _isRevealObstacle(item: GrievanceObstacle): boolean {
  return item.motion === "reveal";
}

function _getDifferentialDiagnostic(
  check: GrievanceDiagnosticCheck,
): GrievanceSlotDiagnostic | undefined {
  const { slotId, theme, bands, baseRect, allRect, obstacles } = check;
  const { sketch } = theme.semantic;
  const revealNeighbor = createGrievanceNeighbor(
    slotId,
    "motion.reveal.easing",
  );
  const needsReveal =
    getGrievanceSlotDiagnostic({ theme, motionNeighbor: revealNeighbor }) !==
    undefined;
  if (
    sketch.box.roughness <= 0 &&
    sketch.shape.roughness <= 0 &&
    !needsReveal
  ) {
    return undefined;
  }
  const hasBox =
    sketch.box.roughness > 0 &&
    _matchesCategoryEdge(bands, baseRect, allRect, obstacles, _isBoxObstacle);
  const hasShape =
    sketch.shape.roughness > 0 &&
    _matchesCategoryEdge(bands, baseRect, allRect, obstacles, _isShapeObstacle);
  const hasReveal =
    needsReveal &&
    _matchesCategoryEdge(
      bands,
      baseRect,
      allRect,
      obstacles,
      _isRevealObstacle,
    );
  return getGrievanceSlotDiagnostic({
    theme,
    boxNeighbor: hasBox
      ? createGrievanceNeighbor(slotId, "sketch.box")
      : undefined,
    shapeNeighbor: hasShape
      ? createGrievanceNeighbor(slotId, "sketch.shape")
      : undefined,
    motionNeighbor: hasReveal ? revealNeighbor : undefined,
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

function _clearOneEntry(
  entry: GrievanceClearEntry,
  theme: ResolvedVideoTheme,
): TextSlot {
  const { slot, obstacles } = entry;
  if (slot.policy === "single-line" || slot.text.trim().length === 0) {
    return _clampClearedSlot(slot);
  }
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const bands = getStockSlotLineBounds(slot);
  const allRect = _clearBandsAgainstObstacles(bands, baseRect, obstacles);
  return _clampClearedSlot({
    ...slot,
    availableBounds: allRect,
    ..._getDifferentialDiagnostic({
      slotId: slot.slotId,
      theme,
      bands,
      baseRect,
      allRect,
      obstacles,
    }),
  });
}

/**
 * Clears post-text-clearance `grievance-remedy-retest` slots against exact
 * locker, lamp, hand, complaint, and response shapes with differential tagging.
 */
export function clearGrievanceTextSlots(
  entries: readonly GrievanceClearEntry[],
  theme: ResolvedVideoTheme,
): TextSlot[] {
  return entries.map((entry) => {
    return _clearOneEntry(entry, theme);
  });
}
