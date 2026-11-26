import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  CLASSROOM_ACCESS_ITEM,
  createClassroomNeighbor,
  getClassroomSlotDiagnostic,
  type ClassroomFramePose,
} from "../ClassroomAccessRearrangementTextGeometry";
import { getClassroomBoardSlots } from "./getClassroomBoardSlots";
import { getClassroomObstacleBoxes } from "./getClassroomObstacleBoxes";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ClassroomBuildContext } from "./getClassroomLearnerKeySlots";

type StaticSlotOptions = {
  context: Readonly<ClassroomBuildContext>;
  baseSlot: WrappedTextSlot;
  isVisible: (pose: Readonly<ClassroomFramePose>) => boolean;
  includeBoxNeighbor: boolean;
  includeShapeNeighbor: boolean;
  includeTravelGuard: boolean;
};

function _alwaysVisible(): boolean {
  return true;
}

function _isBeforePhase(pose: Readonly<ClassroomFramePose>): boolean {
  return pose.frame < 72;
}

function _isAfterPhase(pose: Readonly<ClassroomFramePose>): boolean {
  return pose.frame >= 72;
}

function _finalizeStaticSlot({
  context,
  baseSlot,
  isVisible,
  includeBoxNeighbor,
  includeShapeNeighbor,
  includeTravelGuard,
}: Readonly<StaticSlotOptions>): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const bands = getStockSlotLineBounds(baseSlot);
  const obstacles = timeline.filter(isVisible).flatMap((pose) => {
    return getClassroomObstacleBoxes(input, pose, metrics, bands);
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands,
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      },
      obstacles,
    }),
    ...getClassroomSlotDiagnostic({
      theme,
      boxNeighbor: includeBoxNeighbor
        ? createClassroomNeighbor("classroom.furniture", "sketch.box")
        : undefined,
      shapeNeighbor: includeShapeNeighbor
        ? createClassroomNeighbor("classroom.approach", "sketch.shape")
        : undefined,
      includeTravelGuard,
      motionNeighbor: includeTravelGuard
        ? createClassroomNeighbor("furniture.travel", "motion.travel.easing")
        : undefined,
    }),
  };
}

function _getPhaseSlots(
  context: Readonly<ClassroomBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const phaseSpecs: ReadonlyArray<
    [readonly string[], string, (pose: Readonly<ClassroomFramePose>) => boolean]
  > = [
    [["phaseLabels", "before"], input.phaseLabels.before, _isBeforePhase],
    [["phaseLabels", "after"], input.phaseLabels.after, _isAfterPhase],
  ];
  return phaseSpecs.map(([path, text, isVisible]) => {
    return _finalizeStaticSlot({
      context,
      baseSlot: getStockLabelSlot(
        theme,
        CLASSROOM_ACCESS_ITEM,
        path,
        text,
        48,
        78,
        864,
        16,
        1,
      ),
      isVisible,
      includeBoxNeighbor: true,
      includeShapeNeighbor: input.showApproachTrace,
      includeTravelGuard: true,
    });
  });
}

function _getHeadingSlots(
  context: Readonly<ClassroomBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const activity = getStockLabelSlot(
    theme,
    CLASSROOM_ACCESS_ITEM,
    ["activity", "label"],
    input.activity.label,
    48,
    38,
    864,
    20,
    1,
  );
  return [
    _finalizeStaticSlot({
      context,
      baseSlot: activity,
      isVisible: _alwaysVisible,
      includeBoxNeighbor: true,
      includeShapeNeighbor: input.showApproachTrace,
      includeTravelGuard: true,
    }),
    ..._getPhaseSlots(context),
  ];
}

function _getAdaptationAndCaptionSlots(
  context: Readonly<ClassroomBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const adaptations = input.adaptations.map((adaptation, index) => {
    return _finalizeStaticSlot({
      context,
      baseSlot: getStockLabelSlot(
        theme,
        CLASSROOM_ACCESS_ITEM,
        ["adaptations", index, "label"],
        adaptation.label,
        48 + index * 300,
        525,
        276,
        14,
        3,
      ),
      isVisible: _alwaysVisible,
      includeBoxNeighbor: true,
      includeShapeNeighbor: input.showApproachTrace,
      includeTravelGuard: true,
    });
  });
  const caption = _finalizeStaticSlot({
    context,
    baseSlot: getStockLabelSlot(
      theme,
      CLASSROOM_ACCESS_ITEM,
      ["caption"],
      input.caption,
      48,
      589,
      864,
      12,
      1,
    ),
    isVisible: _alwaysVisible,
    includeBoxNeighbor: true,
    includeShapeNeighbor: input.showApproachTrace,
    includeTravelGuard: true,
  });
  return [...adaptations, caption];
}

function _buildRosterIndexSlot(
  context: Readonly<ClassroomBuildContext>,
  index: number,
  rowY: number,
): WrappedTextSlot {
  return _finalizeStaticSlot({
    context,
    baseSlot: {
      ...getStockLabelSlot(
        context.theme,
        CLASSROOM_ACCESS_ITEM,
        ["learners", index],
        String(index + 1),
        735,
        rowY,
        24,
        14,
        1,
      ),
      slotId: `roster.${index}.index`,
      breakLongWords: false,
    },
    isVisible: _alwaysVisible,
    includeBoxNeighbor: true,
    includeShapeNeighbor: false,
    includeTravelGuard: true,
  });
}

function _buildRosterRow(
  context: Readonly<ClassroomBuildContext>,
  index: number,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const learner = input.learners[index];
  const rowY = 142 + index * 60;
  return [
    _buildRosterIndexSlot(context, index, rowY),
    _finalizeStaticSlot({
      context,
      baseSlot: {
        ...getStockLabelSlot(
          theme,
          CLASSROOM_ACCESS_ITEM,
          ["learners", index, "label"],
          learner.label,
          770,
          rowY,
          155,
          14,
          3,
        ),
        slotId: `roster.${index}.label`,
      },
      isVisible: _alwaysVisible,
      includeBoxNeighbor: true,
      includeShapeNeighbor: false,
      includeTravelGuard: true,
    }),
  ];
}

function _getRosterSlots(
  context: Readonly<ClassroomBuildContext>,
): WrappedTextSlot[] {
  return context.input.learners.flatMap((_learner, index) => {
    return _buildRosterRow(context, index);
  });
}

/** Declares heading, phase, board, adaptation, roster, and caption slots. */
export function getClassroomStaticSlots(
  context: Readonly<ClassroomBuildContext>,
): WrappedTextSlot[] {
  const footer = _getAdaptationAndCaptionSlots(context);
  return [
    ..._getHeadingSlots(context),
    ...getClassroomBoardSlots(context),
    ...footer.slice(0, -1),
    ..._getRosterSlots(context),
    footer[footer.length - 1],
  ];
}
