import { Motion } from "../../../motion";
import { getForwardProgress } from "../../primitives/getForwardProgress/getForwardProgress";
import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import {
  getConversationScheduleFromMotion,
  type ConversationSchedule,
} from "./getConversationScheduleFromMotion";
import { CONVERSATION_LAYOUT } from "./PrivateCaseConversation.constants";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** Where the supporter is and how they hold themselves. */
export type SupporterPose = {
  x: number;
  y: number;
  posture: "seated" | "standing" | "walking";
  /** Whether they have reached the waiting chair. */
  isAcross: boolean;
};

/** Everything that changes during the scene, each share from 0 to 1. */
export type ConversationScene = {
  request: number;
  acknowledgement: number;
  supporter: SupporterPose;
  /** Whether the supporter is seated again, clear of the doorway. */
  isSupporterSettled: boolean;
  /** How far the door or screen has closed. */
  closure: number;
  continuation: number;
};

function _getSupporterPose({
  frame,
  schedule: { standing, crossing },
  shares: { stood, crossed, sat },
}: Readonly<{
  frame: number;
  schedule: ConversationSchedule;
  /** How much of each move is done. */
  shares: { stood: number; crossed: number; sat: number };
}>): SupporterPose {
  const { seats, waitingX, standingRise } = CONVERSATION_LAYOUT;
  const isSeated = frame <= standing.from || crossed === 1;
  return {
    x: Motion.mix({ t: crossed, from: seats.supporter.x, to: waitingX }),
    y: seats.supporter.y - standingRise * (stood - sat),
    posture: isSeated
      ? "seated"
      : frame <= crossing.from
        ? "standing"
        : "walking",
    isAcross: crossed === 1,
  };
}

/**
 * The scene on one frame, for `PrivateCaseConversation`. Nothing in it runs
 * back or past its end under any theme's curve, so the supporter crosses the
 * doorway once and it closes once, after they are seated on the other side.
 */
export function getConversationSceneFromFrame({
  frame,
  motion,
}: Readonly<{
  frame: number;
  motion: Pick<VideoMotion, "scale" | "travel" | "entrance" | "reveal">;
}>): ConversationScene {
  const schedule = getConversationScheduleFromMotion(motion);
  const getShare = ({
    step,
    easing,
  }: Readonly<{
    step: keyof ConversationSchedule;
    easing: (progress: number) => number;
  }>): number => {
    return getForwardProgress({
      frame,
      ...schedule[step],
      easing: getLandingEasingFromCurve(easing),
    });
  };
  const travel = motion.travel.easing;
  const entrance = motion.entrance.easing;
  const reveal = motion.reveal.easing;
  return {
    request: getShare({ step: "request", easing: reveal }),
    acknowledgement: getShare({ step: "acknowledgement", easing: reveal }),
    supporter: _getSupporterPose({
      frame,
      schedule,
      shares: {
        stood: getShare({ step: "standing", easing: entrance }),
        crossed: getShare({ step: "crossing", easing: travel }),
        sat: getShare({ step: "sitting", easing: entrance }),
      },
    }),
    isSupporterSettled: frame > schedule.sitting.to,
    closure: getShare({ step: "closing", easing: entrance }),
    continuation: getShare({ step: "continuation", easing: reveal }),
  };
}
