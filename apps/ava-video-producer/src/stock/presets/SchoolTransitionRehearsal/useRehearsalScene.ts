import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getRehearsalSchedule,
  SECOND_STEP_FRAME,
  TICK_FRAME,
  type RehearsalSchedule,
  type Span,
} from "./getRehearsalSchedule";
import {
  COMPANION_X,
  getHandle,
  getRestingHand,
  LEARNER_X,
  OPEN_ANGLE,
  SHOULDER_Y,
  type Point,
} from "./rehearsalLayout.constants";
import type { Input } from "./SchoolTransitionRehearsal.schema";

/** How far a step of the exercise has come. */
export type StepState = "upcoming" | "active" | "done";

/** Everything that moves on one frame, and what has been done by then. */
export type RehearsalScene = {
  learnerX: number;
  companionX: number;
  /** How far the locker's door is open, in degrees. */
  doorAngle: number;
  /** The learner's hand at the locker. Undefined while the arm hangs. */
  lockerHand: Point | undefined;
  /** The hand that a companion who comes along holds out. */
  supportHand: Point | undefined;
  steps: readonly [StepState, StepState];
  /** Whether the companion is where the learner's choice puts them. */
  isChoiceResolved: boolean;
};

type Reading = {
  frame: number;
  schedule: RehearsalSchedule;
  /** How far a move has come, from 0 to 1. */
  read: (options: Span & { frame?: number }) => number;
};

/** From the companion's shoulder to the hand they hold out. */
const GESTURE = { x: 38, y: -5 };

function _mix({
  t,
  from,
  to,
}: Readonly<{ t: number; from: Point; to: Point }>): Point {
  return {
    x: Motion.mix({ t, from: from.x, to: to.x }),
    y: Motion.mix({ t, from: from.y, to: to.y }),
  };
}

/** The frame halfway through a walk. */
function _getHalfway({ from, to }: Span): number {
  return (from + to) / 2;
}

/**
 * How far a companion who stands back has come. They set out at the learner's
 * pace and come to rest while the learner is halfway, so they never catch up.
 */
function _getStandBackProgress({
  frame,
  schedule: { companionToRoom },
  read,
}: Readonly<Reading>): number {
  const halfway = _getHalfway(companionToRoom);
  if (frame >= halfway) {
    return 1;
  }
  const share =
    read(companionToRoom) / read({ ...companionToRoom, frame: halfway });
  return share + share ** 2 - share ** 3;
}

function _getCompanionX({
  reading,
  support,
}: Readonly<{
  reading: Reading;
  support: Input["finalStepSupport"];
}>): number {
  const { schedule, read } = reading;
  const lockerX = Motion.mix({
    t: read(schedule.toLocker),
    from: COMPANION_X.start,
    to: COMPANION_X.locker,
  });
  const progress =
    support === "alongside"
      ? read(schedule.toRoom)
      : _getStandBackProgress(reading);
  return lockerX + progress * (COMPANION_X[support] - COMPANION_X.locker);
}

/** The learner's hand between hanging down and the handle it works. */
function _getLockerHand({
  reading: { schedule, read },
  learnerX,
  doorAngle,
}: Readonly<{
  reading: Reading;
  learnerX: number;
  doorAngle: number;
}>): Point | undefined {
  const t = read(schedule.reach) - read(schedule.release);
  return t > 0
    ? _mix({ t, from: getRestingHand(learnerX), to: getHandle(doorAngle) })
    : undefined;
}

function _getSupportHand({
  reading: { schedule, read },
  companionX,
}: Readonly<{ reading: Reading; companionX: number }>): Point | undefined {
  const t = read(schedule.gesture);
  const to = { x: companionX + GESTURE.x, y: SHOULDER_Y + GESTURE.y };
  return t > 0 ? _mix({ t, from: getRestingHand(companionX), to }) : undefined;
}

/** What each step's card says on a frame. */
function _getSteps({
  frame,
  schedule,
}: Readonly<Reading>): RehearsalScene["steps"] {
  if (frame >= schedule.toRoom.to && frame >= SECOND_STEP_FRAME) {
    return ["done", "done"];
  }
  return [
    frame < TICK_FRAME ? "active" : "done",
    frame < SECOND_STEP_FRAME ? "upcoming" : "active",
  ];
}

/**
 * The rehearsal on one frame. The door, its handle and the hand on it are read
 * from one angle, so the three never part.
 */
export function useRehearsalScene({
  frame,
  input: { finalStepSupport },
}: Readonly<{ frame: number; input: Input }>): RehearsalScene {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { easing } = motion.travel;
  const schedule = getRehearsalSchedule(motion);
  const reading: Reading = {
    frame,
    schedule,
    read: (span) => {
      return getSteadyProgress({ frame, ...span, easing });
    },
  };
  const { read } = reading;
  const learnerX =
    Motion.mix({
      t: read(schedule.toLocker),
      from: LEARNER_X.start,
      to: LEARNER_X.locker,
    }) +
    read(schedule.toRoom) * (LEARNER_X.room - LEARNER_X.locker);
  const companionX = _getCompanionX({ reading, support: finalStepSupport });
  const doorAngle = OPEN_ANGLE * read(schedule.open);
  const isAlongside = finalStepSupport === "alongside";
  const resolvedFrame = isAlongside
    ? schedule.toRoom.to
    : _getHalfway(schedule.companionToRoom);
  return {
    learnerX,
    companionX,
    doorAngle,
    lockerHand: _getLockerHand({ reading, learnerX, doorAngle }),
    supportHand: isAlongside
      ? _getSupportHand({ reading, companionX })
      : undefined,
    steps: _getSteps(reading),
    isChoiceResolved: frame >= resolvedFrame,
  };
}
