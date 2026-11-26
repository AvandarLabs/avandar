import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  createComputeNeighbor,
  getComputeSlotDiagnostic,
  type ComputeSlotDiagnostic,
} from "../ComputeCapacityConsolidationTextGeometry";
import {
  getComputeDynamicObstacles,
  type ComputeObstacle,
} from "./getComputeObstacles";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ComputeSlotContext } from "./getComputeChromeSlots";

type ComputeObstacleSets = Readonly<{
  all: readonly ComputeObstacle[];
  before: readonly ComputeObstacle[];
  after: readonly ComputeObstacle[];
  action: readonly ComputeObstacle[];
  empty: readonly ComputeObstacle[];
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

function _selectSlotObstacles(
  slotId: string,
  sets: ComputeObstacleSets,
): Readonly<{ obstacles: readonly ComputeObstacle[]; isRevealGated: boolean }> {
  if (slotId === "copy.before") {
    return { obstacles: sets.before, isRevealGated: false };
  }
  if (slotId === "copy.after") {
    return { obstacles: sets.after, isRevealGated: false };
  }
  if (slotId === "decision.actionLabel") {
    return { obstacles: sets.action, isRevealGated: true };
  }
  if (slotId === "summary.occupied" || slotId.endsWith(".emptyState")) {
    return { obstacles: sets.empty, isRevealGated: true };
  }
  return { obstacles: sets.all, isRevealGated: false };
}

function _doesTighten(
  bands: readonly StockObstacleBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly ComputeObstacle[],
  predicate: (obstacle: ComputeObstacle) => boolean,
): boolean {
  return !_boundsMatch(
    baseRect,
    getBoundsClearedOfObstacles({
      bands,
      initial: _createEdgesFromRect(baseRect),
      obstacles: obstacles.filter(predicate),
    }),
  );
}

function _getDifferentialDiagnostic(
  slotId: string,
  context: Readonly<ComputeSlotContext>,
  bands: readonly StockObstacleBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly ComputeObstacle[],
  isRevealGated: boolean,
): ComputeSlotDiagnostic | undefined {
  const hasBox = _doesTighten(bands, baseRect, obstacles, (obstacle) => {
    return obstacle.kind === "box";
  });
  const hasShape = _doesTighten(bands, baseRect, obstacles, (obstacle) => {
    return obstacle.kind === "shape";
  });
  const hasReveal =
    isRevealGated ||
    _doesTighten(bands, baseRect, obstacles, (obstacle) => {
      return obstacle.motion === "reveal";
    });
  const hasTravel = _doesTighten(bands, baseRect, obstacles, (obstacle) => {
    return obstacle.motion === "travel";
  });
  const motionKinds: ReadonlyArray<"reveal" | "travel"> = [
    ...(hasReveal ? (["reveal"] as const) : []),
    ...(hasTravel ? (["travel"] as const) : []),
  ];
  return getComputeSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: hasBox
      ? createComputeNeighbor(slotId, "sketch.box")
      : undefined,
    shapeNeighbor: hasShape
      ? createComputeNeighbor(slotId, "sketch.shape")
      : undefined,
    motionKinds: motionKinds.length > 0 ? motionKinds : undefined,
    motionNeighbor:
      motionKinds.length > 0
        ? createComputeNeighbor(
            slotId,
            hasReveal ? "motion.reveal.easing" : "motion.travel.easing",
          )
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
  context: Readonly<ComputeSlotContext>,
  sets: ComputeObstacleSets,
): TextSlot {
  if (slot.policy === "single-line" || slot.text.trim().length === 0) {
    return slot;
  }
  const { obstacles, isRevealGated } = _selectSlotObstacles(slot.slotId, sets);
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const bands = getStockSlotLineBounds(slot);
  return {
    ...slot,
    availableBounds: getBoundsClearedOfObstacles({
      bands,
      initial: _createEdgesFromRect(baseRect),
      obstacles,
    }),
    ..._getDifferentialDiagnostic(
      slot.slotId,
      context,
      bands,
      baseRect,
      obstacles,
      isRevealGated,
    ),
  };
}

/**
 * Clears post-text-clearance `compute-capacity-consolidation` slots against
 * active bay, guide, job, and swatch obstacles with differential attribution.
 */
export function clearComputeTextSlots(
  slots: readonly TextSlot[],
  context: Readonly<ComputeSlotContext>,
): TextSlot[] {
  const { input, metrics, timeline } = context;
  const sets: ComputeObstacleSets = {
    all: getComputeDynamicObstacles(input, metrics, timeline),
    before: getComputeDynamicObstacles(input, metrics, timeline.slice(0, 108)),
    after: getComputeDynamicObstacles(input, metrics, timeline.slice(108)),
    action: getComputeDynamicObstacles(
      input,
      metrics,
      timeline.filter((pose) => {
        return pose.actionVisible;
      }),
    ),
    empty: getComputeDynamicObstacles(
      input,
      metrics,
      timeline.filter((pose) => {
        return pose.frame >= 108 && pose.summaryVisible;
      }),
    ),
  };
  return slots
    .map((slot) => {
      return _clearOneSlot(slot, context, sets);
    })
    .map(_clampClearedSlot);
}
