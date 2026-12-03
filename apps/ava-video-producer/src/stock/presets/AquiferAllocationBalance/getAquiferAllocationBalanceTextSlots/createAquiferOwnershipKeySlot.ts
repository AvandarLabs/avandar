import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  AQUIFER_ITEM,
  createAquiferNeighbor,
  getAquiferSlotDiagnostic,
  type AquiferThemeMetrics,
} from "../AquiferAllocationBalanceTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";

type OwnershipKeyContext = {
  theme: ResolvedVideoTheme;
  metrics: Readonly<AquiferThemeMetrics>;
};

type OwnershipKeyOptions = {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  keyNumber: number;
  cx: number;
  cy: number;
  includeBoxNeighbor?: boolean;
  includeMotionNeighbor?: boolean;
};

function _getCircleInnerBounds(
  slot: WrappedTextSlot,
  cx: number,
  cy: number,
  strokeHalf: number,
): StockTextRectangle {
  const innerRadius = Math.max(0.01, 10 - strokeHalf);
  const paint = getStockTextPaint(slot);
  const maxDy = paint
    ? Math.max(Math.abs(paint.yMin - cy), Math.abs(paint.yMax - cy))
    : 0;
  const chordHalf =
    maxDy < innerRadius
      ? Math.floor(Math.sqrt(innerRadius ** 2 - maxDy ** 2) * 64) / 64
      : 0.005;
  return getIntersectedStockBounds(STOCK_TEXT_CANVAS, {
    x: cx - chordHalf,
    y: cy - innerRadius,
    width: Math.max(0.01, chordHalf * 2),
    height: Math.max(0.01, innerRadius * 2),
  });
}

function _getOwnershipKeyDiagnostic(
  theme: ResolvedVideoTheme,
  options: Readonly<OwnershipKeyOptions>,
): ReturnType<typeof getAquiferSlotDiagnostic> {
  return getAquiferSlotDiagnostic({
    theme,
    boxNeighbor: options.includeBoxNeighbor
      ? createAquiferNeighbor("unallocated.bar", "sketch.box")
      : undefined,
    shapeNeighbor: createAquiferNeighbor("ownership.badge", "sketch.shape"),
    motionNeighbor: options.includeMotionNeighbor
      ? createAquiferNeighbor("aquifer.flows", "motion.travel.easing")
      : undefined,
  });
}

/** Creates one checked ownership-key numeral inside its circular badge. */
export function createAquiferOwnershipKeySlot(
  context: Readonly<OwnershipKeyContext>,
  options: Readonly<OwnershipKeyOptions>,
): WrappedTextSlot {
  const { theme, metrics } = context;
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      AQUIFER_ITEM,
      options.fieldPath,
      String(options.keyNumber),
      options.cx,
      options.cy + 4,
      18,
      12,
      1,
    ),
    slotId: options.slotId,
    anchor: "middle",
    breakLongWords: false,
  };
  return {
    ...baseSlot,
    availableBounds: _getCircleInnerBounds(
      baseSlot,
      options.cx,
      options.cy,
      metrics.hairlineStrokeHalf,
    ),
    ..._getOwnershipKeyDiagnostic(theme, options),
  };
}
