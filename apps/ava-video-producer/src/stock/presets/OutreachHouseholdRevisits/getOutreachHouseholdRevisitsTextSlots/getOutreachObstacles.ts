import { prop } from "@avandar/utils";
import {
  OUTREACH_STROKE_HALF,
  getOutreachHouseholdMaxStrokeHalf,
  getOutreachHouseholdPoint,
  getOutreachTimelineFromTheme,
  type OutreachFramePose,
  type OutreachObstacle,
  type OutreachPoint,
  type OutreachThemeMetrics,
} from "../OutreachHouseholdRevisitsTextGeometry";
import { getOutreachPolylinePolygons } from "./getOutreachPolylinePolygons";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { Input } from "../OutreachHouseholdRevisits.schema";

/** Paired map obstacle collections excluding or including `H620` ticks. */
export type OutreachObstacleSets = Readonly<{
  withoutTicks: readonly OutreachObstacle[];
  withTicks: readonly OutreachObstacle[];
  worker: readonly OutreachObstacle[];
  leadersByHousehold: ReadonlyArray<readonly OutreachObstacle[]>;
}>;

function _createHouseObstacles(
  point: OutreachPoint,
  strokeHalf: number,
): OutreachObstacle[] {
  const pentagon: OutreachPoint[] = [
    { x: point.x - 18, y: point.y - 3 },
    { x: point.x, y: point.y - 20 },
    { x: point.x + 18, y: point.y - 3 },
    { x: point.x + 18, y: point.y + 20 },
    { x: point.x - 18, y: point.y + 20 },
  ];
  const strokePolygons = getOutreachPolylinePolygons({
    points: pentagon,
    halfStroke: strokeHalf,
    closed: true,
  }).map((points): OutreachObstacle => {
    return { shape: "polygon", points, kind: "shape" };
  });
  return [
    { shape: "polygon", points: pentagon, kind: "shape" },
    ...strokePolygons,
  ];
}

function _createWorkerObstacles(
  timeline: readonly OutreachFramePose[],
  personStrokeHalf: number,
): OutreachObstacle[] {
  const scale = 26 / 48;
  return timeline.map((pose) => {
    return {
      shape: "box",
      box: {
        xMin: pose.x - 29 - (12 + personStrokeHalf) * scale,
        xMax: pose.x - 29 + (19 + personStrokeHalf) * scale,
        yMin: pose.y - 3 - (21 + personStrokeHalf) * scale,
        yMax: pose.y - 3 + (23 + personStrokeHalf) * scale,
      },
      kind: "plain",
      motion: "travel",
    };
  });
}

function _createLeaderObstacles(input: Readonly<Input>): {
  diagonalLeaders: OutreachObstacle[];
  leaderTicks: OutreachObstacle[];
  leadersByHousehold: OutreachObstacle[][];
} {
  const perHousehold = input.households.map((household, index) => {
    const point = getOutreachHouseholdPoint(household);
    const rowY = 112 + index * 38;
    const diagonal = getOutreachPolylinePolygons({
      points: [
        { x: point.x + 19, y: point.y },
        { x: 600, y: rowY },
      ],
      halfStroke: OUTREACH_STROKE_HALF,
    }).map((points): OutreachObstacle => {
      return { shape: "polygon", points, kind: "shape" };
    });
    const tick: OutreachObstacle = {
      shape: "box",
      box: {
        xMin: 600 - OUTREACH_STROKE_HALF,
        xMax: 620 + OUTREACH_STROKE_HALF,
        yMin: rowY - OUTREACH_STROKE_HALF,
        yMax: rowY + OUTREACH_STROKE_HALF,
      },
      kind: "shape",
    };
    return { diagonal, tick };
  });
  return {
    diagonalLeaders: perHousehold.flatMap((entry) => {
      return entry.diagonal;
    }),
    leaderTicks: perHousehold.map(prop("tick")),
    leadersByHousehold: perHousehold.map((entry) => {
      return [...entry.diagonal, entry.tick];
    }),
  };
}

/** Collects house pentagons, leaders, ticks, and animated worker obstacles. */
export function getOutreachObstacles(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<OutreachThemeMetrics>,
): OutreachObstacleSets {
  const houses = input.households.flatMap((household) => {
    const point = getOutreachHouseholdPoint(household);
    const strokeHalf = getOutreachHouseholdMaxStrokeHalf(
      input,
      household.id,
      metrics,
    );
    return _createHouseObstacles(point, strokeHalf);
  });
  const { diagonalLeaders, leaderTicks, leadersByHousehold } =
    _createLeaderObstacles(input);
  const worker = _createWorkerObstacles(
    getOutreachTimelineFromTheme(input, theme),
    metrics.personStrokeHalf,
  );
  const withoutTicks = [...houses, ...diagonalLeaders, ...worker];
  return {
    withoutTicks,
    withTicks: [...withoutTicks, ...leaderTicks],
    worker,
    leadersByHousehold,
  };
}
