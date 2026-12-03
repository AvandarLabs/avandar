import { prop } from "@avandar/utils";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  createSpliceNeighbor,
  getSpliceSlotDiagnostic,
  getSpliceVerticalBands,
  SPLICE_INSERT_START_Y,
  SPLICE_ITEM,
  SPLICE_ROW_Y,
  SPLICE_STEP_HEIGHT,
  SPLICE_STEP_WIDTH,
  type SpliceThemeMetrics,
} from "../PipelineStepSpliceTextGeometry";
import { getSpliceMidMotionBounds } from "./getSpliceMidMotionBounds";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PipelineStepSplice.schema";

const STEP_PITCH = 170;

function _getInsertedSpan(
  input: Readonly<Input>,
  metrics: SpliceThemeMetrics,
): { left: number; right: number } {
  const insertedIndex = input.steps.findIndex(prop("isInserted"));
  const numSteps = input.steps.length;
  const insertedX =
    (960 - ((numSteps - 1) * STEP_PITCH + SPLICE_STEP_WIDTH)) / 2 +
    insertedIndex * STEP_PITCH;
  return {
    left: insertedX - metrics.defaultHalf,
    right: insertedX + SPLICE_STEP_WIDTH + metrics.defaultHalf,
  };
}

function _getHeaderBounds(
  slot: WrappedTextSlot,
  span: { left: number; right: number },
  metrics: SpliceThemeMetrics,
): StockTextRectangle {
  const hitsInserted = getSpliceVerticalBands(slot).some((band) => {
    return band.xMax > span.left && band.xMin < span.right;
  });
  const bottom = hitsInserted
    ? SPLICE_INSERT_START_Y - metrics.defaultHalf
    : SPLICE_ROW_Y - metrics.hairlineHalf;
  return {
    x: STOCK_TEXT_CANVAS.x,
    y: STOCK_TEXT_CANVAS.y,
    width: STOCK_TEXT_CANVAS.width,
    height: Math.max(0.01, bottom - STOCK_TEXT_CANVAS.y),
  };
}

function _createBoundedHeaderSlot(
  slot: WrappedTextSlot,
  span: { left: number; right: number },
  metrics: SpliceThemeMetrics,
  theme: ResolvedVideoTheme,
  includeBoxDiagnostic: boolean,
): WrappedTextSlot {
  const diagnostic = includeBoxDiagnostic
    ? getSpliceSlotDiagnostic({
        theme,
        boxNeighbor: createSpliceNeighbor("steps.inserted.body", "sketch.box"),
      })
    : undefined;
  return {
    ...slot,
    availableBounds: _getHeaderBounds(slot, span, metrics),
    ...diagnostic,
  };
}

function _buildHeaderSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: SpliceThemeMetrics,
): TextSlot[] {
  const span = _getInsertedSpan(input, metrics);
  const titleBase = getStockLabelSlot(
    theme,
    SPLICE_ITEM,
    ["title"],
    input.title,
    64,
    50,
    832,
    24,
    2,
  );
  const editBase: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SPLICE_ITEM,
      ["editLabel"],
      input.editLabel,
      480,
      132,
      784,
      14,
      1,
    ),
    anchor: "middle",
  };
  return [
    ...withStockTextClearance(
      [
        _createBoundedHeaderSlot(titleBase, span, metrics, theme, false),
        _createBoundedHeaderSlot(editBase, span, metrics, theme, true),
      ],
      [
        { slotId: "title", below: ["editLabel"] },
        { slotId: "editLabel", above: ["title"] },
      ],
    ),
  ];
}

function _getStepCardBounds(
  slot: WrappedTextSlot,
  isInserted: boolean,
  metrics: SpliceThemeMetrics,
): StockTextRectangle {
  const cardHalf = isInserted ? metrics.defaultHalf : metrics.hairlineHalf;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: SPLICE_STEP_WIDTH,
    height: SPLICE_STEP_HEIGHT,
    radius: metrics.stepRadius,
    stroke: cardHalf,
    top: 0,
  });
  const hitsAccentBar = getSpliceVerticalBands(slot).some((band) => {
    return band.xMax > 14 && band.xMin < 46;
  });
  const left = cardHalf + inset;
  const right = SPLICE_STEP_WIDTH - cardHalf - inset;
  const top = hitsAccentBar
    ? Math.max(cardHalf, 16 + metrics.emphasisHalf)
    : cardHalf;
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, SPLICE_STEP_HEIGHT - cardHalf - top),
  };
}

function _getStepDiagnostic(
  index: number,
  theme: ResolvedVideoTheme,
): ReturnType<typeof getSpliceSlotDiagnostic> {
  return getSpliceSlotDiagnostic({
    theme,
    boxNeighbor: createSpliceNeighbor(`steps.${index}.body`, "sketch.box"),
    shapeNeighbor: createSpliceNeighbor(
      `steps.${index}.accent`,
      "sketch.shape",
    ),
    motionKind: "travel",
    motionNeighbor: createSpliceNeighbor(
      `steps.${index}.travel`,
      "motion.travel.easing",
    ),
  });
}

function _createStepSlot(
  step: Input["steps"][number],
  index: number,
  insertedIndex: number,
  theme: ResolvedVideoTheme,
  metrics: SpliceThemeMetrics,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SPLICE_ITEM,
      ["steps", index, "label"],
      step.label,
      70,
      38,
      134,
      14,
      4,
    ),
    anchor: "middle",
  };
  const cardBounds = _getStepCardBounds(base, step.isInserted, metrics);
  const role = step.isInserted
    ? "inserted"
    : index === insertedIndex - 1
      ? "left-neighbor"
      : "other";
  return {
    ...base,
    availableBounds: getSpliceMidMotionBounds(
      base,
      cardBounds,
      role,
      theme,
      metrics,
    ),
    ..._getStepDiagnostic(index, theme),
  };
}

/**
 * Declares title, edit label, and per-step card label slots for
 * `getPipelineStepSpliceTextSlots`.
 */
export function getSpliceHeaderAndStepSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: SpliceThemeMetrics,
): TextSlot[] {
  const insertedIndex = input.steps.findIndex(prop("isInserted"));
  return [
    ..._buildHeaderSlots(input, theme, metrics),
    ...input.steps.map((step, index) => {
      return _createStepSlot(step, index, insertedIndex, theme, metrics);
    }),
  ];
}
