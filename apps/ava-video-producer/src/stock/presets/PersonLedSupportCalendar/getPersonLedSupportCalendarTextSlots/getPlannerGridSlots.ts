import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  PLANNER_CALENDAR_ITEM,
  PLANNER_UNIT_HALF_STROKE,
  createPlannerNeighbor,
  getPlannerSlotDiagnostic,
  type PlannerFramePose,
  type PlannerThemeMetrics,
} from "../PersonLedSupportCalendarTextGeometry";
import { getPlannerObstacleBoxes } from "./getPlannerObstacleBoxes";
import {
  getClippedSegmentBoxesForBands,
  type PlannerPoseObstacles,
} from "./getPlannerSegmentObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PersonLedSupportCalendar.schema";

/** Shared theme, timeline, and scaled geometry context for planner slots. */
export type PlannerBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly PlannerFramePose[];
  metrics: PlannerThemeMetrics;
};

/** Options for clearing one stationary planner text slot against poses. */
export type PlannerStaticClearedSlotOptions = {
  baseSlot: WrappedTextSlot;
  initial: Readonly<StockBoundsEdges>;
  poses: readonly PlannerFramePose[];
  getObstacles: (pose: PlannerFramePose) => PlannerPoseObstacles;
  theme: ResolvedVideoTheme;
};

/** Full viewBox edges for outer canvas clearance checks. */
export const PLANNER_CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

/** Computes inner panel edges inset by border stroke and rounded corners. */
export function getPlannerPanelInnerEdges(
  slot: WrappedTextSlot,
  metrics: Readonly<PlannerThemeMetrics>,
): StockBoundsEdges {
  const half = PLANNER_UNIT_HALF_STROKE;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: 620,
    height: 355,
    radius: metrics.panelRadius,
    stroke: half,
    top: 110,
  });
  return {
    left: 180 + half + inset,
    top: 110 + half,
    right: 800 - half - inset,
    bottom: 465 - half,
  };
}

/** Clears one stationary planner slot against pose boxes and segments. */
export function buildPlannerStaticClearedSlot(
  options: Readonly<PlannerStaticClearedSlotOptions>,
): WrappedTextSlot {
  const { baseSlot, initial, poses, getObstacles, theme } = options;
  const bands = getStockSlotLineBounds(baseSlot);
  const obstacles =
    bands.length === 0
      ? []
      : poses.flatMap((pose) => {
          const collected = getObstacles(pose);
          return [
            ...collected.boxes,
            ...getClippedSegmentBoxesForBands(collected.segments, bands),
          ];
        });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({ bands, initial, obstacles }),
    ...getPlannerSlotDiagnostic({
      theme,
      boxNeighbor: createPlannerNeighbor("planner.grid", "sketch.box"),
      shapeNeighbor: createPlannerNeighbor("planner.arms", "sketch.shape"),
      motionNeighbor: createPlannerNeighbor(
        "planner.motion",
        "motion.travel.easing",
      ),
    }),
  };
}

function _getDaySlots(
  context: Readonly<PlannerBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, timeline, metrics } = context;
  const columnWidth = 540 / input.days.length;
  return input.days.map((day, column) => {
    const baseSlot = getStockLabelSlot(
      theme,
      PLANNER_CALENDAR_ITEM,
      ["days", column, "label"],
      day.label,
      248 + column * columnWidth,
      134,
      columnWidth - 16,
      12,
      4,
    );
    return buildPlannerStaticClearedSlot({
      baseSlot,
      initial: getPlannerPanelInnerEdges(baseSlot, metrics),
      poses: timeline,
      getObstacles: (pose) => {
        return getPlannerObstacleBoxes({
          input,
          pose,
          metrics,
          panelMode: "borders",
          includeGridCells: true,
          includeSupportCard: true,
        });
      },
      theme,
    });
  });
}

function _getBandSlots(
  context: Readonly<PlannerBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, timeline, metrics } = context;
  const rowHeight = 228 / input.timeBands.length;
  return input.timeBands.map((band, row) => {
    const baseSlot = getStockLabelSlot(
      theme,
      PLANNER_CALENDAR_ITEM,
      ["timeBands", row, "label"],
      band.label,
      62,
      244 + row * rowHeight,
      155,
      12,
      3,
    );
    return buildPlannerStaticClearedSlot({
      baseSlot,
      initial: PLANNER_CANVAS_EDGES,
      poses: timeline,
      getObstacles: (pose) => {
        return getPlannerObstacleBoxes({
          input,
          pose,
          metrics,
          panelMode: "solid",
          includeGridCells: false,
          includeSupportCard: true,
        });
      },
      theme,
    });
  });
}

/** Builds checked day-heading and time-band text slots for the grid. */
export function getPlannerGridSlots(
  context: Readonly<PlannerBuildContext>,
): WrappedTextSlot[] {
  return [..._getDaySlots(context), ..._getBandSlots(context)];
}
