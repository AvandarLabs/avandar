import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  TEACHER_COVER_ITEM,
  createCoverNeighbor,
  getCoverSlotDiagnostic,
  type CoverSlotDiagnostic,
} from "../TeacherLearningCoverTextGeometry";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { CoverBuildContext } from "./getCoverRoomAndBoardSlots";

function _getLearnerDiagnostic(
  context: Readonly<CoverBuildContext>,
): CoverSlotDiagnostic | undefined {
  return getCoverSlotDiagnostic({
    theme: context.theme,
    shapeNeighbor: createCoverNeighbor("classroom.desks", "sketch.shape"),
    ...(context.input.showClassroomResponsibility
      ? {
          motionKinds: ["travel"] as const,
          motionNeighbor: createCoverNeighbor(
            "classroom.responsibility",
            "motion.travel.easing",
          ),
        }
      : {}),
  });
}

function _getAllLearnerObstacles(
  context: Readonly<CoverBuildContext>,
): StockObstacleBox[] {
  const { input, wallObstacles, learnerObstacles, dynamicObstaclesByPose } =
    context;
  const bracketObstacles = input.showClassroomResponsibility
    ? dynamicObstaclesByPose.flat()
    : [];
  return [...wallObstacles, ...learnerObstacles, ...bracketObstacles];
}

/** Declares seated classroom learner label slots cleared of walls and desks. */
export function getCoverLearnerSlots(
  context: Readonly<CoverBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, metrics } = context;
  const obstacles = _getAllLearnerObstacles(context);
  const initial: StockBoundsEdges = {
    left: 90 + metrics.defaultHalf,
    top: 200 + metrics.defaultHalf,
    right: 530 - metrics.defaultHalf,
    bottom: 548 - metrics.defaultHalf,
  };
  const diagnostic = _getLearnerDiagnostic(context);
  return input.learners.map((learner, index) => {
    const baseSlot: WrappedTextSlot = {
      ...getStockLabelSlot(
        theme,
        TEACHER_COVER_ITEM,
        ["learners", index, "label"],
        learner.label,
        160 + (index % 3) * 145,
        382 + Math.floor(index / 3) * 120,
        130,
        12,
        3,
      ),
      anchor: "middle",
    };
    return {
      ...baseSlot,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(baseSlot),
        initial,
        obstacles,
      }),
      ...diagnostic,
    };
  });
}

/** Declares the footer caption slot cleared against room wall outlines. */
export function getCoverCaptionSlot(
  context: Readonly<CoverBuildContext>,
): WrappedTextSlot {
  const captionBase: WrappedTextSlot = {
    ...getStockLabelSlot(
      context.theme,
      TEACHER_COVER_ITEM,
      ["caption"],
      context.input.caption,
      480,
      580,
      850,
      14,
      1,
    ),
    anchor: "middle",
  };
  const canvasEdges: StockBoundsEdges = {
    left: STOCK_TEXT_CANVAS.x,
    top: STOCK_TEXT_CANVAS.y,
    right: STOCK_TEXT_CANVAS.width,
    bottom: STOCK_TEXT_CANVAS.height,
  };
  return {
    ...captionBase,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(captionBase),
      initial: canvasEdges,
      obstacles: context.wallObstacles,
    }),
    ...getCoverSlotDiagnostic({
      theme: context.theme,
      shapeNeighbor: createCoverNeighbor("rooms.outline", "sketch.shape"),
    }),
  };
}
