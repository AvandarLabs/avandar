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
  createHabitatNeighbor,
  getHabitatSlotDiagnostic,
  type HabitatSlotDiagnostic,
} from "../HabitatCorridorReconnectionTextGeometry";
import { sliceHabitatObstacleForBand } from "./sliceHabitatObstacleForBand";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { HabitatObstacle } from "./getHabitatObstacleBoxes";

type HabitatDiagnosticCheck = Readonly<{
  slotId: string;
  theme: ResolvedVideoTheme;
  bands: readonly StockSlotLineBox[];
  baseRect: StockTextRectangle;
  allRect: StockTextRectangle;
  obstacles: readonly HabitatObstacle[];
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
  obstacles: readonly HabitatObstacle[],
): StockTextRectangle {
  if (bands.length === 0 || obstacles.length === 0) {
    return baseRect;
  }
  return bands.reduce<StockTextRectangle>((currentRect, band) => {
    const slicedBoxes = obstacles.flatMap((obstacle) => {
      return sliceHabitatObstacleForBand(obstacle, band);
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
  obstacles: readonly HabitatObstacle[],
  predicate: (obstacle: HabitatObstacle) => boolean,
): boolean {
  return _contributesToEdge(
    baseRect,
    allRect,
    _clearBandsAgainstObstacles(bands, baseRect, obstacles.filter(predicate)),
  );
}

function _isBoxObstacle(item: HabitatObstacle): boolean {
  return item.kind === "box";
}

function _isShapeObstacle(item: HabitatObstacle): boolean {
  return item.kind === "shape";
}

function _isTravelObstacle(item: HabitatObstacle): boolean {
  return item.motion === "travel";
}

function _getDifferentialDiagnostic(
  check: HabitatDiagnosticCheck,
): HabitatSlotDiagnostic | undefined {
  const { slotId, theme, bands, baseRect, allRect, obstacles } = check;
  const { sketch } = theme.semantic;
  const travelNeighbor = createHabitatNeighbor(slotId, "motion.travel.easing");
  const needsTravel =
    getHabitatSlotDiagnostic({ theme, motionNeighbor: travelNeighbor }) !==
    undefined;
  if (
    sketch.box.roughness <= 0 &&
    sketch.shape.roughness <= 0 &&
    !needsTravel
  ) {
    return undefined;
  }
  const hasBox =
    sketch.box.roughness > 0 &&
    _matchesCategoryEdge(bands, baseRect, allRect, obstacles, _isBoxObstacle);
  const hasShape =
    sketch.shape.roughness > 0 &&
    _matchesCategoryEdge(bands, baseRect, allRect, obstacles, _isShapeObstacle);
  const hasTravel =
    needsTravel &&
    _matchesCategoryEdge(
      bands,
      baseRect,
      allRect,
      obstacles,
      _isTravelObstacle,
    );
  return getHabitatSlotDiagnostic({
    theme,
    boxNeighbor: hasBox
      ? createHabitatNeighbor(slotId, "sketch.box")
      : undefined,
    shapeNeighbor: hasShape
      ? createHabitatNeighbor(slotId, "sketch.shape")
      : undefined,
    motionNeighbor: hasTravel ? travelNeighbor : undefined,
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
  obstacles: readonly HabitatObstacle[],
): TextSlot {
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
 * Clears post-text-clearance `habitat-corridor-reconnection` slots against
 * control, patch, corridor, pier, traversal, and land-band obstacles with
 * differential sketch and travel-motion attribution.
 */
export function clearHabitatTextSlots(
  slots: readonly TextSlot[],
  theme: ResolvedVideoTheme,
  obstacles: readonly HabitatObstacle[],
): TextSlot[] {
  return slots.map((slot) => {
    return _clearOneSlot(slot, theme, obstacles);
  });
}
