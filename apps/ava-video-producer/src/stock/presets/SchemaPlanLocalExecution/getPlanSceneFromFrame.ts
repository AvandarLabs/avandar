import { Motion } from "../../../motion";
import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress";
import { PLAN_CUES } from "./planCues.constants";
import { PLAN_PLACES } from "./planLayout.constants";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/**
 * The usual length of a move, as a share of the frames it has. A slower theme
 * takes longer and is still done in time for the step after it.
 */
const USUAL_SHARE = 0.8;

/** Where the cards that go over the border are. */
type PlanScene = {
  question: { x: number; y: number };
  /** The plan, which its description never leaves. */
  plan: { x: number; y: number };
};

/** How far a move has come, at the theme's tempo or in time for the next. */
function _getProgress({
  frame,
  motion,
  move: { cue, last },
}: Readonly<{
  frame: number;
  motion: VideoMotion;
  move: Readonly<{ cue: number; last: number }>;
}>): number {
  return getCueProgress({
    frame,
    cue,
    last,
    frames: motion.scale(USUAL_SHARE * (last - cue)),
    easing: motion.travel.easing,
  });
}

/** The place of both cards on one frame. Only one of them moves at a time. */
export function getPlanSceneFromFrame({
  frame,
  motion,
}: Readonly<{ frame: number; motion: VideoMotion }>): PlanScene {
  const { askedX, dockedX, remoteX, receivedY, top } = PLAN_PLACES;
  return {
    question: {
      x: Motion.mix({
        t: _getProgress({ frame, motion, move: PLAN_CUES.ask }),
        from: askedX,
        to: remoteX,
      }),
      y: Motion.mix({
        t: _getProgress({ frame, motion, move: PLAN_CUES.receive }),
        from: top,
        to: receivedY,
      }),
    },
    plan: {
      x: Motion.mix({
        t: _getProgress({ frame, motion, move: PLAN_CUES.answer }),
        from: remoteX,
        to: dockedX,
      }),
      y: top,
    },
  };
}
