import { Motion } from "../../../../motion";
import { getForwardProgress } from "../../../primitives/getForwardProgress/getForwardProgress";
import {
  BALLOT_BOX,
  FOLDED_PAPER,
  MOUTH_TOP,
  PAPER_GRIP,
  RESIDENT_ROW,
  SIDE_SCREEN,
} from "./ballotScene.constants";
import { getSpanFromWave } from "./getBallotScheduleFromMotion";
import type { Input } from "../ResidentBudgetBallots.schema";
import type { BallotEasings } from "./ballotEasings.types";
import type { BallotSchedule, BallotSpan } from "./getBallotScheduleFromMotion";

type Point = { x: number; y: number };

/** One resident and the paper they hold, until it is out of sight. */
export type ResidentPose = {
  /** Left edge of the resident's place in the row. */
  x: number;
  /** Undefined once the paper is behind the box or the side screen. */
  paper: Point | undefined;
  /** Whether the paper goes behind the side screen instead of the box. */
  isAbstaining: boolean;
  /** Whether the resident's hand is on the paper. */
  isHolding: boolean;
  /** The mark, which only exists behind a standing screen. */
  markOpacity: number;
  screenOpacity: number;
};

/**
 * The part of a cast in which the paper moves sideways, over to its mouth. It
 * ends while the paper is still above the mouth, whatever the theme's curve
 * is, so the paper goes straight in and never sinks out of sight beside it.
 */
const SIDEWAYS = { from: 0.5, to: 0.82 } as const;
/**
 * How a paper gathers speed as it falls. It is under the row before it moves
 * sideways, and a whole sheet below the next paper before the two meet.
 */
const FALL_POWER = 1.5;
/** How far under the slot a paper is when its cast ends. */
const DEPTH = 2;
/** The longest a resident's arm reaches. */
const ARM_REACH = 42;

function _fall(elapsed: number): number {
  return elapsed ** FALL_POWER;
}

type GetCastPointOptions = {
  frame: number;
  cast: BallotSpan;
  startX: number;
  isAbstaining: boolean;
  easings: BallotEasings;
};

/** Where a cast paper is: falling all the way, and sideways on the way. */
function _getCastPoint({
  frame,
  cast,
  startX,
  isAbstaining,
  easings,
}: Readonly<GetCastPointOptions>): Point {
  const container = isAbstaining ? SIDE_SCREEN : BALLOT_BOX;
  const mouth = isAbstaining ? MOUTH_TOP.sideScreen : MOUTH_TOP.box;
  return {
    x: Motion.mix({
      t: getForwardProgress({
        frame,
        from: Motion.mix({ t: SIDEWAYS.from, ...cast }),
        to: Motion.mix({ t: SIDEWAYS.to, ...cast }),
        easing: easings.landing,
      }),
      from: startX,
      to: container.x + (container.width - FOLDED_PAPER.width) / 2,
    }),
    y: Motion.mix({
      t: getForwardProgress({ frame, ...cast, easing: _fall }),
      from: RESIDENT_ROW.top,
      to: mouth + DEPTH,
    }),
  };
}

/** Left edge of a resident's paper in a row that holds everybody. */
function _getPlaceX({
  index,
  numResidents,
}: Readonly<{ index: number; numResidents: number }>): number {
  const { firstX, lastX, pitch } = RESIDENT_ROW;
  return (
    firstX +
    index * Math.min(pitch, (lastX - firstX) / Math.max(1, numResidents - 1))
  );
}

function _isWithinReach({
  paper,
  x,
}: Readonly<{ paper: Point; x: number }>): boolean {
  const { top, personOffset } = RESIDENT_ROW;
  return (
    Math.hypot(
      paper.x + PAPER_GRIP.x - (x + personOffset.x),
      paper.y + PAPER_GRIP.y - (top + personOffset.y),
    ) <= ARM_REACH
  );
}

type GetScreenPoseOptions = {
  frame: number;
  mark: BallotSpan;
  cast: BallotSpan;
  fade: number;
  easings: BallotEasings;
};

/** The mark appears behind the screen and is gone before the screen is. */
function _getScreenPose({
  frame,
  mark,
  cast,
  fade,
  easings,
}: Readonly<GetScreenPoseOptions>): Pick<
  ResidentPose,
  "markOpacity" | "screenOpacity"
> {
  return {
    markOpacity:
      frame < cast.from
        ? getForwardProgress({ frame, ...mark, easing: easings.entrance })
        : 0,
    screenOpacity:
      1 -
      getForwardProgress({
        frame,
        from: cast.from,
        to: cast.from + fade,
        easing: easings.exit,
      }),
  };
}

type GetResidentPoseOptions = {
  frame: number;
  index: number;
  ballots: Input["ballots"];
  schedule: BallotSchedule;
  easings: BallotEasings;
};

/**
 * One resident at one frame, from marking to casting. Nothing but the place in
 * the row and the way out, box or side screen, comes from the ballot. Read by
 * `getBallotSceneFromFrame`.
 */
export function getResidentPose({
  frame,
  index,
  ballots,
  schedule,
  easings,
}: Readonly<GetResidentPoseOptions>): ResidentPose {
  const x = _getPlaceX({ index, numResidents: ballots.length });
  const isAbstaining = ballots[index].projectId === null;
  const cast = getSpanFromWave({ wave: schedule.cast, index });
  const mark = getSpanFromWave({ wave: schedule.mark, index });
  const paper = _getCastPoint({
    frame,
    cast,
    startX: x,
    isAbstaining,
    easings,
  });
  const isInSight = frame < cast.to;
  return {
    x,
    isAbstaining,
    paper: isInSight ? paper : undefined,
    isHolding: isInSight && frame >= mark.from && _isWithinReach({ paper, x }),
    ..._getScreenPose({
      frame,
      mark,
      cast,
      fade: schedule.mark.duration,
      easings,
    }),
  };
}
