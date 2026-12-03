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
  DETOUR_UNIT_HALF_STROKE,
  EXCEPTION_DETOUR_ITEM,
  createDetourNeighbor,
  getDetourSlotDiagnostic,
  getDetourThemeMetrics,
  getDetourTimelineFromTheme,
  type DetourFramePose,
  type DetourThemeMetrics,
} from "../ExceptionDetourTextGeometry";
import { getDetourClearanceRelations } from "./getDetourClearanceRelations";
import { getDetourObstaclesForPose } from "./getDetourObstaclesForPose";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../ExceptionDetour.schema";

type DetourBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly DetourFramePose[];
  metrics: Readonly<DetourThemeMetrics>;
};

type DetourSlotSpec = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  isInsideOutcomeCard: boolean;
  isVisible: (pose: Readonly<DetourFramePose>) => boolean;
};

function _getOutcomeCardInnerRect(
  baseSlot: WrappedTextSlot,
  targetY: number,
  cardRadius: number,
): StockTextRectangle {
  const cardTop = targetY - 46;
  const cornerInset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 220,
    height: 112,
    radius: cardRadius,
    stroke: DETOUR_UNIT_HALF_STROKE,
    top: cardTop,
  });
  return getIntersectedStockBounds(STOCK_TEXT_CANVAS, {
    x: 690 + DETOUR_UNIT_HALF_STROKE + cornerInset,
    y: cardTop + DETOUR_UNIT_HALF_STROKE,
    width: Math.max(0.01, 220 - (DETOUR_UNIT_HALF_STROKE + cornerInset) * 2),
    height: 112 - DETOUR_UNIT_HALF_STROKE * 2,
  });
}

function _getRuleGateSpecs(input: Readonly<Input>): DetourSlotSpec[] {
  const side = input.detourSide === "above" ? -1 : 1;
  const ruleVisible = (pose: Readonly<DetourFramePose>) => {
    return pose.ruleVisible;
  };
  return [
    {
      fieldPath: ["rule", "label"],
      text: input.rule.label,
      x: 480,
      y: 50,
      width: 840,
      fontSize: 24,
      maxLines: 3,
      isInsideOutcomeCard: false,
      isVisible: ruleVisible,
    },
    {
      fieldPath: ["rule", "outcome"],
      text: input.rule.outcome,
      x: 790,
      y: side < 0 ? 330 : 210,
      width: 200,
      fontSize: 18,
      maxLines: 4,
      isInsideOutcomeCard: false,
      isVisible: ruleVisible,
    },
    {
      fieldPath: ["pathLabels", "standard"],
      text: input.pathLabels.standard,
      x: 550,
      y: side < 0 ? 340 : 240,
      width: 210,
      fontSize: 16,
      maxLines: 3,
      isInsideOutcomeCard: false,
      isVisible: ruleVisible,
    },
  ];
}

function _getExceptionRouteSpecs(input: Readonly<Input>): DetourSlotSpec[] {
  const targetY = input.detourSide === "above" ? 180 : 420;
  const routeVisible = (pose: Readonly<DetourFramePose>) => {
    return pose.routeVisible;
  };
  return [
    {
      fieldPath: ["pathLabels", "exception"],
      text: input.pathLabels.exception,
      x: 515,
      y: targetY + (input.detourSide === "above" ? -58 : 20),
      width: 240,
      fontSize: 16,
      maxLines: 3,
      isInsideOutcomeCard: false,
      isVisible: routeVisible,
    },
    {
      fieldPath: ["exception", "condition"],
      text: input.exception.condition,
      x: 220,
      y: targetY - 10,
      width: 250,
      fontSize: 16,
      maxLines: 4,
      isInsideOutcomeCard: false,
      isVisible: routeVisible,
    },
    {
      fieldPath: ["exception", "outcome"],
      text: input.exception.outcome,
      x: 800,
      y: targetY - 16,
      width: 194,
      fontSize: 18,
      maxLines: 4,
      isInsideOutcomeCard: true,
      isVisible: routeVisible,
    },
  ];
}

function _getCaseLabelSpec(input: Readonly<Input>): DetourSlotSpec {
  return {
    fieldPath: ["caseLabel"],
    text: input.caseLabel,
    x: 480,
    y: 546,
    width: 820,
    fontSize: 18,
    maxLines: 2,
    isInsideOutcomeCard: false,
    isVisible: (pose) => {
      return pose.caseVisible;
    },
  };
}

function _buildBaseDetourSlot(
  theme: ResolvedVideoTheme,
  spec: Readonly<DetourSlotSpec>,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      EXCEPTION_DETOUR_ITEM,
      spec.fieldPath,
      spec.text,
      spec.x,
      spec.y,
      spec.width,
      spec.fontSize,
      spec.maxLines,
    ),
    anchor: "middle",
  };
}

function _finalizeDetourSlot(
  context: Readonly<DetourBuildContext>,
  spec: Readonly<DetourSlotSpec>,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const targetY = input.detourSide === "above" ? 180 : 420;
  const baseSlot = _buildBaseDetourSlot(theme, spec);
  const container = spec.isInsideOutcomeCard
    ? _getOutcomeCardInnerRect(baseSlot, targetY, metrics.cardRadius)
    : STOCK_TEXT_CANVAS;
  const obstacles = timeline.filter(spec.isVisible).flatMap((pose) => {
    return getDetourObstaclesForPose({
      input,
      pose,
      metrics,
      includeOutcomeCard: !spec.isInsideOutcomeCard,
    });
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: {
        left: container.x,
        top: container.y,
        right: container.x + container.width,
        bottom: container.y + container.height,
      },
      obstacles,
    }),
    ...getDetourSlotDiagnostic({
      theme,
      boxNeighbor: createDetourNeighbor("exception.outcome.card", "sketch.box"),
      shapeNeighbor: createDetourNeighbor("detour.route", "sketch.shape"),
      motionNeighbor: createDetourNeighbor(
        "case.travel",
        "motion.travel.easing",
      ),
    }),
  };
}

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

/**
 * Declares all seven rule, path, exception, and case text slots for
 * `exception-detour` with full-timeline cubic curve, latch, and bracket bounds.
 */
export function getExceptionDetourTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context: DetourBuildContext = {
    input,
    theme,
    timeline: getDetourTimelineFromTheme(input, theme),
    metrics: getDetourThemeMetrics(theme),
  };
  const specs = [
    ..._getRuleGateSpecs(input),
    ..._getExceptionRouteSpecs(input),
    _getCaseLabelSpec(input),
  ];
  const slots = specs.map((spec) => {
    return _finalizeDetourSlot(context, spec);
  });
  return withStockTextClearance(slots, getDetourClearanceRelations(input)).map(
    _clampClearedSlot,
  );
}
