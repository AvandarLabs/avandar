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
import {
  getCoverLearnerObstacles,
  getCoverMentorBoardOuterBox,
  getCoverRoomWallObstacles,
} from "./getTeacherLearningCoverObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../TeacherLearningCover.schema";

/** Shared theme, timeline, and obstacle context for Teacher Cover slots. */
export type CoverBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly CoverFramePose[];
  metrics: CoverThemeMetrics;
  wallObstacles: readonly StockObstacleBox[];
  learnerObstacles: readonly StockObstacleBox[];
  boardOuterBox: StockObstacleBox;
};

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _getEnvelopeLineBounds(slot: WrappedTextSlot) {
  return [slot.text, ...(slot.envelopeTexts ?? [])].flatMap((text) => {
    return getStockSlotLineBounds({
      ...slot,
      text,
      envelopeTexts: undefined,
    });
  });
}

function _getRoomHeadingSlots(
  context: Readonly<CoverBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  return [
    {
      ...getStockLabelSlot(
        theme,
        TEACHER_COVER_ITEM,
        ["roomLabels", "classroom"],
        input.roomLabels.classroom,
        305,
        57,
        440,
        18,
        2,
      ),
      anchor: "middle",
    },
    {
      ...getStockLabelSlot(
        theme,
        TEACHER_COVER_ITEM,
        ["roomLabels", "supportSpace"],
        input.roomLabels.supportSpace,
        750,
        57,
        340,
        18,
        3,
      ),
      anchor: "middle",
    },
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

function _getSupportEdges(metrics: Readonly<CoverThemeMetrics>) {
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
  return {
    ...phaseBase,
    availableBounds: getBoundsClearedOfObstacles({
      bands: _getEnvelopeLineBounds(phaseBase),
      initial: _getSupportEdges(metrics),
      obstacles: [boardOuterBox, ...wallObstacles],
    }),
    ...getCoverSlotDiagnostic({
      theme,
      shapeNeighbor: createCoverNeighbor("supportRoom", "sketch.shape"),
    }),
  };
}

function _getCaptionSlot(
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
  return {
    ...captionBase,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(captionBase),
      initial: CANVAS_EDGES,
      obstacles: context.wallObstacles,
    }),
    ...getCoverSlotDiagnostic({
      theme: context.theme,
      shapeNeighbor: createCoverNeighbor("rooms.outline", "sketch.shape"),
    }),
  };
}

/** Builds shared static room/learner/board context for Teacher Cover slots. */
export function createCoverBuildContext(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  timeline: readonly CoverFramePose[],
  metrics: Readonly<CoverThemeMetrics>,
): CoverBuildContext {
  return {
    input,
    theme,
    timeline,
    metrics,
    wallObstacles: getCoverRoomWallObstacles(metrics),
    learnerObstacles: getCoverLearnerObstacles(input, metrics),
    boardOuterBox: getCoverMentorBoardOuterBox(metrics),
  };
}

/** Declares room headings, MentorBoard copy, phase labels, and caption. */
export function getCoverRoomAndBoardSlots(
  context: Readonly<CoverBuildContext>,
): {
  roomSlots: WrappedTextSlot[];
  boardAndFooterSlots: WrappedTextSlot[];
} {
  return {
    roomSlots: _getRoomHeadingSlots(context),
    boardAndFooterSlots: [
      _getMentorBoardPromptSlot(context),
      _getSessionSlot(context),
      _getPhaseSlot(context),
      _getCaptionSlot(context),
    ],
  };
}
