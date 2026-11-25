import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import {
  getStockLabelSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  createPlanNeighbor,
  getLocalSumFromInput,
  getPlanSlotDiagnostic,
  PLAN_UNIT_HALF_STROKE,
  SCHEMA_PLAN_ITEM,
  type PlanThemeMetrics,
} from "../SchemaPlanLocalExecutionTextGeometry";
import { getPlanExchangeCardSlots } from "./getPlanExchangeCardSlots";
import { getMaxInboundRightAtResultFrame } from "./getPlanExchangeMotion";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SchemaPlanLocalExecution.schema";

function _getNativeRole(
  role: ResolvedVideoTheme["semantic"]["text"]["graphic"]["data"],
): ResolvedVideoTheme["semantic"]["text"]["graphic"]["data"] {
  return {
    ...role,
    fontStyle: undefined,
    letterSpacing: undefined,
    textTransform: undefined,
    fontVariantNumeric: undefined,
    strokeWidth: undefined,
    alpha: 1,
  };
}

function _getSlotVerticalBands(
  slot: TextSlot,
): ReadonlyArray<{ yMin: number; yMax: number }> {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  return getStockSlotLineBounds(slot);
}

function _getResultRegionBounds(
  slot: TextSlot,
  inboundRight: number,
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
  const left = Math.max(30 + metrics.localHalf + inset, inboundRight);
  const panelRight = 30 + 540 - metrics.localHalf - inset;
  const routeTop = 154 - metrics.localHalf;
  const routeBottom = 180 + metrics.localHalf;
  const hitsRoutes = _getSlotVerticalBands(slot).some((line) => {
    return line.yMax > routeTop && line.yMin < routeBottom;
  });
  const right = hitsRoutes ? Math.min(panelRight, 550) : panelRight;
  const top = 95 + metrics.localHalf;
  const bottom = 342 - PLAN_UNIT_HALF_STROKE;
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _createNativeRawResultSlot(
  slotId: string,
  fieldPath: readonly string[],
  tokenPath: string,
  text: string,
  role: ResolvedVideoTheme["semantic"]["text"]["graphic"]["data"],
  x: number,
  y: number,
  panelRight: number,
): SingleLineTextSlot {
  const nativeRole = _getNativeRole(role);
  return {
    item: SCHEMA_PLAN_ITEM,
    slotId,
    fieldPath,
    tokenPath,
    text,
    role: nativeRole,
    fontSize: nativeRole.fontSize,
    x,
    y,
    width: Math.max(0.01, panelRight - x),
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
  };
}

function _buildLocalResultRawSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: PlanThemeMetrics,
): SingleLineTextSlot[] {
  const panelRight = 30 + 540 - metrics.localHalf;
  const resultText = String(getLocalSumFromInput(input));
  return [
    _createNativeRawResultSlot(
      "localResult.value",
      ["rows"],
      "text.graphic.data",
      resultText,
      theme.semantic.text.graphic.data,
      360,
      216,
      panelRight,
    ),
    _createNativeRawResultSlot(
      "localResult.equals",
      ["request", "selectedCategory"],
      "text.graphic.smallCaption",
      "=",
      theme.semantic.text.graphic.smallCaption,
      345,
      248,
      panelRight,
    ),
    getLiteralDataTextSlot({
      theme,
      item: SCHEMA_PLAN_ITEM,
      slotId: "localResult.category",
      fieldPath: ["request", "selectedCategory"],
      text: input.request.selectedCategory,
      x: 360,
      y: 248,
      width: Math.max(0.01, panelRight - 360),
    }),
  ];
}

function _buildLocalResultSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: PlanThemeMetrics,
): TextSlot[] {
  const inboundRight = getMaxInboundRightAtResultFrame(theme);
  const diagnostic = getPlanSlotDiagnostic({
    theme,
    boxNeighbor: createPlanNeighbor("boundaries.local", "sketch.box"),
    shapeNeighbor: createPlanNeighbor("exchange.routes", "sketch.shape"),
    motionNeighbor: createPlanNeighbor(
      "exchange.inbound",
      "motion.travel.easing",
    ),
  });
  const headingBase = getStockLabelSlot(
    theme,
    SCHEMA_PLAN_ITEM,
    ["boundaryLabels", "result"],
    input.boundaryLabels.result,
    360,
    120,
    190,
    14,
    4,
  );
  return [headingBase, ..._buildLocalResultRawSlots(input, theme, metrics)].map(
    (slot) => {
      return {
        ...slot,
        availableBounds: _getResultRegionBounds(slot, inboundRight, metrics),
        ...diagnostic,
      };
    },
  );
}

/**
 * Declares outbound/inbound exchange cards and local query result slots for
 * `getSchemaPlanLocalExecutionTextSlots`.
 */
export function getPlanExchangeAndResultSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: PlanThemeMetrics,
): TextSlot[] {
  return [
    ...getPlanExchangeCardSlots(input, theme, metrics),
    ..._buildLocalResultSlots(input, theme, metrics),
  ];
}
