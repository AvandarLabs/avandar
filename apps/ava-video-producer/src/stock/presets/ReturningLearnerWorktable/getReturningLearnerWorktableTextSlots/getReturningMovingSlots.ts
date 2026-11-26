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
  type ReturningBuildContext,
  type ReturningFramePose,
} from "../ReturningLearnerWorktableTextGeometry";
import {
  getReturningActivityCardObstaclesForPose,
  getReturningPortfolioObstaclesForPose,
  getReturningTeacherObstaclesForPose,
  getReturningWorktableObstacles,
  shiftReturningObstacleBoxes,
} from "./getReturningLearnerWorktableObstacleBoxes";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

function _getMovingSlotClearedBounds(
  baseSlot: WrappedTextSlot,
  context: Readonly<ReturningBuildContext>,
  getDeltaX: (pose: ReturningBuildContext["timeline"][number]) => number,
  getWorldObstacles: (
    pose: ReturningBuildContext["timeline"][number],
  ) => StockObstacleBox[],
): StockTextRectangle {
  const bands = getStockSlotLineBounds(baseSlot);
  return context.timeline.reduce<StockTextRectangle>((currentBounds, pose) => {
    const deltaX = getDeltaX(pose);
    const poseCanvas: StockTextRectangle = {
      x: STOCK_TEXT_CANVAS.x - deltaX,
      y: STOCK_TEXT_CANVAS.y,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    };
    const cleared = getBoundsClearedOfObstacles({
      bands,
      initial: CANVAS_EDGES,
      obstacles: shiftReturningObstacleBoxes(getWorldObstacles(pose), deltaX),
    });
    return getIntersectedStockBounds(
      currentBounds,
      getIntersectedStockBounds(cleared, poseCanvas),
    );
  }, STOCK_TEXT_CANVAS);
}

function _getPortfolioBaseSlots(
  context: Readonly<ReturningBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const learnerBase: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      RETURNING_LEARNER_ITEM,
      ["people", "learner"],
      input.people.learner,
      170,
      193,
      170,
      14,
      3,
    ),
    anchor: "middle",
  };
  const sampleBases = input.priorWork.map((_work, index): WrappedTextSlot => {
    return {
      ...getStockLabelSlot(
        theme,
        RETURNING_LEARNER_ITEM,
        ["priorWork", index, "sampleNumber"],
        String(index + 1),
        280 + index * 50,
        226,
        40,
        12,
        1,
      ),
      anchor: "middle",
    };
  });
  return [learnerBase, ...sampleBases];
}

function _getTeacherWorldObstacles(
  context: Readonly<ReturningBuildContext>,
  pose: ReturningBuildContext["timeline"][number],
  tableObstacles: readonly StockObstacleBox[],
): StockObstacleBox[] {
  const cards = context.input.returnActivities.flatMap((_activity, index) => {
    return getReturningActivityCardObstaclesForPose(
      context.input,
      pose,
      index,
      context.metrics,
    );
  });
  return [
    ...tableObstacles,
    ...getReturningTeacherObstaclesForPose(pose, context.metrics),
    ...cards,
  ];
}

function _getPortfolioSlots(
  context: Readonly<ReturningBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, metrics } = context;
  const tableObstacles = getReturningWorktableObstacles(input, metrics);
  const diagnostic = getReturningSlotDiagnostic({
    theme,
    boxNeighbor: createReturningNeighbor("priorWork.card", "sketch.box"),
    shapeNeighbor: createReturningNeighbor("portfolio.trail", "sketch.shape"),
    motionNeighbor: createReturningNeighbor(
      "portfolio.travel",
      "motion.travel.easing",
    ),
  });
  return _getPortfolioBaseSlots(context).map((baseSlot) => {
    return {
      ...baseSlot,
      availableBounds: _getMovingSlotClearedBounds(
        baseSlot,
        context,
        (pose) => {
          return pose.portfolioOffset;
        },
        (pose) => {
          return [
            ..._getTeacherWorldObstacles(context, pose, tableObstacles),
            ...getReturningPortfolioObstaclesForPose(input, pose, metrics),
          ];
        },
      ),
      ...diagnostic,
    };
  });
}

function _getTeacherSlot(
  context: Readonly<ReturningBuildContext>,
): WrappedTextSlot {
  const { input, theme, metrics } = context;
  const tableObstacles = getReturningWorktableObstacles(input, metrics);
  const teacherBase: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      RETURNING_LEARNER_ITEM,
      ["people", "teacher"],
      input.people.teacher,
      700,
      425,
      330,
      14,
      1,
    ),
    anchor: "middle",
  };
  return {
    ...teacherBase,
    availableBounds: _getMovingSlotClearedBounds(
      teacherBase,
      context,
      (pose) => {
        return pose.teacherX - 700;
      },
      (pose) => {
        return _getTeacherWorldObstacles(context, pose, tableObstacles);
      },
    ),
    ...getReturningSlotDiagnostic({
      theme,
      shapeNeighbor: createReturningNeighbor("worktables", "sketch.shape"),
      motionNeighbor: createReturningNeighbor(
        "teacher.travel",
        "motion.travel.easing",
      ),
    }),
  };
}

/** Returns the inner rounded-rect text bounds for one `ActivityPaper` card. */
export function getReturningPaperCardInnerBounds(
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

/** Returns foreground activity card + glyph obstacles for later activities. */
export function getReturningForegroundActivityObstacles(
  context: Readonly<ReturningBuildContext>,
  pose: Readonly<ReturningFramePose>,
  index: number,
): StockObstacleBox[] {
  return context.input.returnActivities.flatMap((_item, laterIndex) => {
    return laterIndex > index
      ? getReturningActivityCardObstaclesForPose(
          context.input,
          pose,
          laterIndex,
          context.metrics,
        )
      : [];
  });
}

/** Declares moving learner, portfolio badge, and teacher slots. */
export function getReturningMovingSlots(
  context: Readonly<ReturningBuildContext>,
): WrappedTextSlot[] {
  return [..._getPortfolioSlots(context), _getTeacherSlot(context)];
}
