import { propEq } from "@avandar/utils";
import {
  RETURNING_UNIT_HALF_STROKE,
  type ReturningFramePose,
  type ReturningThemeMetrics,
} from "../ReturningLearnerWorktableTextGeometry";
import {
  getClosedPolygonObstacleBoxes,
  getPolylineObstacleBoxes,
  getQuadBezierObstacleBox,
  getStandingPersonObstacleBoxes,
} from "./returningShapeHelpers";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ReturningLearnerWorktable.schema";

const WRITING_BARS: ReadonlyArray<readonly [number, number, number]> = [
  [-12, 12, 247],
  [-12, 7, 255],
  [-12, 12, 263],
  [-12, 2, 271],
];

const NUMBER_WORK_BARS: ReadonlyArray<
  readonly [number, number, number, number]
> = [
  [-12, -12, 248, 258],
  [-6, -6, 248, 258],
  [4, 14, 253, 253],
  [9, 9, 248, 258],
  [-12, 14, 267, 267],
];

function _getSampleMarkBoxes(
  form: Input["priorWork"][number]["form"],
  centerX: number,
  outlineHalf: number,
): StockObstacleBox[] {
  if (form === "drawing") {
    return [
      ...getClosedPolygonObstacleBoxes(
        [
          { x: centerX - 12, y: 265 },
          { x: centerX, y: 247 },
          { x: centerX + 12, y: 265 },
        ],
        outlineHalf,
      ),
      ...getPolylineObstacleBoxes(
        [
          { x: centerX - 7, y: 270 },
          { x: centerX + 7, y: 270 },
        ],
        outlineHalf,
      ),
    ];
  }
  if (form === "writing") {
    return WRITING_BARS.map(([minX, maxX, y]) => {
      return {
        xMin: centerX + minX,
        xMax: centerX + maxX,
        yMin: y - outlineHalf,
        yMax: y + outlineHalf,
      };
    });
  }
  return NUMBER_WORK_BARS.map(([minX, maxX, minY, maxY]) => {
    const padX = minX === maxX ? outlineHalf : 0;
    const padY = minY === maxY ? outlineHalf : 0;
    return {
      xMin: centerX + minX - padX,
      xMax: centerX + maxX + padX,
      yMin: minY - padY,
      yMax: maxY + padY,
    };
  });
}

function _getSampleCardBoxes(
  input: Readonly<Input>,
  offset: number,
  outlineHalf: number,
): StockObstacleBox[] {
  return input.priorWork.flatMap((work, index) => {
    const centerX = 280 + index * 50 + offset;
    return [
      {
        xMin: centerX - 20 - RETURNING_UNIT_HALF_STROKE,
        xMax: centerX + 20 + RETURNING_UNIT_HALF_STROKE,
        yMin: 260 - 26 - RETURNING_UNIT_HALF_STROKE,
        yMax: 260 + 26 + RETURNING_UNIT_HALF_STROKE,
      },
      ..._getSampleMarkBoxes(work.form, centerX, outlineHalf),
    ];
  });
}

/** Returns static worktable legs, shelves, and optional trail boxes. */
export function getReturningWorktableObstacles(
  input: Readonly<Input>,
  metrics: Readonly<ReturningThemeMetrics>,
): StockObstacleBox[] {
  const half = metrics.emphasisHalf;
  const tableSegments: StockObstacleBox[] = [
    { xMin: 245, xMax: 590, yMin: 295 - half, yMax: 295 + half },
    { xMin: 255 - half, xMax: 255 + half, yMin: 295, yMax: 405 },
    { xMin: 580 - half, xMax: 580 + half, yMin: 295, yMax: 405 },
    { xMin: 245, xMax: 590, yMin: 392 - half, yMax: 392 + half },
    { xMin: 755, xMax: 920, yMin: 295 - half, yMax: 295 + half },
    { xMin: 765 - half, xMax: 765 + half, yMin: 295, yMax: 400 },
    { xMin: 910 - half, xMax: 910 + half, yMin: 295, yMax: 400 },
  ];
  return input.showPortfolioTrail
    ? [
        ...tableSegments,
        {
          xMin: 390,
          xMax: 860,
          yMin: 172 - RETURNING_UNIT_HALF_STROKE,
          yMax: 172 + RETURNING_UNIT_HALF_STROKE,
        },
      ]
    : tableSegments;
}

/** Returns world obstacle boxes for learner, hand, base, and sample cards. */
export function getReturningPortfolioObstaclesForPose(
  input: Readonly<Input>,
  pose: Readonly<ReturningFramePose>,
  metrics: Readonly<ReturningThemeMetrics>,
): StockObstacleBox[] {
  const offset = pose.portfolioOffset;
  const learnerX = 225 + offset;
  return [
    ...getStandingPersonObstacleBoxes(learnerX, 270, 56, metrics.personHalf),
    ...getPolylineObstacleBoxes(
      [
        { x: learnerX, y: 270 },
        { x: learnerX + 25, y: 260 },
        { x: learnerX + 35, y: 260 },
      ],
      metrics.emphasisHalf,
    ),
    {
      xMin: 260 + offset,
      xMax: 300 + (input.priorWork.length - 1) * 50 + offset,
      yMin: 288 - metrics.emphasisHalf,
      yMax: 288 + metrics.emphasisHalf,
    },
    ..._getSampleCardBoxes(input, offset, metrics.outlineHalf),
  ];
}

/** Returns world obstacle boxes for the teacher glyph and reaching arm. */
export function getReturningTeacherObstaclesForPose(
  pose: Readonly<ReturningFramePose>,
  metrics: Readonly<ReturningThemeMetrics>,
): StockObstacleBox[] {
  return [
    ...getStandingPersonObstacleBoxes(
      pose.teacherX,
      315,
      56,
      metrics.personHalf,
    ),
    ...getPolylineObstacleBoxes(
      [
        { x: pose.teacherX, y: 315 },
        { x: pose.handX + 20, y: 333 },
        { x: pose.handX, y: 342 },
      ],
      metrics.emphasisHalf,
    ),
  ];
}

/** Returns local-to-card world obstacle boxes for `ActivityGlyph`. */
export function getReturningActivityGlyphObstacles(
  centerX: number,
  isReview: boolean,
  metrics: Readonly<ReturningThemeMetrics>,
): StockObstacleBox[] {
  const half = metrics.defaultHalf;
  if (!isReview) {
    return getPolylineObstacleBoxes(
      [
        { x: centerX - 11, y: 365 - 4 },
        { x: centerX - 3, y: 365 + 5 },
        { x: centerX + 4, y: 365 - 4 },
        { x: centerX + 12, y: 365 + 5 },
      ],
      half,
    );
  }
  return [
    getQuadBezierObstacleBox(
      { x: centerX - 10, y: 365 + 3 },
      { x: centerX - 14, y: 365 - 11 },
      { x: centerX, y: 365 - 11 },
      half,
    ),
    getQuadBezierObstacleBox(
      { x: centerX, y: 365 - 11 },
      { x: centerX + 14, y: 365 - 11 },
      { x: centerX + 10, y: 365 + 3 },
      half,
    ),
    ...getPolylineObstacleBoxes(
      [
        { x: centerX + 4, y: 365 - 2 },
        { x: centerX + 10, y: 365 + 4 },
        { x: centerX + 15, y: 365 - 3 },
      ],
      half,
    ),
  ];
}

/** Returns world obstacle boxes for one visible `ActivityPaper` card + link. */
export function getReturningActivityCardObstaclesForPose(
  input: Readonly<Input>,
  pose: Readonly<ReturningFramePose>,
  index: number,
  metrics: Readonly<ReturningThemeMetrics>,
): StockObstacleBox[] {
  if (!pose.activityVisible[index]) {
    return [];
  }
  const activity = input.returnActivities[index];
  const centerX = pose.activityX[index];
  const cardAndGlyph: StockObstacleBox[] = [
    {
      xMin: centerX - 22 - RETURNING_UNIT_HALF_STROKE,
      xMax: centerX + 22 + RETURNING_UNIT_HALF_STROKE,
      yMin: 342 - RETURNING_UNIT_HALF_STROKE,
      yMax: 388 + RETURNING_UNIT_HALF_STROKE,
    },
    ...getReturningActivityGlyphObstacles(
      centerX,
      activity.kind === "review",
      metrics,
    ),
  ];
  if (activity.kind !== "review" || pose.activityProgress[index] !== 1) {
    return cardAndGlyph;
  }
  const priorIndex = input.priorWork.findIndex(
    propEq("id", activity.priorWorkId),
  );
  const priorX = 280 + priorIndex * 50;
  const midY = 318 + index * 5;
  return [
    ...cardAndGlyph,
    ...getPolylineObstacleBoxes(
      [
        { x: centerX, y: 342 },
        { x: centerX, y: midY },
        { x: priorX, y: midY },
        { x: priorX, y: 288 },
      ],
      RETURNING_UNIT_HALF_STROKE,
    ),
  ];
}

/** Shifts a collection of obstacle boxes by `(-deltaX, -deltaY)`. */
export function shiftReturningObstacleBoxes(
  boxes: readonly StockObstacleBox[],
  deltaX: number,
  deltaY = 0,
): StockObstacleBox[] {
  return boxes.map((box) => {
    return {
      xMin: box.xMin - deltaX,
      xMax: box.xMax - deltaX,
      yMin: box.yMin - deltaY,
      yMax: box.yMax - deltaY,
    };
  });
}
