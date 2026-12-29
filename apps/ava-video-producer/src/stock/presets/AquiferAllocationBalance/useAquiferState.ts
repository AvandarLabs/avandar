import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AQUIFER_CUES } from "./aquiferCues.constants";
import type { Input } from "./AquiferAllocationBalance.schema";

/** Everything that changes on the way from the request to the end value. */
export type AquiferState = {
  /** How far the hand has come from the planner's side to the knob. */
  reach: number;
  /** How much of its way to the approved share the knob has made. */
  setting: number;
  /** How far the recharge line has come toward the tank. */
  approach: number;
  /** How far the lines of both outflows have come from the tank. */
  departure: number;
  /** The water in the tank. */
  storageM3: number;
};

/** The longest the hand may take to the knob, in frames. */
const LONGEST_REACH = 8;
/** How long the other moves take at the usual tempo, if no cue is nearer. */
const USUAL = { setting: 7, departure: 18 };

/**
 * The state of a frame. The level only counts water that has crossed the
 * border of the tank, however far the lines outside of it have come.
 */
export function useAquiferState({
  frame,
  input: { aquifer, flows },
}: Readonly<{ frame: number; input: Input }>): AquiferState {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const easing = getLandingEasingFromCurve(motion.travel.easing);
  const getProgress = (span: { from: number; to: number }): number => {
    return getSteadyProgress({ ...span, frame, easing });
  };
  const {
    reach,
    hold,
    decided,
    inflow,
    contact,
    full,
    outflow,
    delivered,
    closed,
  } = AQUIFER_CUES;
  const credited = getProgress({ from: contact, to: full });
  const withdrawn = getProgress({ from: outflow, to: closed });
  return {
    reach: getProgress({
      from: reach,
      to: Math.min(hold, reach + Math.min(motion.whip, LONGEST_REACH)),
    }),
    setting: getProgress({
      from: hold,
      to: Math.min(decided, hold + motion.scale(USUAL.setting)),
    }),
    approach: getProgress({ from: inflow, to: contact }),
    departure: getProgress({
      from: outflow,
      to: Math.min(delivered, outflow + motion.scale(USUAL.departure)),
    }),
    storageM3:
      aquifer.initialM3 +
      credited * flows.rechargeM3 -
      withdrawn * flows.naturalOutflowM3 -
      withdrawn * flows.approvedWithdrawalM3,
  };
}
