import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockRawSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  BENEFIT_ITEM,
  createBenefitNeighbor,
  getBenefitSlotDiagnostic,
} from "../BenefitShortfallCorrectionTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../BenefitShortfallCorrection.schema";

const QUANTITIES = ["stated", "received", "correction", "unresolved"] as const;
const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

function _getPaymentTotals(input: Readonly<Input>): readonly number[] {
  return input.payments.reduce(
    (sum, payment) => {
      return [
        sum[0] + payment.statedUnits,
        sum[1] + payment.receivedUnits,
        sum[2] + payment.correctionUnits,
        sum[3] +
          payment.statedUnits -
          payment.receivedUnits -
          payment.correctionUnits,
      ];
    },
    [0, 0, 0, 0],
  );
}

function _getPaintBands(slot: SingleLineTextSlot): StockObstacleBox[] {
  const paint = getStockTextPaint(slot);
  return paint
    ? [
        {
          xMin: paint.xMin,
          xMax: paint.xMax,
          yMin: paint.yMin,
          yMax: paint.yMax,
        },
      ]
    : [];
}

function _buildTotalSlot(
  theme: ResolvedVideoTheme,
  quantity: (typeof QUANTITIES)[number],
  index: number,
  total: number,
  obstacles: readonly StockObstacleBox[],
): SingleLineTextSlot {
  const baseSlot = getStockRawSlot(theme, {
    item: BENEFIT_ITEM,
    slotId: `totals.${quantity}`,
    fieldPath: ["payments"],
    roleName: "body",
    nativeAttributes: true,
    text: String(total),
    x: 76 + index * 224,
    y: 258,
    width: STOCK_TEXT_CANVAS.width,
    anchor: "start",
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: _getPaintBands(baseSlot),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...getBenefitSlotDiagnostic({
      theme,
      boxNeighbor: createBenefitNeighbor("payment.tray", "sketch.box"),
      shapeNeighbor: createBenefitNeighbor("payment.pointer", "sketch.shape"),
      motionNeighbor: createBenefitNeighbor(
        "payment.tokens",
        "motion.travel.easing",
      ),
    }),
  };
}

function _getLegendMotionNeighbor(
  showTotals: boolean,
  quantity: (typeof QUANTITIES)[number],
  hasCorrection: boolean,
): ReturnType<typeof createBenefitNeighbor> | undefined {
  if (quantity === "unresolved" && hasCorrection) {
    return createBenefitNeighbor("correction.hand", "motion.travel.easing");
  }
  return !showTotals && quantity !== "stated"
    ? createBenefitNeighbor("payment.tokens", "motion.travel.easing")
    : undefined;
}

function _buildLegendLabelSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  quantity: (typeof QUANTITIES)[number],
  index: number,
  hasCorrection: boolean,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const labelBase = getStockLabelSlot(
    theme,
    BENEFIT_ITEM,
    ["labels", quantity],
    input.labels[quantity],
    76 + index * 224,
    200,
    192,
    12,
    3,
  );
  const hasShape =
    quantity !== "unresolved" || hasCorrection || !input.showTotals;
  return {
    ...labelBase,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(labelBase),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...getBenefitSlotDiagnostic({
      theme,
      boxNeighbor: createBenefitNeighbor("legend.swatch", "sketch.box"),
      shapeNeighbor: hasShape
        ? createBenefitNeighbor("payment.pointer", "sketch.shape")
        : undefined,
      motionNeighbor: _getLegendMotionNeighbor(
        input.showTotals,
        quantity,
        hasCorrection,
      ),
    }),
  };
}

/** Declares legend key labels and optional body-role quantity total slots. */
export function getBenefitLegendSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
): TextSlot[] {
  const totals = _getPaymentTotals(input);
  const hasCorrection = input.payments.some((payment) => {
    return payment.correctionUnits > 0;
  });
  return QUANTITIES.flatMap((quantity, index) => {
    const labelSlot = _buildLegendLabelSlot(
      input,
      theme,
      quantity,
      index,
      hasCorrection,
      obstacles,
    );
    return input.showTotals
      ? [
          labelSlot,
          _buildTotalSlot(theme, quantity, index, totals[index], obstacles),
        ]
      : [labelSlot];
  });
}
