import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  TEACHER_COVER_ITEM,
  createCoverNeighbor,
  getCoverSlotDiagnostic,
  type CoverFramePose,
  type CoverThemeMetrics,
} from "../TeacherLearningCoverTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { Input } from "../TeacherLearningCover.schema";

/** Shared theme, timeline, and obstacle context for Teacher Cover slots. */
export type CoverBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly CoverFramePose[];
  metrics: CoverThemeMetrics;
  wallObstacles: readonly StockObstacleBox[];
  learnerObstacles: readonly StockObstacleBox[];
  dynamicObstaclesByPose: ReadonlyArray<readonly StockObstacleBox[]>;
  boardOuterBox: StockObstacleBox;
};

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

function _getEnvelopeLineBounds(slot: WrappedTextSlot): StockSlotLineBox[] {
  return [slot.text, ...(slot.envelopeTexts ?? [])].flatMap((text) => {
    return getStockSlotLineBounds({
      ...slot,
      text,
      envelopeTexts: undefined,
    });
  });
}

type RoomHeadingSpec = Readonly<{
  key: "classroom" | "supportSpace";
  text: string;
  x: number;
  maxWidth: number;
  maxLines: 2 | 3;
  isStaffBlank: boolean;
}>;

function _createClearedRoomSlot(
  spec: RoomHeadingSpec,
  context: Readonly<CoverBuildContext>,
): WrappedTextSlot {
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      context.theme,
      TEACHER_COVER_ITEM,
      ["roomLabels", spec.key],
      spec.text,
      spec.x,
      57,
      spec.maxWidth,
      18,
      spec.maxLines,
    ),
    anchor: "middle",
  };
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles: context.wallObstacles,
    }),
    ...getCoverSlotDiagnostic({
      theme: context.theme,
      shapeNeighbor: spec.isStaffBlank
        ? createCoverNeighbor("rooms.outline", "sketch.shape")
        : undefined,
      motionKinds: ["travel"],
      motionNeighbor: createCoverNeighbor(
        "staff.travel",
        "motion.travel.easing",
      ),
    }),
  };
}

function _getRoomHeadingSlots(
  context: Readonly<CoverBuildContext>,
): WrappedTextSlot[] {
  const { input } = context;
  const isTeacherBlank = input.staff.teacher.label.trim().length === 0;
  return [
    _createClearedRoomSlot(
      {
        key: "classroom",
        text: input.roomLabels.classroom,
        x: 305,
        maxWidth: 440,
        maxLines: 2,
        isStaffBlank:
          isTeacherBlank && input.staff.cover.label.trim().length === 0,
      },
      context,
    ),
    _createClearedRoomSlot(
      {
        key: "supportSpace",
        text: input.roomLabels.supportSpace,
        x: 750,
        maxWidth: 340,
        maxLines: 3,
        isStaffBlank:
          isTeacherBlank && input.staff.mentor.label.trim().length === 0,
      },
      context,
    ),
  ];
}

function _getMentorBoardPromptSlot(
  context: Readonly<CoverBuildContext>,
): WrappedTextSlot {
  const { input, theme, metrics } = context;
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      TEACHER_COVER_ITEM,
      ["session", "prompt"],
      input.session.prompt,
      750,
      331,
      284,
      16,
      4,
    ),
    anchor: "middle",
  };
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 316,
    height: 118,
    radius: metrics.boardRadius,
    stroke: metrics.defaultHalf,
    top: 300,
  });
  const availableBounds: StockTextRectangle = {
    x: 592 + metrics.defaultHalf + inset,
    y: 300 + metrics.defaultHalf,
    width: Math.max(0.01, 316 - (metrics.defaultHalf + inset) * 2),
    height: Math.max(0.01, 118 - metrics.defaultHalf * 2),
  };
  return {
    ...baseSlot,
    availableBounds,
    ...getCoverSlotDiagnostic({
      theme,
      boxNeighbor: createCoverNeighbor("mentorBoard", "sketch.box"),
    }),
  };
}

function _getSupportEdges(
  metrics: Readonly<CoverThemeMetrics>,
): StockBoundsEdges {
  return {
    left: 570 + metrics.defaultHalf,
    top: 200 + metrics.defaultHalf,
    right: 930 - metrics.defaultHalf,
    bottom: 548 - metrics.defaultHalf,
  };
}

function _getSessionSlot(
  context: Readonly<CoverBuildContext>,
): WrappedTextSlot {
  const { input, theme, metrics, wallObstacles, boardOuterBox } = context;
  const sessionBase: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      TEACHER_COVER_ITEM,
      ["session", "label"],
      input.session.label,
      750,
      450,
      320,
      14,
      3,
    ),
    anchor: "middle",
  };
  return {
    ...sessionBase,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(sessionBase),
      initial: _getSupportEdges(metrics),
      obstacles: [boardOuterBox, ...wallObstacles],
    }),
    ...getCoverSlotDiagnostic({
      theme,
      boxNeighbor: createCoverNeighbor("mentorBoard", "sketch.box"),
      shapeNeighbor: createCoverNeighbor("supportRoom", "sketch.shape"),
    }),
  };
}

function _getPhaseSlot(context: Readonly<CoverBuildContext>): WrappedTextSlot {
  const { input, theme, metrics, wallObstacles, boardOuterBox } = context;
  const phaseBase: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      TEACHER_COVER_ITEM,
      ["phaseLabels"],
      input.phaseLabels.return,
      750,
      510,
      320,
      14,
      3,
    ),
    anchor: "middle",
    envelopeTexts: [
      input.phaseLabels.cover,
      input.phaseLabels.support,
      input.phaseLabels.return,
    ],
  };
  const isSessionBlank = input.session.label.trim().length === 0;
  return {
    ...phaseBase,
    availableBounds: getBoundsClearedOfObstacles({
      bands: _getEnvelopeLineBounds(phaseBase),
      initial: _getSupportEdges(metrics),
      obstacles: [boardOuterBox, ...wallObstacles],
    }),
    ...getCoverSlotDiagnostic({
      theme,
      ...(isSessionBlank
        ? { boxNeighbor: createCoverNeighbor("mentorBoard", "sketch.box") }
        : {}),
      shapeNeighbor: createCoverNeighbor("supportRoom", "sketch.shape"),
    }),
  };
}

/** Declares room headings, MentorBoard copy, and phase labels. */
export function getCoverRoomAndBoardSlots(
  context: Readonly<CoverBuildContext>,
): {
  roomSlots: WrappedTextSlot[];
  boardSlots: WrappedTextSlot[];
} {
  return {
    roomSlots: _getRoomHeadingSlots(context),
    boardSlots: [
      _getMentorBoardPromptSlot(context),
      _getSessionSlot(context),
      _getPhaseSlot(context),
    ],
  };
}
