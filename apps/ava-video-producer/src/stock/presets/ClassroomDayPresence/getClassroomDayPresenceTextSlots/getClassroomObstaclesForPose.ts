import { propEq } from "@avandar/utils";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ClassroomDayPresence.schema";
import type {
  ClassroomDeskPosition,
  ClassroomFramePose,
} from "../ClassroomDayPresenceTextGeometry";

/** Obstacle box tagged with its geometry source and cross-fade owner. */
export type ClassroomObstacle = StockObstacleBox &
  Readonly<{
    kind: "box" | "shape" | "motion" | "solid";
    crossFadeLearnerIndex?: number;
  }>;

type ClassroomObstacleOptions = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  desks: readonly ClassroomDeskPosition[];
  pose: Readonly<ClassroomFramePose>;
};

const DEFAULT_STROKE_HALF = 0.5;
const DIAMOND_HALF_SPAN = 6 + DEFAULT_STROKE_HALF * Math.SQRT2;
const PERSON_SCALE = 38 / 48;

function _getImpressionMarkBox(
  state: Input["days"][number]["records"][number]["state"],
  center: number,
  y: number,
): ClassroomObstacle {
  if (state === "present") {
    return {
      kind: "solid",
      xMin: center + 2,
      xMax: center + 12,
      yMin: y - 5,
      yMax: y + 5,
    };
  }
  if (state === "absent") {
    return {
      kind: "box",
      xMin: center + 2 - DEFAULT_STROKE_HALF,
      xMax: center + 12 + DEFAULT_STROKE_HALF,
      yMin: y - 5 - DEFAULT_STROKE_HALF,
      yMax: y + 5 + DEFAULT_STROKE_HALF,
    };
  }
  return {
    kind: "shape",
    xMin: center + 7 - DIAMOND_HALF_SPAN,
    xMax: center + 7 + DIAMOND_HALF_SPAN,
    yMin: y - DIAMOND_HALF_SPAN,
    yMax: y + DIAMOND_HALF_SPAN,
  };
}

function _getDeskFrameObstacles(
  desk: ClassroomDeskPosition,
): ClassroomObstacle[] {
  return [
    {
      kind: "box",
      xMin: desk.x - 12 - DEFAULT_STROKE_HALF,
      xMax: desk.x + 16 + DEFAULT_STROKE_HALF,
      yMin: desk.y - 6 - DEFAULT_STROKE_HALF,
      yMax: desk.y + 32 + DEFAULT_STROKE_HALF,
    },
    {
      kind: "box",
      xMin: desk.x - 46 - DEFAULT_STROKE_HALF,
      xMax: desk.x + 46 + DEFAULT_STROKE_HALF,
      yMin: desk.y + 24 - DEFAULT_STROKE_HALF,
      yMax: desk.y + 40 + DEFAULT_STROKE_HALF,
    },
    {
      kind: "shape",
      xMin: desk.x - 38 - DEFAULT_STROKE_HALF,
      xMax: desk.x - 38 + DEFAULT_STROKE_HALF,
      yMin: desk.y + 40,
      yMax: desk.y + 50,
    },
    {
      kind: "shape",
      xMin: desk.x + 38 - DEFAULT_STROKE_HALF,
      xMax: desk.x + 38 + DEFAULT_STROKE_HALF,
      yMin: desk.y + 40,
      yMax: desk.y + 50,
    },
  ];
}

function _getDeskObstacles(
  input: Readonly<Input>,
  desk: ClassroomDeskPosition,
  occupied: number,
  personStrokeHalf: number,
): ClassroomObstacle[] {
  const personY = desk.y + 12 * (1 - occupied);
  const personObstacle: ClassroomObstacle[] =
    occupied > 0
      ? [
          {
            kind: "motion",
            xMin: desk.x - 10 * PERSON_SCALE - personStrokeHalf,
            xMax: desk.x + 12 * PERSON_SCALE + personStrokeHalf,
            yMin: personY - 21 * PERSON_SCALE - personStrokeHalf,
            yMax: personY + 24 * PERSON_SCALE + personStrokeHalf,
            crossFadeLearnerIndex: desk.index,
          },
        ]
      : [];
  const impressionObstacles = input.showDayImpressions
    ? input.days.map((day, dayIndex) => {
        const record = day.records.find(propEq("learnerId", desk.id));
        const state = record ? record.state : "absent";
        return _getImpressionMarkBox(
          state,
          desk.x - 40 + dayIndex * 40,
          desk.y + 109,
        );
      })
    : [];
  return [
    ..._getDeskFrameObstacles(desk),
    ...personObstacle,
    ...impressionObstacles,
  ];
}

function _getTotalSymbolObstacles(): ClassroomObstacle[] {
  return [
    { kind: "solid", xMin: 34, xMax: 44, yMin: 533, yMax: 543 },
    {
      kind: "box",
      xMin: 266 - DEFAULT_STROKE_HALF,
      xMax: 276 + DEFAULT_STROKE_HALF,
      yMin: 533 - DEFAULT_STROKE_HALF,
      yMax: 543 + DEFAULT_STROKE_HALF,
    },
    {
      kind: "shape",
      xMin: 503 - DIAMOND_HALF_SPAN,
      xMax: 503 + DIAMOND_HALF_SPAN,
      yMin: 538 - DIAMOND_HALF_SPAN,
      yMax: 538 + DIAMOND_HALF_SPAN,
    },
  ];
}

/**
 * Returns every stroked non-text obstacle box in `classroom-day-presence` at
 * one sampled loop pose.
 */
export function getClassroomObstaclesForPose({
  input,
  theme,
  desks,
  pose,
}: Readonly<ClassroomObstacleOptions>): ClassroomObstacle[] {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const emphasisHalf = scales.stroke(theme.semantic.stroke.emphasis) / 2;
  const hairlineHalf = scales.stroke(theme.semantic.stroke.hairline) / 2;
  const personStrokeHalf = (scales.stroke(2.5) / 2) * PERSON_SCALE;
  const dayRules: ClassroomObstacle[] = input.days.map((_day, index) => {
    const half = index === pose.activeIndex ? emphasisHalf : hairlineHalf;
    return {
      kind: "shape",
      xMin: 32 + index * 310,
      xMax: 308 + index * 310,
      yMin: 90 - half,
      yMax: 90 + half,
    };
  });
  const deskObstacles = desks.flatMap((desk) => {
    return _getDeskObstacles(
      input,
      desk,
      pose.occupiedByLearner[desk.index],
      personStrokeHalf,
    );
  });
  return [...dayRules, ...deskObstacles, ..._getTotalSymbolObstacles()];
}
