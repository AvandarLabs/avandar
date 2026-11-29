import { prop } from "@avandar/utils";
import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  SCHOOL_LUNCH_BASE_TRAY_Y,
  SCHOOL_LUNCH_ITEM,
  createSchoolLunchNeighbor,
  getSchoolLunchLearnerX,
  getSchoolLunchSlotDiagnostic,
  type SchoolLunchFramePose,
  type SchoolLunchThemeMetrics,
} from "../SchoolLunchTrayCompositionTextGeometry";
import { getSchoolLunchCompartmentObstaclesForPose } from "./getSchoolLunchObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SchoolLunchTrayComposition.schema";

/** Shared theme, timeline, and stroke metrics for School Lunch slots. */
export type SchoolLunchBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly SchoolLunchFramePose[];
  metrics: Readonly<SchoolLunchThemeMetrics>;
};

type CompartmentBuildOptions = {
  context: Readonly<SchoolLunchBuildContext>;
  learnerIndex: number;
  componentIndex: number;
  isServed: boolean;
  hasAnyServedInColumn: boolean;
};

function _shiftBoxesY(
  boxes: readonly StockObstacleBox[],
  deltaY: number,
): StockObstacleBox[] {
  return boxes.map((box) => {
    return {
      xMin: box.xMin,
      xMax: box.xMax,
      yMin: box.yMin - deltaY,
      yMax: box.yMax - deltaY,
    };
  });
}

function _getMaxHalfStroke(
  context: Readonly<SchoolLunchBuildContext>,
  isServed: boolean,
): number {
  if (isServed || !context.input.emphasizeMissingComponents) {
    return context.metrics.hairlineHalfStroke;
  }
  return Math.max(
    context.metrics.hairlineHalfStroke,
    ...context.timeline.map(prop("emphasisHalfStroke")),
  );
}

function _getCompartmentContainer(
  baseSlot: WrappedTextSlot,
  learnerX: number,
  baseCompY: number,
  maxHalfStroke: number,
  context: Readonly<SchoolLunchBuildContext>,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 130,
    height: 70,
    radius: context.metrics.compartmentRadius,
    stroke: maxHalfStroke,
    top: baseCompY,
  });
  const horizontalMargin = maxHalfStroke + inset;
  const innerRect: StockTextRectangle = {
    x: learnerX - 65 + horizontalMargin,
    y: baseCompY + maxHalfStroke,
    width: Math.max(0.01, 130 - horizontalMargin * 2),
    height: Math.max(0.01, 70 - maxHalfStroke * 2),
  };
  return context.timeline.reduce<StockTextRectangle>((current, pose) => {
    return getIntersectedStockBounds(current, {
      x: STOCK_TEXT_CANVAS.x,
      y: STOCK_TEXT_CANVAS.y - (pose.trayY - SCHOOL_LUNCH_BASE_TRAY_Y),
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
  }, innerRect);
}

function _buildBaseCompartmentSlot(
  context: Readonly<SchoolLunchBuildContext>,
  learnerIndex: number,
  componentIndex: number,
  learnerX: number,
  baseCompY: number,
): WrappedTextSlot {
  const { input, theme } = context;
  const component = input.plannedComponents[componentIndex];
  if (input.showComponentNames) {
    return {
      ...getStockLabelSlot(
        theme,
        SCHOOL_LUNCH_ITEM,
        ["plannedComponents", componentIndex, "label"],
        component.label,
        learnerX - 34,
        baseCompY + 14,
        96,
        12,
        4,
      ),
      slotId: `trays.${learnerIndex}.compartments.${componentIndex}.label`,
    };
  }
  return {
    ...getStockLabelSlot(
      theme,
      SCHOOL_LUNCH_ITEM,
      ["plannedComponents", componentIndex],
      String(componentIndex + 1),
      learnerX + 10,
      baseCompY + 39,
      24,
      14,
      1,
    ),
    slotId: `trays.${learnerIndex}.compartments.${componentIndex}.index`,
    breakLongWords: false,
  };
}

function _getCompartmentDiagnostic(
  theme: ResolvedVideoTheme,
  slotId: string,
  hasAnyServedInColumn: boolean,
): ReturnType<typeof getSchoolLunchSlotDiagnostic> {
  return getSchoolLunchSlotDiagnostic({
    theme,
    boxNeighbor: createSchoolLunchNeighbor(
      `${slotId}.compartment`,
      "sketch.box",
    ),
    shapeNeighbor: hasAnyServedInColumn
      ? createSchoolLunchNeighbor(`${slotId}.utensil`, "sketch.shape")
      : undefined,
    motionKinds: hasAnyServedInColumn ? ["travel", "exit"] : ["travel"],
    motionNeighbor: createSchoolLunchNeighbor(
      "trays.travel",
      "motion.travel.easing",
    ),
  });
}

function _getCompartmentObstacles(
  context: Readonly<SchoolLunchBuildContext>,
  learnerIndex: number,
): StockObstacleBox[] {
  const { input, timeline, metrics } = context;
  return timeline.flatMap((pose) => {
    const poseBoxes = getSchoolLunchCompartmentObstaclesForPose({
      input,
      learnerIndex,
      pose,
      metrics,
    });
    return _shiftBoxesY(poseBoxes, pose.trayY - SCHOOL_LUNCH_BASE_TRAY_Y);
  });
}

function _buildCompartmentSlot({
  context,
  learnerIndex,
  componentIndex,
  isServed,
  hasAnyServedInColumn,
}: Readonly<CompartmentBuildOptions>): WrappedTextSlot {
  const { input, theme } = context;
  const learnerX = getSchoolLunchLearnerX(learnerIndex, input.learners.length);
  const baseCompY = SCHOOL_LUNCH_BASE_TRAY_Y + componentIndex * 72;
  const baseSlot = _buildBaseCompartmentSlot(
    context,
    learnerIndex,
    componentIndex,
    learnerX,
    baseCompY,
  );
  const container = _getCompartmentContainer(
    baseSlot,
    learnerX,
    baseCompY,
    _getMaxHalfStroke(context, isServed),
    context,
  );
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
      obstacles: _getCompartmentObstacles(context, learnerIndex),
    }),
    ..._getCompartmentDiagnostic(theme, baseSlot.slotId, hasAnyServedInColumn),
  };
}

/** Declares all tray compartment name or index slots across every learner. */
export function getSchoolLunchCompartmentSlots(
  context: Readonly<SchoolLunchBuildContext>,
): WrappedTextSlot[] {
  const { input } = context;
  return input.learners.flatMap((learner, learnerIndex) => {
    const tray = input.trays.find((candidate) => {
      return candidate.learnerId === learner.id;
    });
    const servedIds = new Set(tray?.componentIds ?? []);
    const hasAnyServedInColumn = servedIds.size > 0;
    return input.plannedComponents.map((component, componentIndex) => {
      return _buildCompartmentSlot({
        context,
        learnerIndex,
        componentIndex,
        isServed: servedIds.has(component.id),
        hasAnyServedInColumn,
      });
    });
  });
}
