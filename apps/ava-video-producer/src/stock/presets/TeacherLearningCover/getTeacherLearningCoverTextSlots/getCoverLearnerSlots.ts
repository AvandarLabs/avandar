import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  TEACHER_COVER_ITEM,
  createCoverNeighbor,
  getCoverSlotDiagnostic,
} from "../TeacherLearningCoverTextGeometry";
import { getCoverDynamicObstaclesForPose } from "./getTeacherLearningCoverObstacleBoxes";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { CoverBuildContext } from "./getCoverRoomAndBoardSlots";

function _getLearnerDiagnostic(context: Readonly<CoverBuildContext>) {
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

function _getAllLearnerObstacles(context: Readonly<CoverBuildContext>) {
  const { input, timeline, metrics, wallObstacles, learnerObstacles } = context;
  const bracketObstacles = input.showClassroomResponsibility
    ? timeline.flatMap((pose) => {
        return getCoverDynamicObstaclesForPose(input, pose, metrics);
      })
    : [];
  return [...wallObstacles, ...learnerObstacles, ...bracketObstacles];
}

/** Declares seated classroom learner label slots cleared of walls and desks. */
export function getCoverLearnerSlots(
  context: Readonly<CoverBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, metrics } = context;
  const obstacles = _getAllLearnerObstacles(context);
  const initial = {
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
