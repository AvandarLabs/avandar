import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  createPlanNeighbor,
  getPlanSlotDiagnostic,
  INBOUND_CARD_HEIGHT,
  PLAN_UNIT_HALF_STROKE,
  SCHEMA_PLAN_ITEM,
  type PlanThemeMetrics,
} from "../SchemaPlanLocalExecutionTextGeometry";
import { getMinOutboundTopInRemoteFromFrame } from "./getPlanExchangeMotion";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SchemaPlanLocalExecution.schema";

function _buildTopBoundarySlot(
  theme: ResolvedVideoTheme,
  key: "local" | "remote",
  text: string,
  x: number,
  width: number,
  maxLines: number,
  bottom: number,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      SCHEMA_PLAN_ITEM,
      ["boundaryLabels", key],
      text,
      x,
      30,
      width,
      18,
      maxLines,
    ),
    availableBounds: { ...STOCK_TEXT_CANVAS, height: Math.max(0.01, bottom) },
  };
}

function _buildTopBoundarySlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: PlanThemeMetrics,
): WrappedTextSlot[] {
  const diagnostic = getPlanSlotDiagnostic({
    theme,
    boxNeighbor: createPlanNeighbor("boundaries.panels", "sketch.box"),
    shapeNeighbor: createPlanNeighbor("boundaries.network", "sketch.shape"),
  });
  return [
    {
      ..._buildTopBoundarySlot(
        theme,
        "local",
        input.boundaryLabels.local,
        40,
        520,
        3,
        Math.min(90, 95 - metrics.localHalf),
      ),
      ...diagnostic,
    },
    {
      ..._buildTopBoundarySlot(
        theme,
        "remote",
        input.boundaryLabels.remote,
        630,
        286,
        4,
        Math.min(90, 95 - PLAN_UNIT_HALF_STROKE),
      ),
      ...diagnostic,
    },
  ];
}

function _buildFooterCopySlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: PlanThemeMetrics,
): WrappedTextSlot[] {
  const top = Math.max(552, 550 + metrics.localHalf);
  const bounds: StockTextRectangle = {
    x: 0,
    y: top,
    width: STOCK_TEXT_CANVAS.width,
    height: Math.max(0.01, STOCK_TEXT_CANVAS.height - top),
  };
  const diagnostic = getPlanSlotDiagnostic({
    theme,
    boxNeighbor: createPlanNeighbor("boundaries.panels", "sketch.box"),
    shapeNeighbor: createPlanNeighbor("boundaries.network", "sketch.shape"),
  });
  return (
    [
      ["context", input.copy.context, 566],
      ["before", input.copy.before, 588],
      ["after", input.copy.after, 588],
    ] as const
  ).map(([key, text, y]) => {
    const base = getStockLabelSlot(
      theme,
      SCHEMA_PLAN_ITEM,
      ["copy", key],
      text,
      40,
      y,
      880,
      14,
      1,
    );
    return { ...base, availableBounds: bounds, ...diagnostic };
  });
}

function _getRemoteCaptionBounds(
  slot: WrappedTextSlot,
  fromFrame: number,
  theme: ResolvedVideoTheme,
  metrics: PlanThemeMetrics,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: 310,
    height: 455,
    radius: metrics.panelRadius,
    stroke: PLAN_UNIT_HALF_STROKE,
    top: 95,
  });
  const left = 618 + PLAN_UNIT_HALF_STROKE + inset;
  const right = 618 + 310 - PLAN_UNIT_HALF_STROKE - inset;
  const top = 108 + INBOUND_CARD_HEIGHT + PLAN_UNIT_HALF_STROKE;
  const bottom = Math.min(
    95 + 455 - PLAN_UNIT_HALF_STROKE,
    getMinOutboundTopInRemoteFromFrame(theme, fromFrame),
  );
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _buildRemoteCaptionSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: PlanThemeMetrics,
): WrappedTextSlot[] {
  const diagnostic = getPlanSlotDiagnostic({
    theme,
    boxNeighbor: createPlanNeighbor("boundaries.remote", "sketch.box"),
    motionNeighbor: createPlanNeighbor(
      "exchange.outboundDrop",
      "motion.travel.easing",
    ),
  });
  const specs: ReadonlyArray<
    readonly ["outbound" | "inbound", number, number]
  > = [
    ["outbound", 284, 55],
    ["inbound", 222, 56],
  ];
  return specs.map(([key, y, fromFrame]) => {
    const base = getStockLabelSlot(
      theme,
      SCHEMA_PLAN_ITEM,
      ["boundaryLabels", key],
      input.boundaryLabels[key],
      640,
      y,
      268,
      14,
      3,
    );
    return {
      ...base,
      availableBounds: _getRemoteCaptionBounds(base, fromFrame, theme, metrics),
      ...diagnostic,
    };
  });
}

/**
 * Declares boundary headings, footer copy, and remote exchange captions for
 * `getSchemaPlanLocalExecutionTextSlots`.
 */
export function getPlanCaptionSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: PlanThemeMetrics,
): WrappedTextSlot[] {
  return [
    ..._buildTopBoundarySlots(input, theme, metrics),
    ..._buildFooterCopySlots(input, theme, metrics),
    ..._buildRemoteCaptionSlots(input, theme, metrics),
  ];
}
