import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./FeedbackRefinement.schema";

/** One round's trip from the author to the reviewer and back, in frames. */
export type FeedbackTrip = {
  /** The last frame the card rests at the author. */
  start: number;
  /** The frame it reaches the reviewer and its note is readable. */
  review: number;
  /** The frame it is back, on which the whole copy changes. */
  commit: number;
};

/** Every cue of the exchange. The theme only sets how long answers take. */
export type FeedbackSchedule = {
  trips: readonly FeedbackTrip[];
  /** The frame of the last contact, which the closing caption answers. */
  done: number;
  /** The frame the closing caption is fully readable. */
  captionReadable: number;
  /** How long a note takes to appear before its review. */
  noteFrames: number;
  /** How long a note takes from the card to its slot in the trail. */
  archiveFrames: number;
  /** How long a note takes to fade once the card is back, without a trail. */
  dismissFrames: number;
};

/** The cues of a single round, which ends with one more leg. */
const SINGLE = { trips: [{ start: 32, review: 62, commit: 94 }], done: 132 };
/** The cues of two rounds, which end at the author. */
const DOUBLE = {
  trips: [
    { start: 32, review: 52, commit: 88 },
    { start: 88, review: 108, commit: 144 },
  ],
  done: 144,
};
/** The longest each answer to a contact may take. */
const MOST_FRAMES = { note: 12, archive: 12, dismiss: 6, caption: 12 };
/** How long a returned note takes to its slot before the theme scales it. */
const ARCHIVE_FRAMES = 12;

/**
 * The one schedule of an exchange. The card, its copy, the notes and the
 * closing caption all read it, so none of them can answer another frame.
 */
export function getFeedbackSchedule({
  rounds,
  motion,
}: Readonly<{
  rounds: Input["rounds"];
  motion: VideoMotion;
}>): FeedbackSchedule {
  const cues = rounds.length === 1 ? SINGLE : DOUBLE;
  return {
    ...cues,
    captionReadable: cues.done + MOST_FRAMES.caption,
    noteFrames: Math.min(motion.whip, MOST_FRAMES.note),
    archiveFrames: Math.min(motion.scale(ARCHIVE_FRAMES), MOST_FRAMES.archive),
    dismissFrames: Math.min(motion.chip, MOST_FRAMES.dismiss),
  };
}
