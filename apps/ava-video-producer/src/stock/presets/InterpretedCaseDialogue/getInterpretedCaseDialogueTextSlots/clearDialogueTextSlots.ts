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
  createDialogueNeighbor,
  getDialogueSlotDiagnostic,
  type DialogueBubbleRect,
  type DialogueSlotDiagnostic,
} from "../InterpretedCaseDialogueTextGeometry";
import { getDialogueBubbleInteriorBounds } from "./getDialogueBubbleSlots";
import { sliceDialoguePolygonForBand } from "./sliceDialoguePolygonForBand";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  DialogueObstacle,
  DialoguePoseObstacles,
} from "./getDialogueOuterObstacles";

type ClearDialogueOptions = Readonly<{
  slots: readonly TextSlot[];
  theme: ResolvedVideoTheme;
  bubbles: readonly DialogueBubbleRect[];
  cardRadius: number;
  poseObstacles: readonly DialoguePoseObstacles[];
}>;

type DialogueDiagnosticCheck = Readonly<{
  slotId: string;
  theme: ResolvedVideoTheme;
  bands: readonly StockSlotLineBox[];
  baseRect: StockTextRectangle;
  allRect: StockTextRectangle;
  obstacles: readonly DialogueObstacle[];
  fixedBoxPrefix?: string;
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
  obstacles: readonly DialogueObstacle[],
): StockTextRectangle {
  if (bands.length === 0 || obstacles.length === 0) {
    return baseRect;
  }
  return bands.reduce<StockTextRectangle>((currentRect, band) => {
    const slicedBoxes = obstacles.flatMap((obstacle) => {
      return obstacle.shape === "box"
        ? [obstacle.box]
        : sliceDialoguePolygonForBand(obstacle.points, band);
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
  check: DialogueDiagnosticCheck,
  predicate: (obstacle: DialogueObstacle) => boolean,
): boolean {
  const { bands, baseRect, allRect, obstacles } = check;
  return _contributesToEdge(
    baseRect,
    allRect,
    _clearBandsAgainstObstacles(bands, baseRect, obstacles.filter(predicate)),
  );
}

function _isBoxObstacle(item: DialogueObstacle): boolean {
  return item.kind === "box";
}

function _isShapeObstacle(item: DialogueObstacle): boolean {
  return item.kind === "shape";
}

function _isRevealObstacle(item: DialogueObstacle): boolean {
  return item.motion === "reveal";
}

function _getSlotDiagnostic(
  check: DialogueDiagnosticCheck,
): DialogueSlotDiagnostic | undefined {
  const { slotId, theme, fixedBoxPrefix } = check;
  const { sketch } = theme.semantic;
  const revealNeighbor = createDialogueNeighbor(slotId, "motion.reveal.easing");
  const needsReveal =
    getDialogueSlotDiagnostic({ theme, motionNeighbor: revealNeighbor }) !==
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
    (fixedBoxPrefix !== undefined ||
      _matchesCategoryEdge(check, _isBoxObstacle));
  const hasShape =
    sketch.shape.roughness > 0 && _matchesCategoryEdge(check, _isShapeObstacle);
  const hasReveal =
    needsReveal && _matchesCategoryEdge(check, _isRevealObstacle);
  return getDialogueSlotDiagnostic({
    theme,
    boxNeighbor: hasBox
      ? createDialogueNeighbor(fixedBoxPrefix ?? slotId, "sketch.box")
      : undefined,
    shapeNeighbor: hasShape
      ? createDialogueNeighbor(slotId, "sketch.shape")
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

function _findContainingBubble(
  slotId: string,
  bubbles: readonly DialogueBubbleRect[],
): DialogueBubbleRect | undefined {
  return bubbles.find((bubble) => {
    return slotId.startsWith(`${bubble.slotPrefix}.`);
  });
}

function _getBubbleNonBubbleObstacles(
  poseObstacles: readonly DialoguePoseObstacles[],
  mountAfterFrame: number,
): DialogueObstacle[] {
  return poseObstacles.flatMap((entry) => {
    return entry.frame > mountAfterFrame ? entry.nonBubbleObstacles : [];
  });
}

function _clearOneSlot(
  slot: TextSlot,
  options: ClearDialogueOptions,
  allOuterObstacles: readonly DialogueObstacle[],
): TextSlot {
  if (slot.policy === "single-line" || slot.text.trim().length === 0) {
    return _clampClearedSlot(slot);
  }
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const bands = getStockSlotLineBounds(slot);
  const bubble = _findContainingBubble(slot.slotId, options.bubbles);
  const slotBaseRect = bubble
    ? getIntersectedStockBounds(
        baseRect,
        getDialogueBubbleInteriorBounds(slot, bubble, options.cardRadius),
      )
    : baseRect;
  const obstacles = bubble
    ? _getBubbleNonBubbleObstacles(
        options.poseObstacles,
        bubble.mountAfterFrame,
      )
    : allOuterObstacles;
  const allRect = _clearBandsAgainstObstacles(bands, slotBaseRect, obstacles);
  return _clampClearedSlot({
    ...slot,
    availableBounds: allRect,
    ..._getSlotDiagnostic({
      slotId: slot.slotId,
      theme: options.theme,
      bands,
      baseRect: slotBaseRect,
      allRect,
      obstacles,
      fixedBoxPrefix: bubble?.slotPrefix,
    }),
  });
}

/**
 * Clears post-text-clearance `interpreted-case-dialogue` slots against rounded
 * bubbles, legend swatches, table, people, and animated gesture obstacles with
 * differential sketch and reveal-motion attribution.
 */
export function clearDialogueTextSlots(
  options: ClearDialogueOptions,
): TextSlot[] {
  const allOuterObstacles = options.poseObstacles.flatMap((entry) => {
    return [...entry.bubbleObstacles, ...entry.nonBubbleObstacles];
  });
  return options.slots.map((slot) => {
    return _clearOneSlot(slot, options, allOuterObstacles);
  });
}
