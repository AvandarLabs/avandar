import { Motion } from "../../../motion";
import { getPacedProgress } from "../../primitives/CueFadeIn/getPacedProgress";
import { PLAN_CUES } from "./planCues.constants";
import { PLAN_PLACES } from "./planLayout.constants";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** Where the cards that go over the border are. */
type PlanScene = {
  question: { x: number; y: number };
  /** The plan, which its description never leaves. */
  plan: { x: number; y: number };
};

/** The place of both cards on one frame. Only one of them moves at a time. */
export function getPlanSceneFromFrame({
  frame,
  motion,
}: Readonly<{ frame: number; motion: VideoMotion }>): PlanScene {
  const { askedX, dockedX, remoteX, receivedY, top } = PLAN_PLACES;
  return {
    question: {
      x: Motion.mix({
        t: getPacedProgress({ frame, motion, move: PLAN_CUES.ask }),
        from: askedX,
        to: remoteX,
      }),
      y: Motion.mix({
        t: getPacedProgress({ frame, motion, move: PLAN_CUES.receive }),
        from: top,
        to: receivedY,
      }),
    },
    plan: {
      x: Motion.mix({
        t: getPacedProgress({ frame, motion, move: PLAN_CUES.answer }),
        from: remoteX,
        to: dockedX,
      }),
      y: top,
    },
  };
}
