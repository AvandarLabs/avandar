import {
  getCoverPersonBoxes,
  getCoverPolylineBoxes,
  getCoverRoundCapPolylineBoxes,
} from "./coverShapeHelpers";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../TeacherLearningCover.schema";
import type {
  CoverFramePose,
  CoverThemeMetrics,
} from "../TeacherLearningCoverTextGeometry";

/** Returns classroom and support wall polylines with exact miter corners. */
export function getCoverRoomWallObstacles(
  metrics: Readonly<CoverThemeMetrics>,
): StockObstacleBox[] {
  const half = metrics.defaultHalf;
  return [
    ...getCoverPolylineBoxes(
      [
        { x: 90, y: 210 },
        { x: 90, y: 200 },
        { x: 530, y: 200 },
        { x: 530, y: 210 },
      ],
      half,
    ),
    ...getCoverPolylineBoxes(
      [
        { x: 530, y: 305 },
        { x: 530, y: 548 },
        { x: 90, y: 548 },
        { x: 90, y: 305 },
      ],
      half,
    ),
    ...getCoverPolylineBoxes(
      [
        { x: 570, y: 210 },
        { x: 570, y: 200 },
        { x: 930, y: 200 },
        { x: 930, y: 548 },
        { x: 570, y: 548 },
        { x: 570, y: 305 },
      ],
      half,
    ),
  ];
}

/** Returns seated learner glyphs and desk bars inside the classroom. */
export function getCoverLearnerObstacles(
  input: Readonly<Input>,
  metrics: Readonly<CoverThemeMetrics>,
): StockObstacleBox[] {
  return input.learners.flatMap((_learner, index) => {
    const x = 160 + (index % 3) * 145;
    const y = 335 + Math.floor(index / 3) * 120;
    return [
      ...getCoverPersonBoxes(x, y, 44, "seated", metrics.personHalf),
      {
        xMin: x - 24,
        xMax: x + 24,
        yMin: y + 28 - metrics.emphasisHalf,
        yMax: y + 28 + metrics.emphasisHalf,
      },
    ];
  });
}

/** Returns the MentorBoard outer rectangle expanded by its stroke half. */
export function getCoverMentorBoardOuterBox(
  metrics: Readonly<CoverThemeMetrics>,
): StockObstacleBox {
  const half = metrics.defaultHalf;
  return {
    xMin: 592 - half,
    xMax: 908 + half,
    yMin: 300 - half,
    yMax: 418 + half,
  };
}

function _getPracticeHandBoxes(
  pose: Readonly<CoverFramePose>,
  emphasisHalf: number,
): StockObstacleBox[] {
  if (!pose.practicing) {
    return [];
  }
  return [
    ...getCoverRoundCapPolylineBoxes(
      [
        { x: pose.teacherX, y: 250 },
        { x: (pose.teacherX + pose.teacherHandX) / 2, y: 275 },
        { x: pose.teacherHandX, y: 300 },
      ],
      emphasisHalf,
    ),
    ...getCoverRoundCapPolylineBoxes(
      [
        { x: pose.mentorX, y: 250 },
        { x: (pose.mentorX + pose.mentorHandX) / 2, y: 275 },
        { x: pose.mentorHandX, y: 300 },
      ],
      emphasisHalf,
    ),
  ];
}

/** Returns moving staff glyphs, practice hands, and optional bracket boxes. */
export function getCoverDynamicObstaclesForPose(
  input: Readonly<Input>,
  pose: Readonly<CoverFramePose>,
  metrics: Readonly<CoverThemeMetrics>,
): StockObstacleBox[] {
  const staffXs = [pose.teacherX, pose.coverX, pose.mentorX];
  const staffBoxes = staffXs.flatMap((x) => {
    return getCoverPersonBoxes(x, 250, 56, "standing", metrics.personHalf);
  });
  const bracketBoxes = input.showClassroomResponsibility
    ? getCoverPolylineBoxes(
        [
          { x: pose.responsibleX, y: 282 },
          { x: pose.responsibleX, y: 299 },
          { x: 305, y: 299 },
          { x: 305, y: 307 },
        ],
        metrics.defaultHalf,
      )
    : [];
  return [
    ...staffBoxes,
    ..._getPracticeHandBoxes(pose, metrics.emphasisHalf),
    ...bracketBoxes,
  ];
}

/** Shifts obstacle boxes by `-deltaX` into a moving slot's canonical frame. */
export function shiftCoverObstacleBoxes(
  boxes: readonly StockObstacleBox[],
  deltaX: number,
): StockObstacleBox[] {
  return boxes.map((box) => {
    return {
      xMin: box.xMin - deltaX,
      xMax: box.xMax - deltaX,
      yMin: box.yMin,
      yMax: box.yMax,
    };
  });
}
