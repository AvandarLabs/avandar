import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  createContactNeighbor,
  getContactSlotDiagnostic,
  type ContactSlotDiagnostic,
} from "../ContactWindowOverlapTextGeometry";
import {
  getContactPoseObstacles,
  type ContactObstacle,
} from "./getContactObstacles";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ContactSlotContext } from "./getContactSettingAndAxisSlots";

type ContactObstacleSets = Readonly<{
  all: readonly ContactObstacle[];
  ledger: readonly ContactObstacle[];
  byRibbon: ReadonlyMap<number, readonly ContactObstacle[]>;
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

function _getSlotBands(slot: TextSlot): StockObstacleBox[] {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  return getStockSlotLineBounds(slot);
}

function _selectSlotObstacles(
  slotId: string,
  sets: ContactObstacleSets,
): Readonly<{ obstacles: readonly ContactObstacle[]; isRevealGated: boolean }> {
  const ribbonMatch = slotId.match(/^records\.(\d+)\.label$/);
  if (ribbonMatch) {
    return {
      obstacles: sets.byRibbon.get(Number(ribbonMatch[1])) ?? sets.all,
      isRevealGated: true,
    };
  }
  if (slotId.startsWith("ledger.")) {
    return { obstacles: sets.ledger, isRevealGated: true };
  }
  return { obstacles: sets.all, isRevealGated: false };
}

function _doesTighten(
  bands: readonly StockObstacleBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly ContactObstacle[],
  predicate: (obstacle: ContactObstacle) => boolean,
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
  context: Readonly<ContactSlotContext>,
  bands: readonly StockObstacleBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly ContactObstacle[],
  isRevealGated: boolean,
): ContactSlotDiagnostic | undefined {
  const hasBox = _doesTighten(bands, baseRect, obstacles, (obstacle) => {
    return obstacle.kind === "box";
  });
  const hasShape = _doesTighten(bands, baseRect, obstacles, (obstacle) => {
    return obstacle.kind === "shape";
  });
  const hasReveal =
    isRevealGated ||
    _doesTighten(bands, baseRect, obstacles, (obstacle) => {
      return Boolean(obstacle.isReveal);
    });
  const hasTravel = _doesTighten(bands, baseRect, obstacles, (obstacle) => {
    return Boolean(obstacle.isTravel);
  });
  const motionKinds: ReadonlyArray<"reveal" | "travel"> = [
    ...(hasReveal ? (["reveal"] as const) : []),
    ...(hasTravel ? (["travel"] as const) : []),
  ];
  return getContactSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: hasBox
      ? createContactNeighbor(slotId, "sketch.box")
      : undefined,
    shapeNeighbor: hasShape
      ? createContactNeighbor(slotId, "sketch.shape")
      : undefined,
    motionKinds: motionKinds.length > 0 ? motionKinds : undefined,
    motionNeighbor:
      motionKinds.length > 0
        ? createContactNeighbor(
            slotId,
            hasTravel ? "motion.travel.easing" : "motion.reveal.easing",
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
  context: Readonly<ContactSlotContext>,
  sets: ContactObstacleSets,
): TextSlot {
  if (slot.text.trim().length === 0) {
    return slot;
  }
  const { obstacles, isRevealGated } = _selectSlotObstacles(slot.slotId, sets);
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const bands = _getSlotBands(slot);
  const cleared = getBoundsClearedOfObstacles({
    bands,
    initial: _createEdgesFromRect(baseRect),
    obstacles,
  });
  return {
    ...slot,
    ...(slot.policy === "single-line" ? { width: cleared.width } : {}),
    availableBounds: cleared,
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
 * Clears post-text-clearance `contact-window-overlap` slots against active
 * building, axis, stencil, ribbon, and overlap-band obstacles with
 * differential geometry attribution.
 */
export function clearContactTextSlots(
  slots: readonly TextSlot[],
  context: Readonly<ContactSlotContext>,
): TextSlot[] {
  const { input, metrics, timeline } = context;
  const sets: ContactObstacleSets = {
    all: getContactPoseObstacles(input, metrics, timeline),
    ledger: getContactPoseObstacles(
      input,
      metrics,
      timeline.filter((pose) => {
        return pose.ledgerVisible;
      }),
    ),
    byRibbon: new Map(
      input.records.map((_record, index) => {
        const poses = timeline.filter((pose) => {
          return pose.ribbonVisible[index];
        });
        return [index, getContactPoseObstacles(input, metrics, poses)];
      }),
    ),
  };
  return slots
    .map((slot) => {
      return _clearOneSlot(slot, context, sets);
    })
    .map(_clampClearedSlot);
}
