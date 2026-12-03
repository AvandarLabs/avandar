import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  SEALED_HANDOFF_ITEM,
  createSealedNeighbor,
  getSealedSlotDiagnostic,
  getSealedThemeMetrics,
  getSealedTimelineFromTheme,
} from "../SealedHandoffTextGeometry";
import { getSealedClearanceRelations } from "./getSealedClearanceRelations";
import {
  getSealedCopySlots,
  type SealedBuildContext,
} from "./getSealedCopySlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SealedHandoff.schema";

const STROKE_HALF = 0.5;

function _intersectCanvasPoses(
  initial: Readonly<StockTextRectangle>,
  offsets: ReadonlyArray<Readonly<{ deltaX: number; deltaY: number }>>,
): StockTextRectangle {
  return offsets.reduce<StockTextRectangle>((current, { deltaX, deltaY }) => {
    return getIntersectedStockBounds(current, {
      x: STOCK_TEXT_CANVAS.x - deltaX,
      y: STOCK_TEXT_CANVAS.y - deltaY,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
  }, initial);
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

function _getBriefSlots(
  context: Readonly<SealedBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, timeline } = context;
  const paperBounds: StockTextRectangle = {
    x: 24 + STROKE_HALF,
    y: 16 + STROKE_HALF,
    width: 488 - STROKE_HALF * 2,
    height: 246 - STROKE_HALF * 2,
  };
  const briefOffsets = timeline.map((pose) => {
    return {
      deltaX: pose.envelopeX,
      deltaY: pose.envelopeY + (pose.briefPaperY - 16),
    };
  });
  const availableBounds = _intersectCanvasPoses(paperBounds, briefOffsets);
  const diagnostic = getSealedSlotDiagnostic({
    theme,
    boxNeighbor: createSealedNeighbor("brief.paper", "sketch.box"),
    shapeNeighbor: createSealedNeighbor("envelope.flaps", "sketch.shape"),
    motionNeighbor: createSealedNeighbor("brief.slide", "motion.reveal.easing"),
  });
  return input.brief.map((item, index) => {
    return {
      ...getStockLabelSlot(
        theme,
        SEALED_HANDOFF_ITEM,
        ["brief", index, "line"],
        item.line,
        36,
        40 + index * 48,
        464,
        14,
        2,
      ),
      availableBounds,
      ...diagnostic,
    };
  });
}

function _getAddressAvailableBounds(
  baseSlot: Readonly<WrappedTextSlot>,
  envelopeCornerRadius: number,
  rowY: number,
  offsets: ReadonlyArray<Readonly<{ deltaX: number; deltaY: number }>>,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 536,
    height: 266,
    radius: envelopeCornerRadius,
    stroke: STROKE_HALF,
    top: 0,
  });
  const inner: StockTextRectangle = {
    x: STROKE_HALF + inset,
    y: STROKE_HALF,
    width: Math.max(0.01, 536 - (STROKE_HALF + inset) * 2),
    height: 266 - STROKE_HALF * 2,
  };
  const backing: StockTextRectangle = {
    x: 28,
    y: rowY - 16,
    width: 480,
    height: 40,
  };
  return _intersectCanvasPoses(
    getIntersectedStockBounds(backing, inner),
    offsets,
  );
}

function _buildAddressSlot(
  context: Readonly<SealedBuildContext>,
  row: Readonly<{ key: keyof Input["address"]; y: number }>,
  offsets: ReadonlyArray<Readonly<{ deltaX: number; deltaY: number }>>,
): WrappedTextSlot {
  const { input, theme, metrics } = context;
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SEALED_HANDOFF_ITEM,
      ["address", row.key],
      input.address[row.key],
      268,
      row.y,
      464,
      12,
      2,
    ),
    anchor: "middle",
  };
  return {
    ...baseSlot,
    availableBounds: _getAddressAvailableBounds(
      baseSlot,
      metrics.envelopeCornerRadius,
      row.y,
      offsets,
    ),
    ...getSealedSlotDiagnostic({
      theme,
      motionNeighbor: createSealedNeighbor(
        "envelope.body",
        "motion.travel.easing",
      ),
    }),
  };
}

function _getAddressSlots(
  context: Readonly<SealedBuildContext>,
): WrappedTextSlot[] {
  const offsets = context.timeline
    .filter((pose) => {
      return pose.showAddress;
    })
    .map(({ envelopeX, envelopeY }) => {
      return { deltaX: envelopeX, deltaY: envelopeY };
    });
  const rows: ReadonlyArray<
    Readonly<{ key: keyof Input["address"]; y: number }>
  > = [
    { key: "sender", y: 64 },
    { key: "recipient", y: 108 },
    ...(context.input.showExteriorReference
      ? [{ key: "reference" as const, y: 198 }]
      : []),
  ];
  return rows.map((row) => {
    return _buildAddressSlot(context, row, offsets);
  });
}

/**
 * Declares brief, exterior address, and state/example copy text slots for
 * `sealed-handoff` when `showLabels` is enabled, or an empty list when hidden.
 */
export function getSealedHandoffTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  if (!input.showLabels) {
    return [];
  }
  const context: SealedBuildContext = {
    input,
    theme,
    timeline: getSealedTimelineFromTheme(input, theme),
    metrics: getSealedThemeMetrics(theme),
  };
  const slots = [
    ..._getBriefSlots(context),
    ..._getAddressSlots(context),
    ...getSealedCopySlots(context),
  ];
  return withStockTextClearance(slots, getSealedClearanceRelations(input)).map(
    _clampClearedSlot,
  );
}
