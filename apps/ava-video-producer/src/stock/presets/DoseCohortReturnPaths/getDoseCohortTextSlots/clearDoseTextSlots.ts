import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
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
  createDoseNeighbor,
  getDoseSlotDiagnostic,
  type DoseSlotDiagnostic,
} from "../DoseCohortReturnPathsTextGeometry";
import {
  getDoseVisitColumnObstacles,
  type DoseObstacle,
} from "./getDoseObstacleBoxes";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { DoseBuildContext } from "./getDoseVisitSlots";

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

function _getVisitIndexFromSlotId(slotId: string): number | undefined {
  const match = slotId.match(/^visits\.(\d+)\.(label|fraction)$/);
  return match ? Number(match[1]) : undefined;
}

function _getInitialVisitRect(
  baseRect: Readonly<StockTextRectangle>,
  context: DoseBuildContext,
  visitIndex: number,
): StockTextRectangle {
  const shifts = context.timeline.map((pose) => {
    return pose.visitShifts[visitIndex];
  });
  const shiftedCanvas: StockTextRectangle = {
    x: STOCK_TEXT_CANVAS.x - Math.min(...shifts),
    y: STOCK_TEXT_CANVAS.y,
    width: STOCK_TEXT_CANVAS.width - Math.max(...shifts) + Math.min(...shifts),
    height: STOCK_TEXT_CANVAS.height,
  };
  return getIntersectedStockBounds(baseRect, shiftedCanvas);
}

function _doesTighten(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly DoseObstacle[],
  predicate: (obstacle: DoseObstacle) => boolean,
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
  context: DoseBuildContext,
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly DoseObstacle[],
  isTravelGated: boolean,
): DoseSlotDiagnostic | undefined {
  const staticRect = getBoundsClearedOfObstacles({
    bands,
    initial: _createEdgesFromRect(baseRect),
    obstacles: obstacles.filter((obstacle) => {
      return obstacle.motion === undefined;
    }),
  });
  const hasShape = _doesTighten(bands, baseRect, obstacles, (obstacle) => {
    return obstacle.kind === "shape";
  });
  const hasTravel =
    isTravelGated ||
    _doesTighten(bands, staticRect, obstacles, (obstacle) => {
      return obstacle.motion === "travel";
    });
  return getDoseSlotDiagnostic({
    theme: context.theme,
    shapeNeighbor: hasShape
      ? createDoseNeighbor(slotId, "sketch.shape")
      : undefined,
    motionNeighbor: hasTravel
      ? createDoseNeighbor(slotId, "motion.travel.easing")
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

function _clearOneSlot(slot: TextSlot, context: DoseBuildContext): TextSlot {
  if (slot.text.trim().length === 0) {
    return slot;
  }
  const visitIndex = _getVisitIndexFromSlotId(slot.slotId);
  const rawBase = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const baseRect =
    visitIndex !== undefined
      ? _getInitialVisitRect(rawBase, context, visitIndex)
      : rawBase;
  const obstacles =
    visitIndex !== undefined
      ? getDoseVisitColumnObstacles(
          context.input,
          context.timeline,
          context.metrics,
          visitIndex,
        )
      : context.obstacles;
  const bands = _getSlotBands(slot);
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
      visitIndex !== undefined,
    ),
  };
}

/**
 * Clears post-text-clearance `dose-cohort-return-paths` slots against static
 * tracks, marks, moving arches, and participants with differential attribution.
 */
export function clearDoseTextSlots(
  slots: readonly TextSlot[],
  context: DoseBuildContext,
): TextSlot[] {
  return slots
    .map((slot) => {
      return _clearOneSlot(slot, context);
    })
    .map(_clampClearedSlot);
}
