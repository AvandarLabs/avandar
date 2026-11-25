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
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { ReturningBuildContext } from "./getReturningLearnerWorktableActivitySlots";

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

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
            ...tableObstacles,
            ...getReturningPortfolioObstaclesForPose(input, pose, metrics),
          ];
        },
      ),
      ...diagnostic,
    };
  });
}

function _getTeacherWorldObstacles(
  context: Readonly<ReturningBuildContext>,
  pose: ReturningBuildContext["timeline"][number],
  tableObstacles: readonly StockObstacleBox[],
): StockObstacleBox[] {
  const cards = context.input.returnActivities.flatMap((_activity, index) => {
    return getReturningActivityCardObstaclesForPose(context.input, pose, index);
  });
  return [
    ...tableObstacles,
    ...getReturningTeacherObstaclesForPose(pose, context.metrics),
    ...cards,
  ];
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

/** Declares moving learner, portfolio badge, and teacher slots. */
export function getReturningMovingSlots(
  context: Readonly<ReturningBuildContext>,
): WrappedTextSlot[] {
  return [..._getPortfolioSlots(context), _getTeacherSlot(context)];
}
