import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  CHART_FOCUS_ITEM,
  CHART_PLOT_BOTTOM,
  CHART_PLOT_LEFT,
  CHART_PLOT_RIGHT,
  CHART_PLOT_TOP,
  createChartFocusNeighbor,
  getChartFocusNativeValueRole,
  getChartFocusSlotDiagnostic,
  getChartFocusVerticalBands,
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

function _getHeadingBounds(
  slot: WrappedTextSlot,
  metrics: ChartFocusThemeMetrics,
): StockTextRectangle {
  const plotLeft = CHART_PLOT_LEFT - metrics.hairlineHalf;
  const plotRight = CHART_PLOT_RIGHT + metrics.hairlineHalf;
  const hitsPlot = getChartFocusVerticalBands(slot).some((band) => {
    return band.xMax > plotLeft && band.xMin < plotRight;
  });
  const bottom = hitsPlot ? CHART_PLOT_TOP : STOCK_TEXT_CANVAS.height;
  return {
    x: STOCK_TEXT_CANVAS.x,
    y: STOCK_TEXT_CANVAS.y,
    width: STOCK_TEXT_CANVAS.width,
    height: Math.max(0.01, bottom - STOCK_TEXT_CANVAS.y),
  };
}

function _createHeadingSlot(
  theme: ResolvedVideoTheme,
  fieldKey: "title" | "before" | "after",
  text: string,
  y: number,
  fontSize: 14 | 24,
  maxLines: number,
  metrics: ChartFocusThemeMetrics,
): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    CHART_FOCUS_ITEM,
    ["headings", fieldKey],
    text,
    64,
    y,
    832,
    fontSize,
    maxLines,
  );
  const diagnostic = getChartFocusSlotDiagnostic({
    theme,
    shapeNeighbor: createChartFocusNeighbor("scale.axes", "sketch.shape"),
  });
  return {
    ...base,
    availableBounds: _getHeadingBounds(base, metrics),
    ...diagnostic,
  };
}

function _createScaleEndpointSlot(
  theme: ResolvedVideoTheme,
  slotId: "scale.min" | "scale.max",
  text: string,
  x: number,
  anchor: "start" | "end",
  metrics: ChartFocusThemeMetrics,
): SingleLineTextSlot {
  const role = getChartFocusNativeValueRole(theme);
  const axisBottom = CHART_PLOT_BOTTOM + metrics.hairlineHalf;
  const diagnostic = getChartFocusSlotDiagnostic({
    theme,
    shapeNeighbor: createChartFocusNeighbor("scale.axes", "sketch.shape"),
  });
  return {
    item: CHART_FOCUS_ITEM,
    slotId,
    fieldPath: ["axisMaximum"],
    tokenPath: "text.graphic.value",
    text,
    role,
    fontSize: role.fontSize,
    x,
    y: 555,
    width: STOCK_TEXT_CANVAS.width,
    anchor,
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
    availableBounds: {
      x: STOCK_TEXT_CANVAS.x,
      y: axisBottom,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, STOCK_TEXT_CANVAS.height - axisBottom),
    },
    ...diagnostic,
  };
}

/**
 * Declares chart headings and scale endpoint slots for
 * `getChartFocusEditTextSlots`.
 */
export function getChartHeaderAndScaleSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: ChartFocusThemeMetrics,
): TextSlot[] {
  return [
    _createHeadingSlot(
      theme,
      "title",
      input.headings.title,
      50,
      24,
      2,
      metrics,
    ),
    _createHeadingSlot(
      theme,
      "before",
      input.headings.before,
      119,
      14,
      1,
      metrics,
    ),
    _createHeadingSlot(
      theme,
      "after",
      input.treatment === "direct-labels" ? input.headings.after : "",
      119,
      14,
      1,
      metrics,
    ),
    _createScaleEndpointSlot(theme, "scale.min", "0", 344, "start", metrics),
    _createScaleEndpointSlot(
      theme,
      "scale.max",
      String(input.axisMaximum),
      744,
      "end",
      metrics,
    ),
  ];
}

/** Declares the bottom unit label slot for `getChartFocusEditTextSlots`. */
export function getChartUnitLabelSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: ChartFocusThemeMetrics,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      CHART_FOCUS_ITEM,
      ["unitLabel"],
      input.unitLabel,
      544,
      582,
      600,
      14,
      1,
    ),
    anchor: "middle",
  };
  const plotLeft = CHART_PLOT_LEFT - metrics.hairlineHalf;
  const plotRight = CHART_PLOT_RIGHT + metrics.hairlineHalf;
  const hitsAxis = getChartFocusVerticalBands(base).some((band) => {
    return band.xMax > plotLeft && band.xMin < plotRight;
  });
  const top = hitsAxis
    ? CHART_PLOT_BOTTOM + metrics.hairlineHalf
    : STOCK_TEXT_CANVAS.y;
  return {
    ...base,
    availableBounds: {
      x: STOCK_TEXT_CANVAS.x,
      y: top,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, STOCK_TEXT_CANVAS.height - top),
    },
  };
}
