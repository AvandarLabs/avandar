import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  createPlanNeighbor,
  getPlanSlotDiagnostic,
  PLAN_UNIT_HALF_STROKE,
  SCHEMA_PLAN_ITEM,
  type PlanThemeMetrics,
} from "../SchemaPlanLocalExecutionTextGeometry";
import { getMaxOutboundBottomOverBand } from "./getPlanExchangeMotion";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SchemaPlanLocalExecution.schema";

const CHECK_LEFT_SIN = 5 / Math.hypot(6, 5);

function _getHeaderBounds(
  slot: WrappedTextSlot,
  bandLeft: number,
  bandRight: number,
  theme: ResolvedVideoTheme,
  metrics: PlanThemeMetrics,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: 540,
    height: 455,
    radius: metrics.panelRadius,
    stroke: metrics.localHalf,
    top: 95,
  });
  const left = 30 + metrics.localHalf + inset;
  const right = 30 + 540 - metrics.localHalf - inset;
  const top = Math.max(
    95 + metrics.localHalf,
    getMaxOutboundBottomOverBand(theme, bandLeft, bandRight),
  );
  const bottom = 342 - PLAN_UNIT_HALF_STROKE;
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _buildTableHeaderSlot(
  slotId: string,
  key: "category" | "measure",
  text: string,
  x: number,
  bandLeft: number,
  bandRight: number,
  theme: ResolvedVideoTheme,
  metrics: PlanThemeMetrics,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SCHEMA_PLAN_ITEM,
      ["columns", key],
      text,
      x,
      312,
      230,
      16,
      2,
    ),
    slotId,
  };
  return {
    ...base,
    availableBounds: _getHeaderBounds(
      base,
      bandLeft,
      bandRight,
      theme,
      metrics,
    ),
    ...getPlanSlotDiagnostic({
      theme,
      boxNeighbor: createPlanNeighbor("boundaries.local", "sketch.box"),
      motionNeighbor: createPlanNeighbor(
        "exchange.outbound",
        "motion.travel.easing",
      ),
    }),
  };
}

function _getRowBodyBounds(
  index: number,
  isSelected: boolean,
  metrics: PlanThemeMetrics,
): { bounds: StockTextRectangle; right: number } {
  const rowTop = 342 + index * 32;
  const top = rowTop + PLAN_UNIT_HALF_STROKE;
  const bottom = rowTop + 30 - PLAN_UNIT_HALF_STROKE;
  const left = 50 + PLAN_UNIT_HALF_STROKE;
  const markLeft = isSelected ? 520 - metrics.localHalf * CHECK_LEFT_SIN : 520;
  const right = Math.min(550 - PLAN_UNIT_HALF_STROKE, markLeft);
  return {
    right,
    bounds: {
      x: left,
      y: top,
      width: Math.max(0.01, right - left),
      height: Math.max(0.01, bottom - top),
    },
  };
}

function _buildRowLiteralSlots(
  row: Input["rows"][number],
  index: number,
  isSelected: boolean,
  theme: ResolvedVideoTheme,
  metrics: PlanThemeMetrics,
): SingleLineTextSlot[] {
  const { bounds, right } = _getRowBodyBounds(index, isSelected, metrics);
  const diagnostic = getPlanSlotDiagnostic({
    theme,
    boxNeighbor: createPlanNeighbor(`localRows.${index}.body`, "sketch.box"),
    shapeNeighbor: createPlanNeighbor(
      `localRows.${index}.mark`,
      "sketch.shape",
    ),
  });
  const baselineY = 363 + index * 32;
  const bases = [
    getLiteralDataTextSlot({
      theme,
      item: SCHEMA_PLAN_ITEM,
      slotId: `localRows.${index}.category`,
      fieldPath: ["rows", index, "category"],
      text: row.category,
      x: 60,
      y: baselineY,
      width: Math.max(0.01, right - 60),
    }),
    getLiteralDataTextSlot({
      theme,
      item: SCHEMA_PLAN_ITEM,
      slotId: `localRows.${index}.value`,
      fieldPath: ["rows", index, "value"],
      text: String(row.value),
      x: 310,
      y: baselineY,
      width: Math.max(0.01, right - 310),
    }),
  ];
  return bases.map((slot) => {
    return { ...slot, availableBounds: bounds, ...diagnostic };
  });
}

/**
 * Declares local table headers and optional literal row cells for
 * `getSchemaPlanLocalExecutionTextSlots`.
 */
export function getPlanLocalRowSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: PlanThemeMetrics,
): TextSlot[] {
  const headers = [
    _buildTableHeaderSlot(
      "localRows.categoryHeader",
      "category",
      input.columns.category,
      60,
      60,
      290,
      theme,
      metrics,
    ),
    _buildTableHeaderSlot(
      "localRows.measureHeader",
      "measure",
      input.columns.measure,
      310,
      310,
      540,
      theme,
      metrics,
    ),
  ];
  if (!input.showRows) {
    return headers;
  }
  const rows = input.rows.flatMap((row, index) => {
    const isSelected = row.category === input.request.selectedCategory;
    return _buildRowLiteralSlots(row, index, isSelected, theme, metrics);
  });
  return [...headers, ...rows];
}
