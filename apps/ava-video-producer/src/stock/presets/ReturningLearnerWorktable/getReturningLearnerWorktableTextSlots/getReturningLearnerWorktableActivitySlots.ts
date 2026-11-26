import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  RETURNING_LEARNER_ITEM,
  createReturningNeighbor,
  getReturningSlotDiagnostic,
  type ReturningBuildContext,
} from "../ReturningLearnerWorktableTextGeometry";
import {
  getReturningActivityGlyphObstacles,
  getReturningWorktableObstacles,
  shiftReturningObstacleBoxes,
} from "./getReturningLearnerWorktableObstacleBoxes";
import {
  getReturningForegroundActivityObstacles,
  getReturningPaperCardInnerBounds,
} from "./getReturningMovingSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";

export type { ReturningBuildContext };

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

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
  const initial: StockBoundsEdges = {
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
        getReturningForegroundActivityObstacles(context, pose, index),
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
  const cardInner = getReturningPaperCardInnerBounds(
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

function _makeCenteredActivitySlot(
  theme: ResolvedVideoTheme,
  index: number,
  field: "label" | "kindLabel",
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  fontSize: 12 | 14,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      RETURNING_LEARNER_ITEM,
      ["returnActivities", index, field],
      text,
      x,
      y,
      maxWidth,
      fontSize,
      3,
    ),
    anchor: "middle",
  };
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
  return [
    num,
    _makeCenteredActivitySlot(
      theme,
      index,
      "label",
      activity.label,
      labelX,
      460,
      245,
      14,
    ),
    _makeCenteredActivitySlot(
      theme,
      index,
      "kindLabel",
      input.activityLabels[activity.kind],
      labelX,
      526,
      260,
      12,
    ),
  ];
}

function _getKindLabelDiagnostic(
  context: Readonly<ReturningBuildContext>,
  index: number,
  travelNeighbor: ReturnType<typeof createReturningNeighbor>,
): ReturnType<typeof getReturningSlotDiagnostic> {
  const isLabelBlank =
    context.input.returnActivities[index].label.trim().length === 0;
  return getReturningSlotDiagnostic({
    theme: context.theme,
    ...(isLabelBlank
      ? {
          boxNeighbor: createReturningNeighbor(
            `returnActivities.${index}.paper`,
            "sketch.box",
          ),
          shapeNeighbor: createReturningNeighbor("worktables", "sketch.shape"),
        }
      : {}),
    motionNeighbor: travelNeighbor,
  });
}

function _getMountedActivityLabelSlots(
  context: Readonly<ReturningBuildContext>,
  index: number,
): WrappedTextSlot[] {
  const tableObstacles = getReturningWorktableObstacles(
    context.input,
    context.metrics,
  );
  const travelNeighbor = createReturningNeighbor(
    "returnActivities.travel",
    "motion.travel.easing",
  );
  const upperDiagnostic = getReturningSlotDiagnostic({
    theme: context.theme,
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
      availableBounds: _clearTableSlot(kindBase, tableObstacles),
      ..._getKindLabelDiagnostic(context, index, travelNeighbor),
    },
  ];
}

/**
 * Declares every activity paper badge slot plus conditionally mounted return
 * activity caption rows for activities that complete arrival within `0..179`.
 */
export function getReturningLearnerWorktableActivitySlots(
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
