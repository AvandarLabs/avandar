import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { CAPTION_ROOM } from "./feedbackCaption.constants";
import { getFeedbackNoteFromSchedule } from "./getFeedbackNoteFromSchedule";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { FeedbackSchedule } from "./getFeedbackSchedule";

type Options = {
  frame: number;
  hasTrail: boolean;
  schedule: FeedbackSchedule;
  motion: VideoMotion;
};

/** How far a note keeps from the caption, with its own outline. */
const NOTE_CLEARANCE = 6;
/** Looks at each frame this often for the moment the note is away. */
const LOOKS_PER_FRAME = 4;

/**
 * The first moment nothing hangs where the caption goes. A single round has
 * left its note at the author. Two rounds end where the last one hangs.
 */
function _getFreeFrame({
  hasTrail,
  schedule,
  motion,
}: Readonly<Omit<Options, "frame">>): number {
  const { trips, done, captionReadable } = schedule;
  if (trips.length === 1) {
    return done;
  }
  const looks = (captionReadable - done) * LOOKS_PER_FRAME;
  return (
    Array.from({ length: looks }, (_, look) => {
      return done + look / LOOKS_PER_FRAME;
    }).find((frame) => {
      const note = getFeedbackNoteFromSchedule({
        frame,
        round: trips.length - 1,
        cardX: 0,
        hasTrail,
        schedule,
        motion,
      });
      return !note || note.y >= CAPTION_ROOM.bottom + NOTE_CLEARANCE;
    }) ?? captionReadable - 1
  );
}

/**
 * How far the closing caption has faded in. It answers the last contact as
 * soon as the note is out of its place, and is readable on its own cue.
 */
export function getClosingCaptionOpacity({
  frame,
  ...options
}: Readonly<Options>): number {
  const free = _getFreeFrame(options);
  if (frame < free) {
    return 0;
  }
  const { duration, easing } = options.motion.reveal;
  return getSteadyProgress({
    frame,
    // It shows on the very frame its place is free.
    from: free - 1,
    to: Math.min(free - 1 + duration, options.schedule.captionReadable),
    easing,
  });
}
