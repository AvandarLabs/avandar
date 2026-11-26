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
  REHEARSAL_REFERENCE_LEARNER_X,
  REHEARSAL_UNIT_HALF_STROKE,
  SCHOOL_REHEARSAL_ITEM,
  createRehearsalNeighbor,
  getRehearsalSlotDiagnostic,
  type RehearsalFramePose,
  type RehearsalThemeMetrics,
} from "../SchoolTransitionRehearsalTextGeometry";
import { getRehearsalStripForegroundObstacles } from "./getRehearsalObstacleHelpers";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SchoolTransitionRehearsal.schema";

type StripSlotOptions = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  timeline: readonly RehearsalFramePose[];
  metrics: Readonly<RehearsalThemeMetrics>;
};

const UNIT = REHEARSAL_UNIT_HALF_STROKE;
const STRIP_LEFT = REHEARSAL_REFERENCE_LEARNER_X - 160;
const STRIP_RIGHT = REHEARSAL_REFERENCE_LEARNER_X + 160;

function _intersectCanvasPoses(
  initial: Readonly<StockTextRectangle>,
  timeline: readonly RehearsalFramePose[],
): StockTextRectangle {
  return timeline.reduce<StockTextRectangle>((current, pose) => {
    const deltaX = pose.learnerX - REHEARSAL_REFERENCE_LEARNER_X;
    return getIntersectedStockBounds(current, {
      x: STOCK_TEXT_CANVAS.x - deltaX,
      y: STOCK_TEXT_CANVAS.y,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
  }, initial);
}

function _getStripContainer(
  baseSlot: WrappedTextSlot,
  index: number,
  timeline: readonly RehearsalFramePose[],
  metrics: Readonly<RehearsalThemeMetrics>,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 320,
    height: 100,
    radius: metrics.stripCornerRadius,
    stroke: UNIT,
    top: 430,
  });
  const leftEdge =
    index === 0
      ? STRIP_LEFT + UNIT + inset
      : REHEARSAL_REFERENCE_LEARNER_X + UNIT;
  const rightEdge =
    index === 0
      ? REHEARSAL_REFERENCE_LEARNER_X - UNIT
      : STRIP_RIGHT - UNIT - inset;
  return _intersectCanvasPoses(
    {
      x: leftEdge,
      y: 430 + UNIT,
      width: Math.max(0.01, rightEdge - leftEdge),
      height: 100 - UNIT * 2,
    },
    timeline,
  );
}

function _buildStripActionSlot(
  options: Readonly<StripSlotOptions>,
  index: number,
  foreground: readonly StockObstacleBox[],
  diagnostic: ReturnType<typeof getRehearsalSlotDiagnostic>,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = options;
  const baseSlot = getStockLabelSlot(
    theme,
    SCHOOL_REHEARSAL_ITEM,
    ["stops", index, "actionLabel"],
    input.stops[index].actionLabel,
    REHEARSAL_REFERENCE_LEARNER_X - 150 + index * 160,
    450,
    140,
    12,
    5,
  );
  const container = _getStripContainer(baseSlot, index, timeline, metrics);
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
      obstacles: foreground,
    }),
    ...diagnostic,
  };
}

/**
 * Declares moving practice-strip action label slots for
 * `school-transition-rehearsal` with rounded-corner insets, multi-pose canvas
 * bounds, and shifted foreground guide obstacles.
 */
export function getRehearsalPracticeStripSlots(
  options: Readonly<StripSlotOptions>,
): WrappedTextSlot[] {
  if (!options.input.showPracticeStrip) {
    return [];
  }
  const foreground = getRehearsalStripForegroundObstacles(options.timeline);
  const diagnostic = getRehearsalSlotDiagnostic({
    theme: options.theme,
    boxNeighbor: createRehearsalNeighbor("practice.strip", "sketch.box"),
    shapeNeighbor: createRehearsalNeighbor("practice.divider", "sketch.shape"),
    motionKinds: ["travel"],
    motionNeighbor: createRehearsalNeighbor(
      "learner.travel",
      "motion.travel.easing",
    ),
  });
  return options.input.stops.map((_stop, index) => {
    return _buildStripActionSlot(options, index, foreground, diagnostic);
  });
}
