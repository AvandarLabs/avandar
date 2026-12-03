import { prop } from "@avandar/utils";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  CLASSROOM_ACCESS_ITEM,
  createClassroomNeighbor,
  getClassroomSlotDiagnostic,
  hasClassroomAdaptation,
  type ClassroomFramePose,
} from "../ClassroomAccessRearrangementTextGeometry";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ClassroomBuildContext } from "./getClassroomLearnerKeySlots";

function _alwaysVisible(): boolean {
  return true;
}

function _isBeforePhase(pose: Readonly<ClassroomFramePose>): boolean {
  return pose.frame < 72;
}

function _isAfterPhase(pose: Readonly<ClassroomFramePose>): boolean {
  return pose.frame >= 72;
}

function _getBoardInnerRect(
  context: Readonly<ClassroomBuildContext>,
  baseSlot: WrappedTextSlot,
  isVisible: (pose: Readonly<ClassroomFramePose>) => boolean,
): StockTextRectangle {
  const { timeline, metrics } = context;
  const maxHalfStroke = Math.max(
    metrics.hairlineHalfStroke,
    ...timeline.filter(isVisible).map(prop("boardHalfStroke")),
  );
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 350,
    height: 105,
    radius: metrics.boardRadius,
    stroke: maxHalfStroke,
    top: 100,
  });
  const horizontalMargin = maxHalfStroke + inset;
  return {
    x: 340 + horizontalMargin,
    y: 100 + maxHalfStroke,
    width: Math.max(0.01, 350 - horizontalMargin * 2),
    height: Math.max(0.01, 105 - maxHalfStroke * 2),
  };
}

function _buildBoardSlot(
  context: Readonly<ClassroomBuildContext>,
  slotId: string,
  fontSize: 14 | 16,
  isVisible: (pose: Readonly<ClassroomFramePose>) => boolean,
  hasBoard: boolean,
): WrappedTextSlot {
  const { input, theme } = context;
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      CLASSROOM_ACCESS_ITEM,
      ["activity", "boardText"],
      input.activity.boardText,
      360,
      125,
      310,
      fontSize,
      4,
    ),
    slotId,
  };
  return {
    ...baseSlot,
    availableBounds: _getBoardInnerRect(context, baseSlot, isVisible),
    ...getClassroomSlotDiagnostic({
      theme,
      boxNeighbor: createClassroomNeighbor("classroom.board", "sketch.box"),
      includeTravelGuard: hasBoard,
      motionNeighbor: hasBoard
        ? createClassroomNeighbor("board.travel", "motion.travel.easing")
        : undefined,
    }),
  };
}

/** Declares single-size or before/after large-print classroom board slots. */
export function getClassroomBoardSlots(
  context: Readonly<ClassroomBuildContext>,
): WrappedTextSlot[] {
  if (!hasClassroomAdaptation(context.input, "large-print-board")) {
    return [
      _buildBoardSlot(context, "activity.boardText", 14, _alwaysVisible, false),
    ];
  }
  return [
    _buildBoardSlot(
      context,
      "activity.boardText.before",
      14,
      _isBeforePhase,
      true,
    ),
    _buildBoardSlot(
      context,
      "activity.boardText.after",
      16,
      _isAfterPhase,
      true,
    ),
  ];
}
