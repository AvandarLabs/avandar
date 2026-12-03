import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockRawSlot,
} from "../../../primitives/stockTextSlots";
import {
  REVENUE_SHARE_ITEM,
  REVENUE_UNIT_HALF_STROKE,
  createRevenueBounds,
  createRevenueNeighbor,
  doRevenueIntervalsOverlap,
  getRevenueLineBands,
  getRevenueSlotDiagnostic,
  getRevenueTermOrigin,
  type RevenueBox,
} from "../RevenueShareTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../TermLimitedRevenueShare.schema";

const RULER_BAR_Y = 450;
const RULER_END_TICK_BOTTOM = 463;
const RULER_MID_TICK_BOTTOM = 458;
const LEGEND_SWATCHES: readonly RevenueBox[] = [0, 1, 2].map((index) => {
  return {
    xMin: 60 + index * 290,
    xMax: 72 + index * 290,
    yMin: 500,
    yMax: 512,
  };
});
const LEGEND_FIELDS = ["operating", "distribution", "retained"] as const;

function _getTermLeftLimit(
  bands: readonly RevenueBox[],
  termBoxes: readonly RevenueBox[],
): number {
  return bands.reduce((limit, band) => {
    return termBoxes.reduce((currentLimit, obstacle) => {
      if (
        !doRevenueIntervalsOverlap(
          band.yMin,
          band.yMax,
          obstacle.yMin,
          obstacle.yMax,
        )
      ) {
        return currentLimit;
      }
      return Math.max(currentLimit, obstacle.xMax);
    }, limit);
  }, 0);
}

function _getTermBottomLimit(bands: readonly RevenueBox[]): number {
  return bands.reduce<number>((limit, band) => {
    return LEGEND_SWATCHES.reduce<number>((currentLimit, swatch) => {
      if (
        !doRevenueIntervalsOverlap(
          band.xMin,
          band.xMax,
          swatch.xMin,
          swatch.xMax,
        )
      ) {
        return currentLimit;
      }
      return Math.min(currentLimit, swatch.yMin);
    }, limit);
  }, STOCK_TEXT_CANVAS.height);
}

function _createTermBoundarySlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  termBoxes: readonly RevenueBox[],
): WrappedTextSlot {
  const isStacked = input.arrangementLayout === "stacked";
  const termOrigin = getRevenueTermOrigin(input.arrangementLayout);
  const baseSlot = getStockLabelSlot(
    theme,
    REVENUE_SHARE_ITEM,
    ["arrangement", "termBoundaryLabel"],
    input.arrangement.termBoundaryLabel,
    isStacked ? 640 : 480,
    termOrigin.y + 10,
    isStacked ? 260 : 420,
    14,
    4,
  );
  const bands = getRevenueLineBands(baseSlot);
  const topLimit = isStacked ? 0 : 280 + REVENUE_UNIT_HALF_STROKE;
  const diagnostic = getRevenueSlotDiagnostic({
    theme,
    shapeNeighbor: createRevenueNeighbor("term.turn", "sketch.shape"),
    motionNeighbor: createRevenueNeighbor("term.turn", "motion.travel.easing"),
  });
  return {
    ...baseSlot,
    availableBounds: createRevenueBounds({
      left: _getTermLeftLimit(bands, termBoxes),
      top: topLimit,
      right: STOCK_TEXT_CANVAS.width,
      bottom: _getTermBottomLimit(bands),
    }),
    ...diagnostic,
  };
}

function _getRulerTopForBand(band: Readonly<RevenueBox>): number {
  const hitsLeftTick = doRevenueIntervalsOverlap(
    band.xMin,
    band.xMax,
    80 - REVENUE_UNIT_HALF_STROKE,
    80 + REVENUE_UNIT_HALF_STROKE,
  );
  const hitsRightTick = doRevenueIntervalsOverlap(
    band.xMin,
    band.xMax,
    420 - REVENUE_UNIT_HALF_STROKE,
    420 + REVENUE_UNIT_HALF_STROKE,
  );
  if (hitsLeftTick || hitsRightTick) {
    return RULER_END_TICK_BOTTOM;
  }
  const hitsMidTick = doRevenueIntervalsOverlap(
    band.xMin,
    band.xMax,
    250 - REVENUE_UNIT_HALF_STROKE,
    250 + REVENUE_UNIT_HALF_STROKE,
  );
  if (hitsMidTick) {
    return RULER_MID_TICK_BOTTOM;
  }
  return doRevenueIntervalsOverlap(
    band.xMin,
    band.xMax,
    80 - REVENUE_UNIT_HALF_STROKE,
    420 + REVENUE_UNIT_HALF_STROKE,
  )
    ? RULER_BAR_Y + REVENUE_UNIT_HALF_STROKE
    : 0;
}

function _createRulerEndSlot(
  theme: ResolvedVideoTheme,
  slotId: "ruler.start" | "ruler.end",
  text: string,
  x: number,
  anchor: "start" | "end",
): SingleLineTextSlot {
  const fieldPath =
    slotId === "ruler.end" ? ["periods", 0, "receiptsMinor"] : [];
  const baseSlot = getStockRawSlot(theme, {
    item: REVENUE_SHARE_ITEM,
    slotId,
    fieldPath,
    text,
    x,
    y: 480,
    width: STOCK_TEXT_CANVAS.width,
    anchor,
    nativeAttributes: true,
  });
  const bands = getRevenueLineBands(baseSlot);
  const topLimit = bands.reduce((limit, band) => {
    return Math.max(limit, _getRulerTopForBand(band));
  }, 0);
  const bottomLimit = _getTermBottomLimit(bands);
  const availableBounds = createRevenueBounds({
    left: 0,
    top: topLimit,
    right: STOCK_TEXT_CANVAS.width,
    bottom: bottomLimit,
  });
  const diagnostic = getRevenueSlotDiagnostic({
    theme,
    shapeNeighbor: createRevenueNeighbor("legend.ruler", "sketch.shape"),
  });
  return {
    ...baseSlot,
    width: availableBounds.width,
    availableBounds,
    ...diagnostic,
  };
}

function _overlapsSwatchVertically(
  bands: readonly RevenueBox[],
  swatch: Readonly<RevenueBox> | undefined,
): boolean {
  return (
    swatch !== undefined &&
    bands.some((band) => {
      return doRevenueIntervalsOverlap(
        band.yMin,
        band.yMax,
        swatch.yMin,
        swatch.yMax,
      );
    })
  );
}

function _createLegendLabelSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  index: number,
): WrappedTextSlot {
  const field = LEGEND_FIELDS[index];
  const baseSlot = getStockLabelSlot(
    theme,
    REVENUE_SHARE_ITEM,
    ["copy", field],
    input.copy[field],
    80 + index * 290,
    511,
    260,
    12,
    3,
  );
  const bands = getRevenueLineBands(baseSlot);
  const ownSwatch = LEGEND_SWATCHES[index];
  const nextSwatch = LEGEND_SWATCHES[index + 1];
  const diagnostic =
    index < 2
      ? getRevenueSlotDiagnostic({
          theme,
          shapeNeighbor: createRevenueNeighbor("legend.ruler", "sketch.shape"),
        })
      : undefined;
  return {
    ...baseSlot,
    availableBounds: createRevenueBounds({
      left: _overlapsSwatchVertically(bands, ownSwatch) ? ownSwatch.xMax : 0,
      top: index < 2 ? RULER_END_TICK_BOTTOM : 0,
      right:
        _overlapsSwatchVertically(bands, nextSwatch) && nextSwatch
          ? nextSwatch.xMin
          : STOCK_TEXT_CANVAS.width,
      bottom: STOCK_TEXT_CANVAS.height,
    }),
    ...diagnostic,
  };
}

/**
 * Declares the term-boundary label, common-ruler end ticks, and three legend
 * labels with exact shape and swatch bounds.
 */
export function getRevenueLegendAndTermSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  termBoxes: readonly RevenueBox[],
): TextSlot[] {
  const rulerEndText = String(
    input.periods[0].receiptsMinor / input.money.minorUnitsPerUnit,
  );
  return [
    _createTermBoundarySlot(input, theme, termBoxes),
    _createRulerEndSlot(theme, "ruler.start", "0", 80, "start"),
    _createRulerEndSlot(theme, "ruler.end", rulerEndText, 420, "end"),
    ...[0, 1, 2].map((index) => {
      return _createLegendLabelSlot(input, theme, index);
    }),
  ];
}
