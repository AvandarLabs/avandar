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
import { getCoverLearnerSlots } from "./getCoverLearnerSlots";
import {
  createCoverBuildContext,
  getCoverRoomAndBoardSlots,
  type CoverBuildContext,
} from "./getCoverRoomAndBoardSlots";
import { getTeacherLearningCoverClearanceRelations } from "./getTeacherLearningCoverClearanceRelations";
import {
  getCoverDynamicObstaclesForPose,
  shiftCoverObstacleBoxes,
} from "./getTeacherLearningCoverObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../TeacherLearningCover.schema";

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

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
  const { input, timeline, metrics, wallObstacles } = context;
  const bands = getStockSlotLineBounds(teacherBase);
  return timeline.reduce<StockTextRectangle>((currentBounds, pose) => {
    const deltaX = pose.teacherX - 360;
    const poseCanvas: StockTextRectangle = {
      ...STOCK_TEXT_CANVAS,
      x: STOCK_TEXT_CANVAS.x - deltaX,
    };
    const worldObstacles = [
      ...wallObstacles,
      ...peerBoxes,
      ...getCoverDynamicObstaclesForPose(input, pose, metrics),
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
  }, STOCK_TEXT_CANVAS);
}

function _getStaticStaffBounds(
  baseSlot: WrappedTextSlot,
  teacherPaint: readonly StockObstacleBox[],
  context: Readonly<CoverBuildContext>,
): StockTextRectangle {
  const { input, timeline, metrics, wallObstacles } = context;
  const bands = getStockSlotLineBounds(baseSlot);
  const dynamicObstacles = timeline.flatMap((pose) => {
    const shiftedTeacher = shiftCoverObstacleBoxes(
      teacherPaint,
      -(pose.teacherX - 360),
    );
    return [
      ...shiftedTeacher,
      ...getCoverDynamicObstaclesForPose(input, pose, metrics),
    ];
  });
  return getBoundsClearedOfObstacles({
    bands,
    initial: CANVAS_EDGES,
    obstacles: [...wallObstacles, ...dynamicObstacles],
  });
}

function _getStaffSlots(
  context: Readonly<CoverBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const bases = _getStaffBaseSlots(input, theme);
  const teacherPaint = _paintBox(bases.teacher);
  const peerBoxes = [..._paintBox(bases.cover), ..._paintBox(bases.mentor)];
  const diagnostic = getCoverSlotDiagnostic({
    theme,
    shapeNeighbor: createCoverNeighbor("rooms.outline", "sketch.shape"),
    motionKinds: ["travel", "entrance"],
    motionNeighbor: createCoverNeighbor("staff.travel", "motion.travel.easing"),
  });
  return [
    {
      ...bases.teacher,
      availableBounds: _getMovingTeacherBounds(
        bases.teacher,
        peerBoxes,
        context,
      ),
      ...diagnostic,
    },
    {
      ...bases.cover,
      availableBounds: _getStaticStaffBounds(
        bases.cover,
        teacherPaint,
        context,
      ),
      ...diagnostic,
    },
    {
      ...bases.mentor,
      availableBounds: _getStaticStaffBounds(
        bases.mentor,
        teacherPaint,
        context,
      ),
      ...diagnostic,
    },
  ];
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
  const timeline = getCoverTimelineFromTheme(input, theme);
  const metrics = getCoverThemeMetrics(theme);
  const context = createCoverBuildContext(input, theme, timeline, metrics);
  const { roomSlots, boardAndFooterSlots } = getCoverRoomAndBoardSlots(context);
  const slots = [
    ...roomSlots,
    ..._getStaffSlots(context),
    ...getCoverLearnerSlots(context),
    ...boardAndFooterSlots,
  ];
  return withStockTextClearance(
    slots,
    getTeacherLearningCoverClearanceRelations(input),
  ).map(_clampClearedSlot);
}
