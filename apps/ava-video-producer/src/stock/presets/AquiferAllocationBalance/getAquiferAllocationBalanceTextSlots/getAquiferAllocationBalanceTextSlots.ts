import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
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
import { buildAquiferOwnershipKeySlot } from "./buildAquiferOwnershipKeySlot";
import {
  getAquiferBudgetSlots,
  type AquiferBuildContext,
} from "./getAquiferBudgetSlots";
import { getAquiferClearanceRelations } from "./getAquiferClearanceRelations";
import { getAquiferObstacleBoxes } from "./getAquiferObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../AquiferAllocationBalance.schema";

type CaptionSpec = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  maxLines: number;
  hasShapeNeighbor: boolean;
  hasMotionNeighbor: boolean;
};

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;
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

function _getBoundaryCaptionSpecs(input: Readonly<Input>): CaptionSpec[] {
  return [
    {
      fieldPath: ["boundary", "label"],
      text: input.boundary.label,
      x: 32,
      y: 28,
      width: 420,
      maxLines: 3,
      hasShapeNeighbor: false,
      hasMotionNeighbor: false,
    },
    {
      fieldPath: ["boundary", "periodLabel"],
      text: input.boundary.periodLabel,
      x: 500,
      y: 28,
      width: 428,
      maxLines: 3,
      hasShapeNeighbor: false,
      hasMotionNeighbor: false,
    },
    {
      fieldPath: ["boundary", "scopeLabel"],
      text: input.boundary.scopeLabel,
      x: 32,
      y: 91,
      width: 896,
      maxLines: 1,
      hasShapeNeighbor: false,
      hasMotionNeighbor: false,
    },
  ];
}

function _getLowerCaptionSpecs(input: Readonly<Input>): CaptionSpec[] {
  return [
    {
      fieldPath: ["decision", "actorLabel"],
      text: input.decision.actorLabel,
      x: 32,
      y: 128,
      width: 420,
      maxLines: 3,
      hasShapeNeighbor: true,
      hasMotionNeighbor: true,
    },
    {
      fieldPath: ["decision", "actionLabel"],
      text: input.decision.actionLabel,
      x: 500,
      y: 128,
      width: 428,
      maxLines: 3,
      hasShapeNeighbor: true,
      hasMotionNeighbor: true,
    },
    {
      fieldPath: ["copy", "unit"],
      text: input.copy.unit,
      x: 740,
      y: 410,
      width: 188,
      maxLines: 1,
      hasShapeNeighbor: true,
      hasMotionNeighbor: true,
    },
    {
      fieldPath: ["copy", "disclaimer"],
      text: input.copy.disclaimer,
      x: 32,
      y: 589,
      width: 896,
      maxLines: 1,
      hasShapeNeighbor: false,
      hasMotionNeighbor: false,
    },
  ];
}

function _getCaptionSpecs(input: Readonly<Input>): CaptionSpec[] {
  return [..._getBoundaryCaptionSpecs(input), ..._getLowerCaptionSpecs(input)];
}

function _getCaptionSlots(
  context: Readonly<AquiferBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, timeline, metrics } = context;
  const obstacles = getAquiferObstacleBoxes({ input, timeline, metrics });
  return _getCaptionSpecs(input).map((spec) => {
    const baseSlot = getStockLabelSlot(
      theme,
      AQUIFER_ITEM,
      spec.fieldPath,
      spec.text,
      spec.x,
      spec.y,
      spec.width,
      12,
      spec.maxLines,
    );
    return {
      ...baseSlot,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(baseSlot),
        initial: CANVAS_EDGES,
        obstacles,
      }),
      ...getAquiferSlotDiagnostic({
        theme,
        shapeNeighbor: spec.hasShapeNeighbor
          ? createAquiferNeighbor("aquifer.cutaway", "sketch.shape")
          : undefined,
        motionNeighbor: spec.hasMotionNeighbor
          ? createAquiferNeighbor("planner.reach", "motion.travel.easing")
          : undefined,
      }),
    };
  });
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
    return buildAquiferOwnershipKeySlot(context, {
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
  const slots: TextSlot[] = [
    ..._getCaptionSlots(context),
    _getRequestedBoxSlot(context),
    ..._getFlowKeySlots(context),
    ...getAquiferBudgetSlots(context),
  ];
  return withStockTextClearance(slots, getAquiferClearanceRelations(input)).map(
    _clampClearedSlot,
  );
}
