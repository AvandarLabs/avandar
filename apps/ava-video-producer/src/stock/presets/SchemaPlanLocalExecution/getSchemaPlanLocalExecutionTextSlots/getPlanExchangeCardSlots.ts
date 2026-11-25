import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  createPlanNeighbor,
  EXCHANGE_CARD_WIDTH,
  getPlanSlotDiagnostic,
  INBOUND_CARD_HEIGHT,
  OUTBOUND_CARD_HEIGHT,
  PLAN_UNIT_HALF_STROKE,
  SCHEMA_PLAN_ITEM,
  type PlanThemeMetrics,
} from "../SchemaPlanLocalExecutionTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SchemaPlanLocalExecution.schema";

function _getCardLocalBounds(
  slot: WrappedTextSlot,
  height: number,
  radius: number,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: EXCHANGE_CARD_WIDTH,
    height,
    radius,
    stroke: PLAN_UNIT_HALF_STROKE,
    top: 0,
  });
  const left = PLAN_UNIT_HALF_STROKE + inset;
  const right = EXCHANGE_CARD_WIDTH - PLAN_UNIT_HALF_STROKE - inset;
  return {
    x: left,
    y: PLAN_UNIT_HALF_STROKE,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, height - 2 * PLAN_UNIT_HALF_STROKE),
  };
}

function _buildOutboundSlot(
  theme: ResolvedVideoTheme,
  slotId: string,
  path: readonly string[],
  text: string,
  x: number,
  y: number,
  width: number,
  maxLines: number,
  metrics: PlanThemeMetrics,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SCHEMA_PLAN_ITEM,
      path,
      text,
      x,
      y,
      width,
      14,
      maxLines,
    ),
    slotId,
  };
  return {
    ...base,
    availableBounds: _getCardLocalBounds(
      base,
      OUTBOUND_CARD_HEIGHT,
      metrics.cellRadius,
    ),
  };
}

function _buildInboundSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: PlanThemeMetrics,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SCHEMA_PLAN_ITEM,
      ["request", "planLabel"],
      input.request.planLabel,
      12,
      22,
      256,
      16,
      4,
    ),
    slotId: "inbound.planLabel",
  };
  return {
    ...base,
    availableBounds: _getCardLocalBounds(
      base,
      INBOUND_CARD_HEIGHT,
      metrics.inboundRadius,
    ),
  };
}

function _buildAllOutboundSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: PlanThemeMetrics,
): WrappedTextSlot[] {
  return [
    _buildOutboundSlot(
      theme,
      "outbound.question",
      ["request", "question"],
      input.request.question,
      12,
      22,
      256,
      5,
      metrics,
    ),
    _buildOutboundSlot(
      theme,
      "outbound.category",
      ["columns", "category"],
      input.columns.category,
      12,
      120,
      122,
      4,
      metrics,
    ),
    _buildOutboundSlot(
      theme,
      "outbound.measure",
      ["columns", "measure"],
      input.columns.measure,
      146,
      120,
      122,
      4,
      metrics,
    ),
  ];
}

/**
 * Declares outbound question/schema and inbound plan card slots for
 * `getPlanExchangeAndResultSlots`.
 */
export function getPlanExchangeCardSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: PlanThemeMetrics,
): WrappedTextSlot[] {
  const diagnostic = getPlanSlotDiagnostic({
    theme,
    boxNeighbor: createPlanNeighbor("exchange.cards", "sketch.box"),
    motionNeighbor: createPlanNeighbor(
      "exchange.travel",
      "motion.travel.easing",
    ),
  });
  const slots = [
    ..._buildAllOutboundSlots(input, theme, metrics),
    _buildInboundSlot(input, theme, metrics),
  ];
  return slots.map((slot) => {
    return { ...slot, ...diagnostic };
  });
}
