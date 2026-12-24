import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { ReferralLaneTimeline, ReferralTrip } from "./getReferralTimeline";

/** Where a referral stands: not attended, attended, or acknowledged. */
export type ReferralState = "closed" | "attendedOpen" | "waiting";

/** One referral at one frame, for its lane and for the ledger. */
export type ReferralLaneState = {
  personX: number;
  isWalking: boolean;
  state: ReferralState;
  /** The left edge of the message. Undefined until it leaves. */
  messageX: number | undefined;
};

/** The person's two places and the two ends of the message's track. */
export const REFERRAL_PLACES = {
  /** The center of a person at the referring service. */
  clinicX: 180,
  /** The center of a person at the receiving service. */
  serviceX: 650,
  /** The left edge of a message in its pocket. */
  dockX: 228,
  /** The left edge of a message that is about to leave. */
  launchX: 587,
};

/**
 * Samples a referral's person, message and state from its own timeline. The
 * state only changes on a contact, the frame on which a trip has ended.
 */
export function getReferralLaneStateFromFrame({
  timeline: { outbound, message },
  frame,
  motion,
}: Readonly<{
  timeline: ReferralLaneTimeline;
  frame: number;
  motion: Pick<VideoMotion, "travel">;
}>): ReferralLaneState {
  const getProgress = (trip: ReferralTrip | undefined) => {
    return trip
      ? getSteadyProgress({
          frame,
          from: trip.start,
          to: trip.contact,
          easing: motion.travel.easing,
        })
      : 0;
  };
  const travel = getProgress(outbound);
  const { clinicX, serviceX, dockX, launchX } = REFERRAL_PLACES;
  const hasAttended = outbound !== undefined && frame >= outbound.contact;
  const hasReturned = message !== undefined && frame >= message.contact;
  return {
    personX: Motion.mix({ t: travel, from: clinicX, to: serviceX }),
    isWalking: travel > 0 && !hasAttended,
    state: hasReturned ? "closed" : hasAttended ? "attendedOpen" : "waiting",
    messageX:
      message && frame >= message.start
        ? Motion.mix({
            t: getProgress(message),
            from: launchX,
            to: dockX,
          })
        : undefined,
  };
}
