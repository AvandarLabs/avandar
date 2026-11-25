import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  RETURNING_LEARNER_ITEM,
  RETURNING_UNIT_HALF_STROKE,
  createReturningNeighbor,
  getReturningSlotDiagnostic,
  type ReturningFramePose,
  type ReturningThemeMetrics,
} from "../ReturningLearnerWorktableTextGeometry";
import {
  getReturningActivityCardObstaclesForPose,
  getReturningActivityGlyphObstacles,
  getReturningWorktableObstacles,
  shiftReturningObstacleBoxes,
} from "./getReturningLearnerWorktableObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ReturningLearnerWorktable.schema";

/** Shared theme, timeline, and obstacle context for Returning Learner slots. */
export type ReturningBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly ReturningFramePose[];
  metrics: ReturningThemeMetrics;
};

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _getPaperCardInnerBounds(
  baseSlot: WrappedTextSlot,
  canonicalX: number,
  activityRadius: number,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 44,
    height: 46,
    radius: activityRadius,
    stroke: RETURNING_UNIT_HALF_STROKE,
    top: 342,
  });
  return {
    x: canonicalX - 22 + RETURNING_UNIT_HALF_STROKE + inset,
    y: 342 + RETURNING_UNIT_HALF_STROKE,
    width: Math.max(0.01, 44 - (RETURNING_UNIT_HALF_STROKE + inset) * 2),
    height: Math.max(0.01, 46 - RETURNING_UNIT_HALF_STROKE * 2),
  };
}

function _getForegroundActivityObstacles(
  input: Readonly<Input>,
  pose: Readonly<ReturningFramePose>,
  index: number,
): StockObstacleBox[] {
  return input.returnActivities.flatMap((_laterActivity, laterIndex) => {
    return laterIndex > index
      ? getReturningActivityCardObstaclesForPose(input, pose, laterIndex)
      : [];
  });
}

function _getPaperPoseBounds(
  baseSlot: WrappedTextSlot,
  context: Readonly<ReturningBuildContext>,
  index: number,
  cardInner: Readonly<StockTextRectangle>,
): StockTextRectangle {
  const { input, timeline, metrics } = context;
  const canonicalX = 300 + index * 110;
  const bands = getStockSlotLineBounds(baseSlot);
  const glyphObstacles = getReturningActivityGlyphObstacles(
    canonicalX,
    input.returnActivities[index].kind === "review",
    metrics,
  );
  const visible = timeline.filter((pose) => {
    return pose.activityVisible[index];
  });
  const poses = visible.length > 0 ? visible : [timeline[179]];
  const initial = {
    left: cardInner.x,
    top: cardInner.y,
    right: cardInner.x + cardInner.width,
    bottom: cardInner.y + cardInner.height,
  };
  return poses.reduce<StockTextRectangle>((currentBounds, pose) => {
    const deltaX = pose.activityX[index] - canonicalX;
    const poseCanvas: StockTextRectangle = {
      ...STOCK_TEXT_CANVAS,
      x: STOCK_TEXT_CANVAS.x - deltaX,
    };
    const obstacles = [
      ...glyphObstacles,
      ...shiftReturningObstacleBoxes(
        _getForegroundActivityObstacles(input, pose, index),
        deltaX,
      ),
    ];
    const cleared = getBoundsClearedOfObstacles({ bands, initial, obstacles });
    return getIntersectedStockBounds(
      currentBounds,
      getIntersectedStockBounds(cleared, poseCanvas),
    );
  }, cardInner);
}

function _getPaperNumberSlot(
  context: Readonly<ReturningBuildContext>,
  index: number,
): WrappedTextSlot {
  const canonicalX = 300 + index * 110;
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      context.theme,
      RETURNING_LEARNER_ITEM,
      ["returnActivities", index, "paperNumber"],
      String(index + 1),
      canonicalX,
      384,
      36,
      12,
      1,
    ),
    anchor: "middle",
  };
  const cardInner = _getPaperCardInnerBounds(
    baseSlot,
    canonicalX,
    context.metrics.activityRadius,
  );
  return {
    ...baseSlot,
    availableBounds: _getPaperPoseBounds(baseSlot, context, index, cardInner),
    ...getReturningSlotDiagnostic({
      theme: context.theme,
      boxNeighbor: createReturningNeighbor(
        `returnActivities.${index}.paper`,
        "sketch.box",
      ),
      shapeNeighbor: createReturningNeighbor(
        `returnActivities.${index}.glyph`,
        "sketch.shape",
      ),
      motionNeighbor: createReturningNeighbor(
        "returnActivities.travel",
        "motion.travel.easing",
      ),
    }),
  };
}

function _clearTableSlot(
  baseSlot: WrappedTextSlot,
  obstacles: readonly StockObstacleBox[],
): StockTextRectangle {
  return getBoundsClearedOfObstacles({
    bands: getStockSlotLineBounds(baseSlot),
    initial: CANVAS_EDGES,
    obstacles,
  });
}

function _getActivityLabelBaseSlots(
  context: Readonly<ReturningBuildContext>,
  index: number,
): readonly [WrappedTextSlot, WrappedTextSlot, WrappedTextSlot] {
  const { input, theme } = context;
  const activity = input.returnActivities[index];
  const labelX = 180 + index * 300;
  const num = getStockLabelSlot(
    theme,
    RETURNING_LEARNER_ITEM,
    ["returnActivities", index, "number"],
    String(index + 1),
    labelX - 138,
    460,
    24,
    14,
    1,
  );
  const label = getStockLabelSlot(
    theme,
    RETURNING_LEARNER_ITEM,
    ["returnActivities", index, "label"],
    activity.label,
    labelX,
    460,
    245,
    14,
    3,
  );
  const kind = getStockLabelSlot(
    theme,
    RETURNING_LEARNER_ITEM,
    ["returnActivities", index, "kindLabel"],
    input.activityLabels[activity.kind],
    labelX,
    526,
    260,
    12,
    3,
  );
  return [num, { ...label, anchor: "middle" }, { ...kind, anchor: "middle" }];
}

function _getMountedActivityLabelSlots(
  context: Readonly<ReturningBuildContext>,
  index: number,
): WrappedTextSlot[] {
  const { input, theme, metrics } = context;
  const tableObstacles = getReturningWorktableObstacles(input, metrics);
  const travelNeighbor = createReturningNeighbor(
    "returnActivities.travel",
    "motion.travel.easing",
  );
  const upperDiagnostic = getReturningSlotDiagnostic({
    theme,
    shapeNeighbor: createReturningNeighbor("worktables", "sketch.shape"),
    motionNeighbor: travelNeighbor,
  });
  const [numberBase, labelBase, kindBase] = _getActivityLabelBaseSlots(
    context,
    index,
  );
  return [
    {
      ...numberBase,
      availableBounds: _clearTableSlot(numberBase, tableObstacles),
      ...upperDiagnostic,
    },
    {
      ...labelBase,
      availableBounds: _clearTableSlot(labelBase, tableObstacles),
      ...upperDiagnostic,
    },
    {
      ...kindBase,
      availableBounds: STOCK_TEXT_CANVAS,
      ...getReturningSlotDiagnostic({ theme, motionNeighbor: travelNeighbor }),
    },
  ];
}

/**
 * Declares every activity paper badge slot plus conditionally mounted return
 * activity caption rows for activities that complete arrival within `0..179`.
 */
export function getReturningActivitySlots(
  context: Readonly<ReturningBuildContext>,
  mountedActivityIndices: readonly number[],
): WrappedTextSlot[] {
  const paperSlots = context.input.returnActivities.map((_activity, index) => {
    return _getPaperNumberSlot(context, index);
  });
  const mountedLabelSlots = mountedActivityIndices.flatMap((index) => {
    return _getMountedActivityLabelSlots(context, index);
  });
  return [...paperSlots, ...mountedLabelSlots];
}
