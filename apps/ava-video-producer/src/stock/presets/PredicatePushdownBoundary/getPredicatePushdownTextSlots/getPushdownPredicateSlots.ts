import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getMotionEasingProgressFromTheme,
  getMotionRampEndFrameFromTheme,
} from "../../../primitives/getMotionEasingProgressFromTheme";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  createPushdownNeighbor,
  getPushdownSlotDiagnostic,
  PREDICATE_HEIGHT,
  PREDICATE_SETTLED_X,
  PREDICATE_START_X,
  PREDICATE_TOP_Y,
  PREDICATE_WIDTH,
  PUSHDOWN_ITEM,
  ROW_FIRST_Y,
  type PushdownThemeMetrics,
} from "../PredicatePushdownBoundaryTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PredicatePushdownBoundary.schema";

function _getConditionLeftBound(
  theme: ResolvedVideoTheme,
  metrics: PushdownThemeMetrics,
): number {
  const travelEnd = getMotionRampEndFrameFromTheme({
    theme,
    startFrame: 13,
    authoredFrames: 37,
  });
  const settledRight =
    PREDICATE_SETTLED_X - 8 + PREDICATE_WIDTH + metrics.predicateHalf;
  const lastFrame = Math.max(50, travelEnd);
  const frames = Array.from(
    { length: lastFrame - 50 + 1 },
    (_unused, index) => {
      return 50 + index;
    },
  );
  return frames.reduce((maxRight, frame) => {
    const visible = getMotionEasingProgressFromTheme({
      theme,
      kind: "reveal",
      frame,
      startFrame: 50,
      authoredFrames: 12,
    });
    if (visible <= 0) {
      return maxRight;
    }
    const progress = getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: 13,
      authoredFrames: 37,
    });
    const badgeX =
      PREDICATE_START_X + (PREDICATE_SETTLED_X - PREDICATE_START_X) * progress;
    return Math.max(
      maxRight,
      badgeX - 8 + PREDICATE_WIDTH + metrics.predicateHalf,
    );
  }, settledRight);
}

function _getPredicateBoxBounds(
  slot: WrappedTextSlot,
  metrics: PushdownThemeMetrics,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: PREDICATE_WIDTH,
    height: PREDICATE_HEIGHT,
    radius: metrics.predicateRadius,
    stroke: metrics.predicateHalf,
    top: PREDICATE_TOP_Y,
  });
  const left = PREDICATE_SETTLED_X - 8 + metrics.predicateHalf + inset;
  const right =
    PREDICATE_SETTLED_X - 8 + PREDICATE_WIDTH - metrics.predicateHalf - inset;
  const local: StockTextRectangle = {
    x: left,
    y: PREDICATE_TOP_Y + metrics.predicateHalf,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, PREDICATE_HEIGHT - 2 * metrics.predicateHalf),
  };
  const canvasBounds: StockTextRectangle = {
    ...STOCK_TEXT_CANVAS,
    width: Math.max(
      0.01,
      STOCK_TEXT_CANVAS.width - (PREDICATE_START_X - PREDICATE_SETTLED_X),
    ),
  };
  return getIntersectedStockBounds(local, canvasBounds);
}

function _buildPredicateBaseSlot(
  theme: ResolvedVideoTheme,
  slotId: string,
  path: readonly string[],
  text: string,
  x: number,
  y: number,
  width: number,
  maxLines: number,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      PUSHDOWN_ITEM,
      path,
      text,
      x,
      y,
      width,
      12,
      maxLines,
    ),
    slotId,
  };
}

function _buildPredicateBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const expr = `${input.predicate.operator} ${input.predicate.threshold}`;
  return [
    _buildPredicateBaseSlot(
      theme,
      "predicate.label",
      ["metric", "label"],
      input.metric.label,
      PREDICATE_SETTLED_X,
      109,
      346,
      2,
    ),
    _buildPredicateBaseSlot(
      theme,
      "predicate.expression",
      ["predicate"],
      expr,
      PREDICATE_SETTLED_X,
      139,
      160,
      3,
    ),
    _buildPredicateBaseSlot(
      theme,
      "predicate.unit",
      ["metric", "unit"],
      input.metric.unit,
      PREDICATE_SETTLED_X + 174,
      139,
      172,
      3,
    ),
  ];
}

function _buildConditionSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: PushdownThemeMetrics,
): WrappedTextSlot {
  const left = _getConditionLeftBound(theme, metrics);
  const bottom = ROW_FIRST_Y - 18 - metrics.rowHalf;
  return {
    ...getStockLabelSlot(
      theme,
      PUSHDOWN_ITEM,
      ["labels", "condition"],
      input.labels.condition,
      516,
      109,
      396,
      12,
      2,
    ),
    availableBounds: {
      x: left,
      y: STOCK_TEXT_CANVAS.y,
      width: Math.max(0.01, STOCK_TEXT_CANVAS.width - left),
      height: Math.max(0.01, bottom - STOCK_TEXT_CANVAS.y),
    },
    ...getPushdownSlotDiagnostic({
      theme,
      boxNeighbor: createPushdownNeighbor("predicate.card", "sketch.box"),
      motionNeighbor: createPushdownNeighbor(
        "predicate.travel",
        "motion.travel.easing",
      ),
      motionKinds: ["travel", "reveal"],
    }),
  };
}

/**
 * Declares predicate badge and condition slots for
 * `getPushdownHeaderAndPredicateSlots`.
 */
export function getPushdownPredicateSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: PushdownThemeMetrics,
): WrappedTextSlot[] {
  const diagnostic = getPushdownSlotDiagnostic({
    theme,
    boxNeighbor: createPushdownNeighbor("predicate.card", "sketch.box"),
    motionNeighbor: createPushdownNeighbor(
      "predicate.travel",
      "motion.travel.easing",
    ),
  });
  const badgeSlots = _buildPredicateBaseSlots(input, theme).map((slot) => {
    return {
      ...slot,
      availableBounds: _getPredicateBoxBounds(slot, metrics),
      ...diagnostic,
    };
  });
  return [...badgeSlots, _buildConditionSlot(input, theme, metrics)];
}
