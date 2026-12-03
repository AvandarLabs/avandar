import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  REVENUE_DOT_RADIUS,
  REVENUE_UNIT_HALF_STROKE,
  createRevenueBounds,
  doRevenueIntervalsOverlap,
  getRevenueLineBands,
  type RevenueBox,
  type RevenueOrigin,
} from "../RevenueShareTextGeometry";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../TermLimitedRevenueShare.schema";

const RULER_TOP = 450 - REVENUE_UNIT_HALF_STROKE;

type RevenueAmountBoundsOptions = {
  slot: SingleLineTextSlot;
  portion: number;
  input: Readonly<Input>;
  periodIndex: number;
  origin: Readonly<RevenueOrigin>;
  termBoxes: readonly RevenueBox[];
};

/** Computes the minimum obstacle xMin strictly to the right of `anchorX`. */
export function getRevenueHorizontalObstacleRight(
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
  options: Readonly<RevenueAmountBoundsOptions>,
): RevenueBox[] {
  const { input, periodIndex, origin, portion, termBoxes } = options;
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
  options: Readonly<RevenueAmountBoundsOptions>,
): RevenueBox[] {
  const { input, periodIndex, termBoxes } = options;
  const hasRulerBelow =
    (periodIndex === 1 && input.arrangementLayout === "stacked") ||
    (periodIndex === 0 && input.arrangementLayout === "side-by-side");
  const rulerBox: RevenueBox[] = hasRulerBelow
    ? [{ xMin: 79.5, xMax: 420.5, yMin: RULER_TOP, yMax: 463 }]
    : [];
  return [...rulerBox, ...termBoxes];
}

/** Computes available bounds for one optional minor-unit period amount. */
export function getRevenueAmountBounds(
  options: Readonly<RevenueAmountBoundsOptions>,
): StockTextRectangle {
  const { slot, portion, origin } = options;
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
    right: getRevenueHorizontalObstacleRight(
      bands,
      _getAmountRightObstacles(options),
      slot.x,
      STOCK_TEXT_CANVAS.width,
    ),
    bottom: _getVerticalObstacleBottom(
      bands,
      _getAmountBottomObstacles(options),
      slot.y,
      STOCK_TEXT_CANVAS.height,
    ),
  });
}
