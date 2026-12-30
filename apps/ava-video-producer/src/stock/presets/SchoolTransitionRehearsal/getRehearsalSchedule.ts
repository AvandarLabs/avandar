import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** The last frame at rest and the frame a move lands on. */
export type Span = { from: number; to: number };

/** When everybody and everything moves. */
export type RehearsalSchedule = {
  /** Both people walk to the locker. */
  toLocker: Span;
  /** The learner's hand goes to the handle, is on it, and comes back. */
  reach: Span;
  open: Span;
  release: Span;
  /** The learner walks to the classroom. */
  toRoom: Span;
  /** The walk of a companion who stands back, who sets out a little later. */
  companionToRoom: Span;
  /** A companion who comes along holds out a hand. */
  gesture: Span;
};

/** The frames the companion lets the learner go ahead. */
const HEAD_START = 4;
/** The frames before the learner arrives in which a hand is held out. */
const GESTURE_FRAMES = 10;

/** The frame on which the first step is ticked, once the door stands still. */
export const TICK_FRAME = 72;
/** The frame on which the second step's turn comes. */
export const SECOND_STEP_FRAME = 76;

/**
 * The rehearsal under a theme's pace. Every move starts on its own frame and
 * takes at most the frames that are kept for it, so a slow theme never opens
 * the door before the hand is there. A third number is the latest frame for a
 * move that nothing waits for on its usual last one.
 */
export function getRehearsalSchedule(motion: VideoMotion): RehearsalSchedule {
  const getSpan = ([from, to, last = to]: readonly [
    from: number,
    to: number,
    last?: number,
  ]): Span => {
    return { from, to: Math.min(last, from + motion.scale(to - from)) };
  };
  const toRoom = getSpan([SECOND_STEP_FRAME, 112]);
  return {
    toLocker: getSpan([30, 50, 52]),
    reach: getSpan([44, 52]),
    open: getSpan([53, 64]),
    release: getSpan([65, 74, 76]),
    toRoom,
    companionToRoom: {
      from: Math.min(toRoom.from + HEAD_START, toRoom.to),
      to: toRoom.to,
    },
    gesture: {
      from: Math.max(toRoom.from, toRoom.to - GESTURE_FRAMES),
      to: toRoom.to,
    },
  };
}
