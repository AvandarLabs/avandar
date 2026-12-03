import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  CHART_BAR_HEIGHT,
  CHART_FOCUS_ITEM,
  CHART_LABEL_END_X,
  CHART_LABEL_START_X,
  CHART_PLOT_LEFT,
  CHART_PLOT_RIGHT,
  CHART_ROW_START_Y,
  CHART_ROW_STEP_Y,
  CHART_UNIT_HALF_STROKE,
  createChartFocusNeighbor,
  getChartFocusNativeValueRole,
  getChartFocusSlotDiagnostic,
  type ChartFocusThemeMetrics,
} from "../ChartFocusEditTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ChartFocusEdit.schema";

function _getCategoryLabelBounds(
  rowY: number,
  maxPoseX: number,
  showBeforeGuide: boolean,
  metrics: ChartFocusThemeMetrics,
): StockTextRectangle {
  const localOriginY = rowY + 15;
  const localLeft = STOCK_TEXT_CANVAS.x - CHART_LABEL_START_X;
  const localRight = CHART_PLOT_LEFT - metrics.hairlineHalf - maxPoseX;
  const localTop = STOCK_TEXT_CANVAS.y - localOriginY;
  const guideTop = rowY + 29 - CHART_UNIT_HALF_STROKE - localOriginY;
  const canvasBottom = STOCK_TEXT_CANVAS.height - localOriginY;
  const localBottom = showBeforeGuide
    ? Math.min(canvasBottom, guideTop)
    : canvasBottom;
  return {
    x: localLeft,
    y: localTop,
    width: Math.max(0.01, localRight - localLeft),
    height: Math.max(0.01, localBottom - localTop),
  };
}

function _createCategoryLabelSlot(
  category: Input["categories"][number],
  index: number,
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: ChartFocusThemeMetrics,
): WrappedTextSlot {
  const rowY = CHART_ROW_START_Y + index * CHART_ROW_STEP_Y;
  const movesDirect = input.treatment !== "focus";
  const maxPoseX = movesDirect ? CHART_LABEL_END_X : CHART_LABEL_START_X;
  const base = getStockLabelSlot(
    theme,
    CHART_FOCUS_ITEM,
    ["categories", index, "label"],
    category.label,
    0,
    0,
    176,
    14,
    3,
  );
  const diagnostic = getChartFocusSlotDiagnostic({
    theme,
    shapeNeighbor: createChartFocusNeighbor(
      input.showBeforeGuide ? `categories.${index}.beforeGuide` : "scale.axes",
      "sketch.shape",
    ),
    motionNeighbor: movesDirect
      ? createChartFocusNeighbor(
          `categories.${index}.labelTravel`,
          "motion.travel.easing",
        )
      : undefined,
  });
  return {
    ...base,
    availableBounds: _getCategoryLabelBounds(
      rowY,
      maxPoseX,
      input.showBeforeGuide,
      metrics,
    ),
    ...diagnostic,
  };
}

function _createCategoryValueSlot(
  category: Input["categories"][number],
  index: number,
  theme: ResolvedVideoTheme,
  metrics: ChartFocusThemeMetrics,
): SingleLineTextSlot {
  const rowY = CHART_ROW_START_Y + index * CHART_ROW_STEP_Y;
  const role = getChartFocusNativeValueRole(theme);
  const left = CHART_PLOT_RIGHT + metrics.hairlineHalf;
  const diagnostic = getChartFocusSlotDiagnostic({
    theme,
    shapeNeighbor: createChartFocusNeighbor("scale.axes", "sketch.shape"),
  });
  return {
    item: CHART_FOCUS_ITEM,
    slotId: `categories.${index}.value`,
    fieldPath: ["categories", index, "value"],
    tokenPath: "text.graphic.value",
    text: String(category.value),
    role,
    fontSize: role.fontSize,
    x: 884,
    y: rowY + 15,
    width: Math.max(0.01, STOCK_TEXT_CANVAS.width - left),
    anchor: "end",
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
    availableBounds: {
      x: left,
      y: STOCK_TEXT_CANVAS.y,
      width: Math.max(0.01, STOCK_TEXT_CANVAS.width - left),
      height: STOCK_TEXT_CANVAS.height,
    },
    ...diagnostic,
  };
}

function _createCategoryContextHeadingSlot(
  index: number,
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const rowY = CHART_ROW_START_Y + index * CHART_ROW_STEP_Y;
  const top =
    index > 0
      ? CHART_ROW_START_Y + (index - 1) * CHART_ROW_STEP_Y + CHART_BAR_HEIGHT
      : STOCK_TEXT_CANVAS.y;
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      CHART_FOCUS_ITEM,
      ["headings", "after"],
      input.headings.after,
      CHART_PLOT_LEFT,
      rowY - 12,
      520,
      14,
      1,
    ),
    slotId: `categories.${index}.contextHeading`,
  };
  return {
    ...base,
    availableBounds: {
      x: STOCK_TEXT_CANVAS.x,
      y: top,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, rowY - top),
    },
  };
}

/**
 * Declares per-category label, optional value, and focused context heading
 * slots for `getChartFocusEditTextSlots`.
 */
export function getChartCategorySlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: ChartFocusThemeMetrics,
): TextSlot[] {
  return input.categories.flatMap((category, index) => {
    const labelSlot = _createCategoryLabelSlot(
      category,
      index,
      input,
      theme,
      metrics,
    );
    const valueSlots = input.showValueLabels
      ? [_createCategoryValueSlot(category, index, theme, metrics)]
      : [];
    const contextSlots =
      input.treatment !== "direct-labels" && input.focusId === category.id
        ? [_createCategoryContextHeadingSlot(index, input, theme)]
        : [];
    return [labelSlot, ...valueSlots, ...contextSlots];
  });
}
