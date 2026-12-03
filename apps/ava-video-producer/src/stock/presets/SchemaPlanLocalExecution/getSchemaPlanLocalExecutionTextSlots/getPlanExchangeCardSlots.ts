import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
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

type PanelBox = Readonly<{
  x: number;
  y: number;
  width: number;
  height: number;
}>;
type CardPose = Readonly<{ x: number; y: number }>;

const LOCAL_PANEL: PanelBox = { x: 30, y: 95, width: 540, height: 455 };
const REMOTE_PANEL: PanelBox = { x: 618, y: 95, width: 310, height: 455 };
const OUTBOUND_LOCAL_POSE: CardPose = { x: 55, y: 108 };
const OUTBOUND_REMOTE_TOP_POSE: CardPose = { x: 630, y: 108 };
const OUTBOUND_REMOTE_POSE: CardPose = { x: 630, y: 340 };
const INBOUND_LOCAL_POSE: CardPose = { x: 60, y: 108 };
const INBOUND_REMOTE_POSE: CardPose = { x: 630, y: 108 };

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

function _getPanelBoundsInCardCoords(
  slot: WrappedTextSlot,
  pose: CardPose,
  panel: PanelBox,
  stroke: number,
  radius: number,
): StockTextRectangle {
  const worldSlot: WrappedTextSlot = {
    ...slot,
    x: slot.x + pose.x,
    y: slot.y + pose.y,
  };
  const inset = getRoundedRectInsetFromTextSlot({
    slot: worldSlot,
    width: panel.width,
    height: panel.height,
    radius,
    stroke,
    top: panel.y,
  });
  const worldLeft = panel.x + stroke + inset;
  const worldRight = panel.x + panel.width - stroke - inset;
  const worldTop = panel.y + stroke;
  const worldBottom = panel.y + panel.height - stroke;
  return {
    x: worldLeft - pose.x,
    y: worldTop - pose.y,
    width: Math.max(0.01, worldRight - worldLeft),
    height: Math.max(0.01, worldBottom - worldTop),
  };
}

function _getCardBoundsWithPanels(
  slot: WrappedTextSlot,
  height: number,
  cardRadius: number,
  localPose: CardPose,
  remotePoses: readonly CardPose[],
  metrics: PlanThemeMetrics,
): StockTextRectangle {
  const withLocal = getIntersectedStockBounds(
    _getCardLocalBounds(slot, height, cardRadius),
    _getPanelBoundsInCardCoords(
      slot,
      localPose,
      LOCAL_PANEL,
      metrics.localHalf,
      metrics.panelRadius,
    ),
  );
  return remotePoses.reduce<StockTextRectangle>((currentBounds, remotePose) => {
    return getIntersectedStockBounds(
      currentBounds,
      _getPanelBoundsInCardCoords(
        slot,
        remotePose,
        REMOTE_PANEL,
        PLAN_UNIT_HALF_STROKE,
        metrics.panelRadius,
      ),
    );
  }, withLocal);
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
    availableBounds: _getCardBoundsWithPanels(
      base,
      OUTBOUND_CARD_HEIGHT,
      metrics.cellRadius,
      OUTBOUND_LOCAL_POSE,
      [OUTBOUND_REMOTE_TOP_POSE, OUTBOUND_REMOTE_POSE],
      metrics,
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
    availableBounds: _getCardBoundsWithPanels(
      base,
      INBOUND_CARD_HEIGHT,
      metrics.inboundRadius,
      INBOUND_LOCAL_POSE,
      [INBOUND_REMOTE_POSE],
      metrics,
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
