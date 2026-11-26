import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockTextPaint,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  TEACHER_COVER_ITEM,
  createCoverNeighbor,
  getCoverSlotDiagnostic,
  getCoverThemeMetrics,
  getCoverTimelineFromTheme,
} from "../TeacherLearningCoverTextGeometry";
import {
  getCoverCaptionSlot,
  getCoverLearnerSlots,
} from "./getCoverLearnerSlots";
import {
  getCoverRoomAndBoardSlots,
  type CoverBuildContext,
} from "./getCoverRoomAndBoardSlots";
import { getTeacherLearningCoverClearanceRelations } from "./getTeacherLearningCoverClearanceRelations";
import {
  getCoverDynamicObstaclesForPose,
  getCoverLearnerObstacles,
  getCoverMentorBoardOuterBox,
  getCoverRoomWallObstacles,
  shiftCoverObstacleBoxes,
} from "./getTeacherLearningCoverObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../TeacherLearningCover.schema";

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

function _paintBox(slot: WrappedTextSlot): StockObstacleBox[] {
  const paint = getStockTextPaint(slot);
  return paint
    ? [
        {
          xMin: paint.xMin,
          xMax: paint.xMax,
          yMin: paint.yMin,
          yMax: paint.yMax,
        },
      ]
    : [];
}

function _makeStaffSlot(
  theme: ResolvedVideoTheme,
  role: "teacher" | "cover" | "mentor",
  text: string,
  x: number,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      TEACHER_COVER_ITEM,
      ["staff", role, "label"],
      text,
      x,
      150,
      170,
      14,
      3,
    ),
    anchor: "middle",
  };
}

function _getStaffBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): {
  teacher: WrappedTextSlot;
  cover: WrappedTextSlot;
  mentor: WrappedTextSlot;
} {
  return {
    teacher: _makeStaffSlot(theme, "teacher", input.staff.teacher.label, 360),
    cover: _makeStaffSlot(theme, "cover", input.staff.cover.label, 175),
    mentor: _makeStaffSlot(theme, "mentor", input.staff.mentor.label, 850),
  };
}

function _getMovingTeacherBounds(
  teacherBase: WrappedTextSlot,
  peerBoxes: readonly StockObstacleBox[],
  context: Readonly<CoverBuildContext>,
): StockTextRectangle {
  const { timeline, wallObstacles, dynamicObstaclesByPose } = context;
  const bands = getStockSlotLineBounds(teacherBase);
  return timeline.reduce<StockTextRectangle>(
    (currentBounds, pose, poseIndex) => {
      const deltaX = pose.teacherX - 360;
      const poseCanvas: StockTextRectangle = {
        ...STOCK_TEXT_CANVAS,
        x: STOCK_TEXT_CANVAS.x - deltaX,
      };
      const worldObstacles = [
        ...wallObstacles,
        ...peerBoxes,
        ...dynamicObstaclesByPose[poseIndex],
      ];
      const cleared = getBoundsClearedOfObstacles({
        bands,
        initial: CANVAS_EDGES,
        obstacles: shiftCoverObstacleBoxes(worldObstacles, deltaX),
      });
      return getIntersectedStockBounds(
        currentBounds,
        getIntersectedStockBounds(cleared, poseCanvas),
      );
    },
    STOCK_TEXT_CANVAS,
  );
}

function _getStaticStaffBounds(
  baseSlot: WrappedTextSlot,
  teacherPaint: readonly StockObstacleBox[],
  context: Readonly<CoverBuildContext>,
): StockTextRectangle {
  const { timeline, wallObstacles, dynamicObstaclesByPose } = context;
  const bands = getStockSlotLineBounds(baseSlot);
  const dynamicObstacles = timeline.flatMap((pose, poseIndex) => {
    const shiftedTeacher = shiftCoverObstacleBoxes(
      teacherPaint,
      -(pose.teacherX - 360),
    );
    return [...shiftedTeacher, ...dynamicObstaclesByPose[poseIndex]];
  });
  return getBoundsClearedOfObstacles({
    bands,
    initial: CANVAS_EDGES,
    obstacles: [...wallObstacles, ...dynamicObstacles],
  });
}

function _clearRoomsAgainstMovingTeacher(
  roomSlots: readonly WrappedTextSlot[],
  teacherPaint: readonly StockObstacleBox[],
  context: Readonly<CoverBuildContext>,
): WrappedTextSlot[] {
  if (teacherPaint.length === 0) {
    return [...roomSlots];
  }
  const sweptTeacher = context.timeline.flatMap((pose) => {
    return shiftCoverObstacleBoxes(teacherPaint, -(pose.teacherX - 360));
  });
  return roomSlots.map((slot) => {
    const cleared = getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(slot),
      initial: CANVAS_EDGES,
      obstacles: sweptTeacher,
    });
    return {
      ...slot,
      availableBounds: slot.availableBounds
        ? getIntersectedStockBounds(slot.availableBounds, cleared)
        : cleared,
    };
  });
}

function _getStaffDiagnostic(
  theme: ResolvedVideoTheme,
): ReturnType<typeof getCoverSlotDiagnostic> {
  return getCoverSlotDiagnostic({
    theme,
    shapeNeighbor: createCoverNeighbor("rooms.outline", "sketch.shape"),
    motionKinds: ["travel", "entrance"],
    motionNeighbor: createCoverNeighbor("staff.travel", "motion.travel.easing"),
  });
}

function _getStaffSlots(
  context: Readonly<CoverBuildContext>,
  roomSlots: readonly WrappedTextSlot[],
): {
  clearedRoomSlots: WrappedTextSlot[];
  staffSlots: WrappedTextSlot[];
} {
  const bases = _getStaffBaseSlots(context.input, context.theme);
  const teacherPaint = _paintBox(bases.teacher);
  const peerBoxes = [
    ..._paintBox(bases.cover),
    ..._paintBox(bases.mentor),
    ...roomSlots.flatMap(_paintBox),
  ];
  const diagnostic = _getStaffDiagnostic(context.theme);
  const staticStaff = [bases.cover, bases.mentor].map((baseSlot) => {
    return {
      ...baseSlot,
      availableBounds: _getStaticStaffBounds(baseSlot, teacherPaint, context),
      ...diagnostic,
    };
  });
  return {
    clearedRoomSlots: _clearRoomsAgainstMovingTeacher(
      roomSlots,
      teacherPaint,
      context,
    ),
    staffSlots: [
      {
        ...bases.teacher,
        availableBounds: _getMovingTeacherBounds(
          bases.teacher,
          peerBoxes,
          context,
        ),
        ...diagnostic,
      },
      ...staticStaff,
    ],
  };
}

function _clampClearedSlot(slot: TextSlot): TextSlot {
  return slot.availableBounds
    ? {
        ...slot,
        availableBounds: getIntersectedStockBounds(
          slot.availableBounds,
          slot.availableBounds,
        ),
      }
    : slot;
}

function _createBuildContext(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): CoverBuildContext {
  const timeline = getCoverTimelineFromTheme(input, theme);
  const metrics = getCoverThemeMetrics(theme);
  return {
    input,
    theme,
    timeline,
    metrics,
    wallObstacles: getCoverRoomWallObstacles(metrics),
    learnerObstacles: getCoverLearnerObstacles(input, metrics),
    dynamicObstaclesByPose: timeline.map((pose) => {
      return getCoverDynamicObstaclesForPose(input, pose, metrics);
    }),
    boardOuterBox: getCoverMentorBoardOuterBox(metrics),
  };
}

/**
 * Declares room heading, moving/static staff, classroom learner, MentorBoard
 * prompt, session, phase, and caption slots for `teacher-learning-cover`.
 */
export function getTeacherLearningCoverTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context = _createBuildContext(input, theme);
  const { roomSlots, boardSlots } = getCoverRoomAndBoardSlots(context);
  const { clearedRoomSlots, staffSlots } = _getStaffSlots(context, roomSlots);
  const slots = [
    ...clearedRoomSlots,
    ...staffSlots,
    ...getCoverLearnerSlots(context),
    ...boardSlots,
    getCoverCaptionSlot(context),
  ];
  return withStockTextClearance(
    slots,
    getTeacherLearningCoverClearanceRelations(input),
  ).map(_clampClearedSlot);
}
