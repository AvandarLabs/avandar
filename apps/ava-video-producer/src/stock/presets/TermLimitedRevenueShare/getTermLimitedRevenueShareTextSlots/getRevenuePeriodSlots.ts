import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockRawSlot,
} from "../../../primitives/stockTextSlots";
import {
  REVENUE_DOT_RADIUS,
  REVENUE_SHARE_ITEM,
  REVENUE_STRIP_WIDTH,
  REVENUE_UNIT_HALF_STROKE,
  buildRevenueAmountLabel,
  createRevenueBounds,
  createRevenueNeighbor,
  doRevenueIntervalsOverlap,
  getRevenueLineBands,
  getRevenuePeriodAmounts,
  getRevenuePeriodOrigin,
  getRevenueSlotDiagnostic,
  type RevenueBox,
  type RevenueOrigin,
} from "../RevenueShareTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../TermLimitedRevenueShare.schema";

const RULER_TOP = 450 - REVENUE_UNIT_HALF_STROKE;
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

function _getHorizontalObstacleRight(
  bands: readonly RevenueBox[],
  obstacles: readonly RevenueBox[],
  anchorX: number,
  initialRight: number,
): number {
  return bands.reduce((limit, band) => {
    return obstacles.reduce((currentLimit, obstacle) => {
      if (
        !doRevenueIntervalsOverlap(
          band.yMin,
          band.yMax,
          obstacle.yMin,
          obstacle.yMax,
        ) ||
        obstacle.xMin < anchorX
      ) {
        return currentLimit;
      }
      return Math.min(currentLimit, obstacle.xMin);
    }, limit);
  }, initialRight);
}

function _getVerticalObstacleBottom(
  bands: readonly RevenueBox[],
  obstacles: readonly RevenueBox[],
  anchorY: number,
  initialBottom: number,
): number {
  return bands.reduce((limit, band) => {
    return obstacles.reduce((currentLimit, obstacle) => {
      if (
        !doRevenueIntervalsOverlap(
          band.xMin,
          band.xMax,
          obstacle.xMin,
          obstacle.xMax,
        ) ||
        obstacle.yMin < anchorY
      ) {
        return currentLimit;
      }
      return Math.min(currentLimit, obstacle.yMin);
    }, limit);
  }, initialBottom);
}

function _getAmountRightObstacles(
  portion: number,
  context: Readonly<PeriodAmountContext>,
): RevenueBox[] {
  const { input, periodIndex, origin, termBoxes } = context;
  const dotCenterY = origin.y + 105;
  const nextDotBox: RevenueBox[] =
    portion < 2
      ? [
          {
            xMin: origin.x + 8 + (portion + 1) * 115 - REVENUE_DOT_RADIUS,
            xMax: origin.x + 8 + (portion + 1) * 115 + REVENUE_DOT_RADIUS,
            yMin: dotCenterY - REVENUE_DOT_RADIUS,
            yMax: dotCenterY + REVENUE_DOT_RADIUS,
          },
        ]
      : [];
  const sidePeriodBox: RevenueBox[] =
    input.arrangementLayout === "side-by-side" && periodIndex === 0
      ? [
          {
            xMin: 540 - REVENUE_UNIT_HALF_STROKE,
            xMax: 880 + REVENUE_UNIT_HALF_STROKE,
            yMin: 240 - REVENUE_UNIT_HALF_STROKE,
            yMax: 280 + REVENUE_UNIT_HALF_STROKE,
          },
          {
            xMin: 548 - REVENUE_DOT_RADIUS,
            xMax: 548 + REVENUE_DOT_RADIUS,
            yMin: 300 - REVENUE_DOT_RADIUS,
            yMax: 300 + REVENUE_DOT_RADIUS,
          },
        ]
      : [];
  return [...nextDotBox, ...sidePeriodBox, ...termBoxes];
}

function _getAmountBottomObstacles(
  context: Readonly<PeriodAmountContext>,
): RevenueBox[] {
  const { input, periodIndex, termBoxes } = context;
  const hasRulerBelow =
    (periodIndex === 1 && input.arrangementLayout === "stacked") ||
    (periodIndex === 0 && input.arrangementLayout === "side-by-side");
  const rulerBox: RevenueBox[] = hasRulerBelow
    ? [{ xMin: 79.5, xMax: 420.5, yMin: RULER_TOP, yMax: 463 }]
    : [];
  return [...rulerBox, ...termBoxes];
}

function _getAmountSlotBounds(
  slot: SingleLineTextSlot,
  portion: number,
  context: Readonly<PeriodAmountContext>,
): StockTextRectangle {
  const { origin } = context;
  const bands = getRevenueLineBands(slot);
  const dotCenterY = origin.y + 105;
  const ownDotRight = origin.x + 8 + portion * 115 + REVENUE_DOT_RADIUS;
  const hitsOwnDotY = bands.some((band) => {
    return doRevenueIntervalsOverlap(
      band.yMin,
      band.yMax,
      dotCenterY - REVENUE_DOT_RADIUS,
      dotCenterY + REVENUE_DOT_RADIUS,
    );
  });
  return createRevenueBounds({
    left: hitsOwnDotY ? Math.max(0, ownDotRight) : 0,
    top: origin.y + 85 + REVENUE_UNIT_HALF_STROKE,
    right: _getHorizontalObstacleRight(
      bands,
      _getAmountRightObstacles(portion, context),
      slot.x,
      STOCK_TEXT_CANVAS.width,
    ),
    bottom: _getVerticalObstacleBottom(
      bands,
      _getAmountBottomObstacles(context),
      slot.y,
      STOCK_TEXT_CANVAS.height,
    ),
  });
}

function _createPeriodAmountSlot(
  context: Readonly<PeriodAmountContext>,
  amount: number,
  portion: number,
): SingleLineTextSlot {
  const { input, theme, periodIndex, origin } = context;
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
  const availableBounds = _getAmountSlotBounds(baseSlot, portion, context);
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
  const rightLimit = _getHorizontalObstacleRight(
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
