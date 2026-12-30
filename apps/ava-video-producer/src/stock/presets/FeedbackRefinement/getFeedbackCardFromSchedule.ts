import { prop } from "@avandar/utils";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./FeedbackRefinement.schema";
import type { FeedbackSchedule } from "./getFeedbackSchedule";

/** The draft card on one frame. */
export type FeedbackCard = {
  /** The round the card is on. */
  roundIndex: number;
  /** Its left edge. */
  x: number;
  /** The only copy it holds. */
  copy: { field: "draft" | "revised"; text: string };
  /** How strongly new copy is still marked, from 1 at the contact to 0. */
  freshness: number;
};

/** Where the card stands at the author, and how far off the reviewer is. */
const AUTHOR_X = 100;
const REACH = 460;
/** How long new copy stays marked. */
const FRESH_FRAMES = 12;

type Options = {
  frame: number;
  rounds: Input["rounds"];
  schedule: FeedbackSchedule;
  motion: VideoMotion;
};

function _getFreshness({
  frame,
  schedule: { trips },
  motion,
}: Readonly<Options>): number {
  // The second round starts on the first one's commit, with the same words.
  const lastCommit = trips
    .map(prop("commit"))
    .filter((commit) => {
      return frame >= commit;
    })
    .at(-1);
  return lastCommit === undefined
    ? 0
    : 1 -
        getSteadyProgress({
          frame,
          from: lastCommit,
          to: lastCommit + FRESH_FRAMES,
          easing: motion.reveal.easing,
        });
}

/** Finds the card's place and its copy, whatever frame was drawn before. */
export function getFeedbackCardFromSchedule(
  options: Readonly<Options>,
): FeedbackCard {
  const { frame, rounds, schedule, motion } = options;
  const { trips, done } = schedule;
  const { easing } = motion.travel;
  const roundIndex = trips.filter(({ start }, index) => {
    return index > 0 && frame >= start;
  }).length;
  const { start, review, commit } = trips[roundIndex];
  const out = getSteadyProgress({ frame, from: start, to: review, easing });
  const back = getSteadyProgress({ frame, from: review, to: commit, easing });
  const closing =
    done > commit
      ? getSteadyProgress({ frame, from: commit, to: done, easing })
      : 0;
  const field = frame >= commit ? "revised" : "draft";
  return {
    roundIndex,
    x: AUTHOR_X + REACH * (out - back + closing),
    copy: { field, text: rounds[roundIndex][field] },
    freshness: _getFreshness(options),
  };
}
