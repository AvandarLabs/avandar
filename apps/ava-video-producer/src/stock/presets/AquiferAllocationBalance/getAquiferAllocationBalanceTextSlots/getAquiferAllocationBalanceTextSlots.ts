import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  AQUIFER_ITEM,
  createAquiferNeighbor,
  getAquiferSlotDiagnostic,
  getAquiferThemeMetrics,
  getAquiferTimelineFromTheme,
} from "../AquiferAllocationBalanceTextGeometry";
import { createAquiferOwnershipKeySlot } from "./createAquiferOwnershipKeySlot";
import {
  getAquiferBudgetSlots,
  type AquiferBuildContext,
} from "./getAquiferBudgetSlots";
import { getAquiferCaptionSlots } from "./getAquiferCaptionSlots";
import { getAquiferClearanceRelations } from "./getAquiferClearanceRelations";
import { getAquiferObstacleBoxes } from "./getAquiferObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../AquiferAllocationBalance.schema";

const REQUEST_STROKE_HALF = 0.5;

function _clampClearedSlot(slot: TextSlot): TextSlot {
  return slot.availableBounds
    ? {
        ...slot,
        availableBounds: getIntersectedStockBounds(
          slot.availableBounds,
          slot.availableBounds,
        ),
      }
    : slot;
}

function _getRequestedBoxSlot(
  context: Readonly<AquiferBuildContext>,
): WrappedTextSlot {
  const { input, theme, metrics } = context;
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      AQUIFER_ITEM,
      ["copy", "requested"],
      input.copy.requested,
      44,
      338,
      186,
      12,
      3,
    ),
    slotId: "cutaway.requested",
  };
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 210,
    height: 78,
    radius: metrics.requestCornerRadius,
    stroke: REQUEST_STROKE_HALF,
    top: 320,
  });
  const innerBounds: StockTextRectangle = {
    x: 32 + REQUEST_STROKE_HALF + inset,
    y: 320 + REQUEST_STROKE_HALF,
    width: Math.max(0.01, 210 - (REQUEST_STROKE_HALF + inset) * 2),
    height: 78 - REQUEST_STROKE_HALF * 2,
  };
  return {
    ...baseSlot,
    availableBounds: getIntersectedStockBounds(STOCK_TEXT_CANVAS, innerBounds),
    ...getAquiferSlotDiagnostic({
      theme,
      boxNeighbor: createAquiferNeighbor("request.boundary", "sketch.box"),
      motionNeighbor: createAquiferNeighbor(
        "aquifer.flows",
        "motion.travel.easing",
      ),
    }),
  };
}

function _getFlowKeySlots(
  context: Readonly<AquiferBuildContext>,
): WrappedTextSlot[] {
  const flowSpecs = [
    { id: "recharge", path: ["flows", "rechargeM3"], num: 1, cx: 92, cy: 260 },
    {
      id: "approved",
      path: ["flows", "approvedWithdrawalM3"],
      num: 2,
      cx: 868,
      cy: 220,
    },
    {
      id: "natural",
      path: ["flows", "naturalOutflowM3"],
      num: 3,
      cx: 868,
      cy: 330,
    },
    ...(context.input.showUnallocatedRequest
      ? [{ id: "unallocated", path: ["flows"], num: 4, cx: 18, cy: 405.5 }]
      : []),
  ];
  return flowSpecs.map((spec) => {
    return createAquiferOwnershipKeySlot(context, {
      slotId: `flowKeys.${spec.id}`,
      fieldPath: spec.path,
      keyNumber: spec.num,
      cx: spec.cx,
      cy: spec.cy,
      includeBoxNeighbor: spec.id === "unallocated",
      includeMotionNeighbor: true,
    });
  });
}

/**
 * Declares every checked caption, cutaway request, flow ownership key, and
 * budget text slot for `aquifer-allocation-balance`.
 */
export function getAquiferAllocationBalanceTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context: AquiferBuildContext = {
    input,
    theme,
    timeline: getAquiferTimelineFromTheme(input, theme),
    metrics: getAquiferThemeMetrics(theme),
  };
  const obstacles = getAquiferObstacleBoxes({
    input,
    timeline: context.timeline,
    metrics: context.metrics,
  });
  const slots: TextSlot[] = [
    ...getAquiferCaptionSlots(context, obstacles),
    _getRequestedBoxSlot(context),
    ..._getFlowKeySlots(context),
    ...getAquiferBudgetSlots(context, obstacles),
  ];
  return withStockTextClearance(slots, getAquiferClearanceRelations(input)).map(
    _clampClearedSlot,
  );
}
