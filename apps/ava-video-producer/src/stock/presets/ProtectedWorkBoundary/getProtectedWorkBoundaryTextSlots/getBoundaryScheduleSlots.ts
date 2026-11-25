import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  BOUNDARY_CARD_HEIGHT,
  BOUNDARY_HAND_RADIUS,
  BOUNDARY_ITEM,
  BOUNDARY_SLOT_BOTTOM,
  BOUNDARY_SLOT_TOP,
  BOUNDARY_UNIT_HALF_STROKE,
  createBoundaryBounds,
  createBoundaryNeighbor,
  doBoundaryIntervalsOverlap,
  getBoundarySlotDiagnostic,
  type BoundaryFramePose,
  type BoundaryThemeMetrics,
} from "../ProtectedWorkBoundaryTextGeometry";
import { getBoundaryObstacleClearedBounds } from "./getBoundaryObstacleBounds";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ProtectedWorkBoundary.schema";

type SlotBuildContext = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  timeline: readonly BoundaryFramePose[];
  metrics: Readonly<BoundaryThemeMetrics>;
};

type SlotVariantSpec = {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  y: number;
  maxLines: number;
};

function _getRequestCanvasBounds(
  timeline: readonly BoundaryFramePose[],
  settled: Readonly<BoundaryFramePose>,
): StockTextRectangle {
  const visible = timeline.filter((pose) => {
    return pose.requestVisible;
  });
  const effectivePoses = visible.length > 0 ? visible : [settled];
  return createBoundaryBounds({
    left: Math.max(
      0,
      ...effectivePoses.map((pose) => {
        return -(pose.requestX - settled.requestX);
      }),
    ),
    top: Math.max(
      0,
      ...effectivePoses.map((pose) => {
        return -(pose.requestY - settled.requestY);
      }),
    ),
    right: Math.min(
      STOCK_TEXT_CANVAS.width,
      ...effectivePoses.map((pose) => {
        return STOCK_TEXT_CANVAS.width - (pose.requestX - settled.requestX);
      }),
    ),
    bottom: Math.min(
      STOCK_TEXT_CANVAS.height,
      ...effectivePoses.map((pose) => {
        return STOCK_TEXT_CANVAS.height - (pose.requestY - settled.requestY);
      }),
    ),
  });
}

function _getRequestOuterContainerBounds(
  slot: WrappedTextSlot,
  input: Readonly<Input>,
  metrics: Readonly<BoundaryThemeMetrics>,
): StockTextRectangle {
  if (input.request.placement === "defer") {
    const trayInset = getRoundedRectInsetFromTextSlot({
      slot,
      width: 260,
      height: 125,
      radius: metrics.trayRadius,
      stroke: BOUNDARY_UNIT_HALF_STROKE,
      top: 75,
    });
    return createBoundaryBounds({
      left: 650 + BOUNDARY_UNIT_HALF_STROKE + trayInset,
      top: 75 + BOUNDARY_UNIT_HALF_STROKE,
      right: 910 - BOUNDARY_UNIT_HALF_STROKE - trayInset,
      bottom: 200 - BOUNDARY_UNIT_HALF_STROKE,
    });
  }
  const agreedIndex = input.slots.findIndex((candidate) => {
    return candidate.id === input.request.agreedSlotId;
  });
  const slotWidth = 860 / input.slots.length;
  const slotX = 50 + agreedIndex * slotWidth;
  return createBoundaryBounds({
    left: slotX + BOUNDARY_UNIT_HALF_STROKE,
    top: BOUNDARY_SLOT_TOP + BOUNDARY_UNIT_HALF_STROKE,
    right: slotX + slotWidth - BOUNDARY_UNIT_HALF_STROKE,
    bottom: BOUNDARY_SLOT_BOTTOM - BOUNDARY_UNIT_HALF_STROKE,
  });
}

function _getRequestContainerBounds(
  slot: WrappedTextSlot,
  input: Readonly<Input>,
  settled: Readonly<BoundaryFramePose>,
  metrics: Readonly<BoundaryThemeMetrics>,
): StockTextRectangle {
  const cardInset = getRoundedRectInsetFromTextSlot({
    slot,
    width: settled.requestWidth,
    height: BOUNDARY_CARD_HEIGHT,
    radius: metrics.cardRadius,
    stroke: BOUNDARY_UNIT_HALF_STROKE,
    top: settled.requestY,
  });
  const hitsHandY = getStockSlotLineBounds(slot).some((band) => {
    return doBoundaryIntervalsOverlap(
      band.yMin,
      band.yMax,
      settled.requestY + 12 - BOUNDARY_HAND_RADIUS,
      settled.requestY + 12 + BOUNDARY_HAND_RADIUS,
    );
  });
  const cardBounds = createBoundaryBounds({
    left: Math.max(
      settled.requestX + BOUNDARY_UNIT_HALF_STROKE + cardInset,
      hitsHandY ? settled.requestX + BOUNDARY_HAND_RADIUS : 0,
    ),
    top: settled.requestY + BOUNDARY_UNIT_HALF_STROKE,
    right:
      settled.requestX +
      settled.requestWidth -
      BOUNDARY_UNIT_HALF_STROKE -
      cardInset,
    bottom: settled.requestY + BOUNDARY_CARD_HEIGHT - BOUNDARY_UNIT_HALF_STROKE,
  });
  return getIntersectedStockBounds(
    cardBounds,
    _getRequestOuterContainerBounds(slot, input, metrics),
  );
}

/** Declares the moving request card label at its settled pose. */
export function getBoundaryRequestSlot(
  context: Readonly<SlotBuildContext>,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const settled = timeline[timeline.length - 1];
  const baseSlot = getStockLabelSlot(
    theme,
    BOUNDARY_ITEM,
    ["request", "label"],
    input.request.label,
    settled.requestX + 7,
    settled.requestY + 20,
    settled.requestWidth - 14,
    12,
    5,
  );
  const containerBounds = _getRequestContainerBounds(
    baseSlot,
    input,
    settled,
    metrics,
  );
  const canvasBounds = _getRequestCanvasBounds(timeline, settled);
  return {
    ...baseSlot,
    availableBounds: getIntersectedStockBounds(containerBounds, canvasBounds),
    ...getBoundarySlotDiagnostic({
      theme,
      boxNeighbor: createBoundaryNeighbor("request.card", "sketch.box"),
      shapeNeighbor: createBoundaryNeighbor("worker.arm", "sketch.shape"),
      motionNeighbor: createBoundaryNeighbor(
        "request.travel",
        "motion.travel.easing",
      ),
    }),
  };
}

function _getSlotVariantDiagnostic(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  slotIndex: number,
): ReturnType<typeof getBoundarySlotDiagnostic> {
  return getBoundarySlotDiagnostic({
    theme,
    boxNeighbor: createBoundaryNeighbor(
      `slots.${slotIndex}.body`,
      "sketch.box",
    ),
    shapeNeighbor:
      input.request.placement === "reschedule"
        ? createBoundaryNeighbor("request.link", "sketch.shape")
        : undefined,
    motionNeighbor: createBoundaryNeighbor(
      `slots.${slotIndex}.reveal`,
      "motion.travel.easing",
    ),
  });
}

function _createSlotLabelVariant(
  context: Readonly<SlotBuildContext>,
  slotIndex: number,
  spec: Readonly<SlotVariantSpec>,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const slotWidth = 860 / input.slots.length;
  const slotX = 50 + slotIndex * slotWidth;
  const baseSlot = {
    ...getStockLabelSlot(
      theme,
      BOUNDARY_ITEM,
      spec.fieldPath,
      spec.text,
      slotX + 8,
      spec.y,
      slotWidth - 16,
      12,
      spec.maxLines,
    ),
    slotId: spec.slotId,
  };
  return {
    ...baseSlot,
    availableBounds: getBoundaryObstacleClearedBounds({
      slot: baseSlot,
      initial: {
        left: slotX + BOUNDARY_UNIT_HALF_STROKE,
        top: BOUNDARY_SLOT_TOP + BOUNDARY_UNIT_HALF_STROKE,
        right: slotX + slotWidth - BOUNDARY_UNIT_HALF_STROKE,
        bottom: BOUNDARY_SLOT_BOTTOM - BOUNDARY_UNIT_HALF_STROKE,
      },
      staticObstacles: [],
      timeline,
      input,
      metrics,
      requiresSlotsVisible: true,
      requiresDispositionVisible: false,
    }),
    ..._getSlotVariantDiagnostic(input, theme, slotIndex),
  };
}

/** Declares per-block label, kind, and optional work-commitment slots. */
export function getBoundaryScheduleSlots(
  context: Readonly<SlotBuildContext>,
): WrappedTextSlot[] {
  const { input } = context;
  return input.slots.flatMap((slot, index) => {
    const items: WrappedTextSlot[] = [];
    if (input.showSlotLabels) {
      items.push(
        _createSlotLabelVariant(context, index, {
          slotId: `slots.${index}.label`,
          fieldPath: ["slots", index, "label"],
          text: slot.label,
          y: 230,
          maxLines: 5,
        }),
      );
    }
    items.push(
      _createSlotLabelVariant(context, index, {
        slotId: `slots.${index}.kind`,
        fieldPath: ["labels", slot.kind],
        text: input.labels[slot.kind],
        y: 310,
        maxLines: 6,
      }),
    );
    if (slot.workLabel !== null) {
      items.push(
        _createSlotLabelVariant(context, index, {
          slotId: `slots.${index}.workLabel`,
          fieldPath: ["slots", index, "workLabel"],
          text: slot.workLabel,
          y: 425,
          maxLines: 5,
        }),
      );
    }
    return items;
  });
}
