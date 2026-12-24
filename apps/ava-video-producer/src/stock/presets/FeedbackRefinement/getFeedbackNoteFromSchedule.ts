import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { getRoutePointFromProgress } from "../../primitives/RoutePath/getRoutePointFromProgress";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { FeedbackSchedule } from "./getFeedbackSchedule";

/** A round's note on one frame. */
export type FeedbackNotePose = {
  x: number;
  y: number;
  width: number;
  opacity: number;
  /** Whether it still hangs from the card. */
  isAttached: boolean;
  /** How far it is on its way to the trail, from 0 to 1. */
  archived: number;
};

type Point = { x: number; y: number };

/** A note's height, wherever it is. */
export const NOTE_HEIGHT = 78;
/** Where a note hangs from a card, from the card's left edge. */
const ATTACHED = { dx: -10, y: 350, width: 320 };
/** Where a returned note leaves the card. */
const LEAVING: Point = { x: 90, y: ATTACHED.y };
const SLOT_WIDTH = 390;
const STAGE = { width: 960, height: 600 };

/**
 * The way from the card to each slot of the trail. The second note goes
 * between the closing caption and the first note, and past that one's end
 * before it comes down.
 */
const TRAILS: readonly Point[][] = [
  [LEAVING, { x: 80, y: 500 }],
  [LEAVING, { x: 96, y: 408 }, { x: 484, y: 414 }, { x: 490, y: 500 }],
];

function _getTrailPoint({
  round,
  progress,
}: Readonly<{ round: number; progress: number }>): Point {
  const points = TRAILS[round];
  if (progress === 1) {
    return points[points.length - 1];
  }
  const { width, height } = STAGE;
  const { x, y } = getRoutePointFromProgress({
    points: points.map((point) => {
      return { x: point.x / width, y: point.y / height };
    }),
    progress,
  });
  return { x: x * width, y: y * height };
}

type GetFeedbackNoteFromScheduleOptions = {
  frame: number;
  round: number;
  cardX: number;
  hasTrail: boolean;
  schedule: FeedbackSchedule;
  motion: VideoMotion;
};

type Options = {
  frame: number;
  round: number;
  cardX: number;
  hasTrail: boolean;
  schedule: FeedbackSchedule;
  motion: VideoMotion;
};

/** The note on its card, from just before the review until the card is back. */
function _getAttachedNote({
  frame,
  round,
  cardX,
  schedule: { trips, noteFrames },
  motion,
}: Readonly<Options>): FeedbackNotePose {
  const { review } = trips[round];
  return {
    x: cardX + ATTACHED.dx,
    y: ATTACHED.y,
    width: ATTACHED.width,
    opacity: getSteadyProgress({
      frame,
      from: review - noteFrames,
      to: review,
      easing: motion.reveal.easing,
    }),
    isAttached: true,
    archived: 0,
  };
}

/** The note where it left the card, until it has faded out. */
function _getDismissedNote({
  frame,
  round,
  schedule: { trips, dismissFrames },
  motion,
}: Readonly<Options>): FeedbackNotePose | undefined {
  const { commit } = trips[round];
  const gone = getSteadyProgress({
    frame,
    from: commit,
    to: commit + dismissFrames,
    easing: motion.reveal.easing,
  });
  return gone === 1
    ? undefined
    : {
        ...LEAVING,
        width: ATTACHED.width,
        opacity: 1 - gone,
        isAttached: false,
        archived: 0,
      };
}

/** The note on its way to its slot in the trail, and in it. */
function _getArchivedNote({
  frame,
  round,
  schedule: { trips, archiveFrames },
  motion,
}: Readonly<Options>): FeedbackNotePose {
  const { commit } = trips[round];
  const archived = getSteadyProgress({
    frame,
    from: commit,
    to: commit + archiveFrames,
    easing: motion.entrance.easing,
  });
  return {
    ..._getTrailPoint({ round, progress: archived }),
    width: Motion.mix({ t: archived, from: ATTACHED.width, to: SLOT_WIDTH }),
    opacity: 1,
    isAttached: false,
    archived,
  };
}

/**
 * Finds a round's note, or undefined while it is not there. It fades in
 * where it hangs from the card, comes back with it, and then goes to its own
 * slot or fades out.
 */
export function getFeedbackNoteFromSchedule(
  options: Readonly<Options>,
): FeedbackNotePose | undefined {
  const { frame, round, hasTrail, schedule } = options;
  const { review, commit } = schedule.trips[round];
  if (frame <= review - schedule.noteFrames) {
    return undefined;
  }
  if (frame < commit) {
    return _getAttachedNote(options);
  }
  return hasTrail ? _getArchivedNote(options) : _getDismissedNote(options);
}
