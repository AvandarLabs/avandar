import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { getStepCue } from "../../../primitives/CueFadeIn/getStepCue/getStepCue";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPermissionLineY } from "../getPermissionLineY";
import { PERMISSION_CUES } from "../permissionCues.constants";
import { PERMISSION_LINES } from "../permissionLayout.constants";
import type {
  PermissionGrant,
  PermissionPlan,
} from "../getPermissionPlanFromInput";

/** Frames for one grant, as the theme's tempo scales them. */
const FRAMES = { rise: 14, hide: 8 };
/** The longest one grant takes for a step, and from one to the next. */
const NEEDED = { enter: 12, rise: 17, judge: 7 };
const SPREAD = { enter: 3, rise: 1.5, judge: 1 };

/** The state of one grant on a frame. */
type GrantSteps = {
  /** When it enters. */
  enter: number;
  /** When it shows whether it counts. */
  judge: number;
  /** Whether an empty disc has taken the place of the full one. */
  isReplaced: boolean;
  /** The height it has reached. */
  y: number;
  /** How far a hidden grant has faded, from 0 to 1. */
  hiding: number;
};

/** When each step comes to a grant, one grant after the other. */
function useGrantCues({
  index,
  numSteps,
}: Readonly<{ index: number; numSteps: number }>) {
  const { scaleStagger } = GraphicThemeHooks.useGraphicMotion();
  const getCue = (step: keyof typeof SPREAD): number => {
    return getStepCue({
      cue: PERMISSION_CUES[step],
      end: PERMISSION_CUES[`${step}End`],
      index,
      numSteps,
      needed: NEEDED[step],
      stagger: scaleStagger(SPREAD[step]),
    });
  };
  return {
    enter: getCue("enter"),
    rise: getCue("rise"),
    judge: getCue("judge"),
  };
}

/** When this grant enters, rises, is judged, and how far it has come. */
export function useGrantSteps({
  frame,
  plan,
  candidate: { index, isHidden, reasons, grant },
}: Readonly<{
  candidate: PermissionGrant;
  plan: PermissionPlan;
  frame: number;
}>): GrantSteps {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const numSteps = plan.grants.length;
  const { enter, rise, judge } = useGrantCues({ index, numSteps });
  const height = getCueProgress({
    frame,
    cue: rise,
    frames: motion.scale(FRAMES.rise),
    last: rise + NEEDED.rise,
    easing: motion.travel.easing,
  });
  const { judgeEnd, trace, traceLine } = PERMISSION_CUES;
  const { lowest } = PERMISSION_LINES;
  return {
    enter,
    judge,
    isReplaced:
      reasons.length > 0 &&
      frame >= Math.min(judge + motion.press.duration, judgeEnd),
    y: lowest + (getPermissionLineY(grant.role) - lowest) * height,
    hiding: isHidden
      ? getCueProgress({
          frame,
          cue: trace,
          frames: motion.scale(FRAMES.hide),
          last: traceLine,
          easing: motion.reveal.easing,
        })
      : 0,
  };
}
