import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockRawSlot,
} from "../../../primitives/stockTextSlots";
import {
  REVENUE_SHARE_ITEM,
  REVENUE_STRIP_WIDTH,
  REVENUE_UNIT_HALF_STROKE,
  buildRevenueAmountLabel,
  createRevenueBounds,
  createRevenueNeighbor,
  getRevenueLineBands,
  getRevenuePeriodAmounts,
  getRevenuePeriodOrigin,
  getRevenueSlotDiagnostic,
  type RevenueBox,
  type RevenueOrigin,
} from "../RevenueShareTextGeometry";
import {
  getRevenueAmountBounds,
  getRevenueHorizontalObstacleRight,
} from "./getRevenueAmountBounds";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../TermLimitedRevenueShare.schema";

const PORTION_FIELD_NAMES = [
  "operatingOutflowMinor",
  "rateBasisPoints",
  "receiptsMinor",
] as const;

type PeriodAmountContext = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  periodIndex: number;
  origin: Readonly<RevenueOrigin>;
  termBoxes: readonly RevenueBox[];
  diagnostic: ReturnType<typeof getRevenueSlotDiagnostic>;
};

function _createPeriodAmountSlot(
  context: Readonly<PeriodAmountContext>,
  amount: number,
  portion: number,
): SingleLineTextSlot {
  const { input, theme, periodIndex, origin, termBoxes } = context;
  const fieldPath =
    portion === 1
      ? ["arrangement", PORTION_FIELD_NAMES[portion]]
      : ["periods", periodIndex, PORTION_FIELD_NAMES[portion]];
  const baseSlot = getStockRawSlot(theme, {
    item: REVENUE_SHARE_ITEM,
    slotId: `periods.${periodIndex}.amounts.${portion}`,
    fieldPath,
    text: buildRevenueAmountLabel(amount, input.money.minorUnitsPerUnit),
    x: origin.x + 18 + portion * 115,
    y: origin.y + 110,
    width: STOCK_TEXT_CANVAS.width,
    anchor: "start",
    nativeAttributes: true,
  });
  const availableBounds = getRevenueAmountBounds({
    slot: baseSlot,
    portion,
    input,
    periodIndex,
    origin,
    termBoxes,
  });
  return {
    ...baseSlot,
    width: availableBounds.width,
    availableBounds,
    ...context.diagnostic,
  };
}

function _createPeriodLabelSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  periodIndex: number,
  origin: Readonly<RevenueOrigin>,
  termBoxes: readonly RevenueBox[],
): WrappedTextSlot {
  const baseSlot = getStockLabelSlot(
    theme,
    REVENUE_SHARE_ITEM,
    ["periods", periodIndex, "label"],
    input.periods[periodIndex].label,
    origin.x,
    origin.y,
    REVENUE_STRIP_WIDTH,
    14,
    3,
  );
  const rightLimit = getRevenueHorizontalObstacleRight(
    getRevenueLineBands(baseSlot),
    termBoxes,
    origin.x,
    STOCK_TEXT_CANVAS.width,
  );
  return {
    ...baseSlot,
    availableBounds: createRevenueBounds({
      left: 0,
      top: 0,
      right: rightLimit,
      bottom: origin.y + 45 - REVENUE_UNIT_HALF_STROKE,
    }),
    ...getRevenueSlotDiagnostic({
      theme,
      boxNeighbor: createRevenueNeighbor(
        `periods.${periodIndex}.strip`,
        "sketch.box",
      ),
      motionNeighbor: createRevenueNeighbor(
        `periods.${periodIndex}.reveal`,
        "motion.travel.easing",
      ),
    }),
  };
}

function _createPeriodAmountDiagnostic(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  periodIndex: number,
): ReturnType<typeof getRevenueSlotDiagnostic> {
  const needsShapeGuard =
    (input.arrangementLayout === "stacked" && periodIndex === 1) ||
    input.arrangementLayout === "side-by-side";
  return getRevenueSlotDiagnostic({
    theme,
    boxNeighbor: createRevenueNeighbor(
      `periods.${periodIndex}.strip`,
      "sketch.box",
    ),
    shapeNeighbor: needsShapeGuard
      ? createRevenueNeighbor(
          `periods.${periodIndex}.rulerOrTerm`,
          "sketch.shape",
        )
      : undefined,
    motionNeighbor: createRevenueNeighbor(
      `periods.${periodIndex}.reveal`,
      "motion.travel.easing",
    ),
  });
}

function _createOnePeriodSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  termBoxes: readonly RevenueBox[],
  periodIndex: number,
): TextSlot[] {
  const period = input.periods[periodIndex];
  const origin = getRevenuePeriodOrigin(input.arrangementLayout, periodIndex);
  const labelSlot = _createPeriodLabelSlot(
    input,
    theme,
    periodIndex,
    origin,
    termBoxes,
  );
  if (!input.showAmounts) {
    return [labelSlot];
  }
  const { amounts } = getRevenuePeriodAmounts(
    period,
    input.arrangement.rateBasisPoints,
  );
  const amountContext: PeriodAmountContext = {
    input,
    theme,
    periodIndex,
    origin,
    termBoxes,
    diagnostic: _createPeriodAmountDiagnostic(input, theme, periodIndex),
  };
  return [
    labelSlot,
    ...amounts.map((amount, portion) => {
      return _createPeriodAmountSlot(amountContext, amount, portion);
    }),
  ];
}

/**
 * Declares both period labels and optional minor-unit amount slots with exact
 * strip, dot, ruler, and term-handle clearance bounds.
 */
export function getRevenuePeriodSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  termBoxes: readonly RevenueBox[],
): TextSlot[] {
  return input.periods.flatMap((_period, periodIndex) => {
    return _createOnePeriodSlots(input, theme, termBoxes, periodIndex);
  });
}
