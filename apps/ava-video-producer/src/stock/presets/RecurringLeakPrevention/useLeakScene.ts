import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getLeakSchedule,
  type LeakSchedule,
  type Span,
} from "./getLeakSchedule";
import {
  HANGING_HAND,
  JOINT,
  READY_HAND,
  SEAL,
  SEAL_APPROACH,
  TRAY,
  TRAY_SEAT,
  TRAY_START,
  type Point,
} from "./leakLayout.constants";
import type { Input } from "./RecurringLeakPrevention.schema";

/** Everything that moves on one frame, but for the drops and the dashes. */
export type LeakScene = {
  hand: Point;
  /** The left side of the tray. */
  trayX: number;
  /** The middle of the seal, which stays on the joint once it is there. */
  seal: Point;
  /** How far the wrench has been turned, from 0 to 1. */
  turn: number;
  /** The stretch of the pipe with water in it, as shares of its length. */
  water: { from: number; to: number };
  /** How far the drops have died down before the repair. */
  dropsExit: number;
  /** How far each headline has gone again. */
  exits: { containment: number; repair: number; test: number };
};

type Reading = Readonly<{
  frame: number;
  schedule: LeakSchedule;
  /** How far a move has come, from 0 to 1. */
  read: (span: Span) => number;
}>;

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

function _getGrip(trayX: number): Point {
  return { x: trayX + TRAY.grip, y: TRAY.top };
}

/** Where the hand works: on the joint, or first beside it with a seal. */
function _getWorkPoint({
  gesture,
  progress,
}: Readonly<{
  gesture: Input["repair"]["gesture"];
  progress: number;
}>): Point {
  const approach = gesture === "replace-seal" ? SEAL_APPROACH : 0;
  // The left side of the seal is a whole number, so its middle is exact.
  const left = JOINT.x - SEAL.width / 2 - approach * (1 - progress);
  return { x: left + SEAL.width / 2, y: JOINT.y };
}

/** The hand: at the tray, in front of the worker, at the joint, and back. */
function _getHand({
  gesture,
  trayX,
  reading: { frame, schedule, read },
}: Readonly<{
  gesture: Input["repair"]["gesture"];
  trayX: number;
  reading: Reading;
}>): Point {
  const { grab, drain, carry, goBack } = schedule;
  if (frame <= drain.from) {
    return _mix({ t: read(grab), from: HANGING_HAND, to: _getGrip(trayX) });
  }
  if (frame <= carry.from) {
    return _mix({ t: read(drain), from: _getGrip(trayX), to: READY_HAND });
  }
  const work = _getWorkPoint({ gesture, progress: read(schedule.gesture) });
  return frame <= goBack.from
    ? _mix({ t: read(carry), from: READY_HAND, to: work })
    : _mix({
        t: read(goBack),
        from: work,
        // The wrench is carried back, and a hand without anything hangs down.
        to: gesture === "tighten" ? READY_HAND : HANGING_HAND,
      });
}

/** The water in the pipe: it runs out, and comes back only for a test. */
function _getWater({
  retest,
  reading: { frame, schedule, read },
}: Readonly<{
  retest: Input["retest"];
  reading: Reading;
}>): LeakScene["water"] {
  if (frame <= schedule.refill.from) {
    return { from: read(schedule.drain), to: 1 };
  }
  return { from: 0, to: retest === "not-tested" ? 0 : read(schedule.refill) };
}

function useReading({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): Reading {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { easing } = motion.travel;
  return {
    frame,
    schedule: getLeakSchedule({ motion, input }),
    read: (span) => {
      return getSteadyProgress({ frame, ...span, easing });
    },
  };
}

/**
 * The picture on one frame. Hand, tray, seal and water are read from one
 * schedule, so the hand is always on what it moves and the repair is always
 * made in a dry pipe.
 */
export function useLeakScene({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): LeakScene {
  const reading = useReading({ frame, input });
  const { schedule, read } = reading;
  const { gesture } = input.repair;
  const trayX = Motion.mix({
    t: read(schedule.slide),
    from: TRAY_START,
    to: TRAY_SEAT,
  });
  const hand = _getHand({ gesture, trayX, reading });
  return {
    hand,
    trayX,
    seal: frame <= schedule.goBack.from ? hand : JOINT,
    turn: read(schedule.gesture),
    water: _getWater({ retest: input.retest, reading }),
    dropsExit: read(schedule.drain),
    exits: {
      containment: read(schedule.containmentExit),
      repair: read(schedule.repairExit),
      test: read(schedule.testExit),
    },
  };
}
