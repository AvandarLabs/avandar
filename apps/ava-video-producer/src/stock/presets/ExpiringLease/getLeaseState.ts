import { Motion } from "../../../motion";
import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { getSocketPointFromIndex } from "./getSocketPointFromIndex";
import { LEASE_DEPARTURE, LEASE_POOL, LEASE_SETUP } from "./leaseShape";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./ExpiringLease.schema";

const GRANT = 36;
const EXPIRY = 108;
const DOCK = 136;

type LeaseState = {
  holder: ReturnType<typeof getSocketPointFromIndex>;
  occupied: boolean;
  elapsed: number;
  hasExpired: boolean;
  docked: boolean;
  token: { cx: number; cy: number; opacity: number };
};

/** The route and its contact, expiry and countdown cues for ExpiringLease. */
export function getLeaseState({
  frame,
  input,
  motion,
}: Readonly<{ frame: number; input: Input; motion: VideoMotion }>): LeaseState {
  const holder = getSocketPointFromIndex({
    index: input.participants.findIndex(({ id }) => {
      return id === input.holderId;
    }),
    numParticipants: input.participants.length,
  });
  const hasExpired = frame >= EXPIRY;
  const easing = getLandingEasingFromCurve(motion.travel.easing);
  const progress = hasExpired
    ? 1 - getSteadyProgress({ frame, from: EXPIRY, to: DOCK, easing })
    : getSteadyProgress({
        frame,
        from: LEASE_DEPARTURE - 1,
        to: GRANT,
        easing,
      });
  const occupied = frame >= GRANT && !hasExpired;
  const remaining = occupied
    ? input.lifetime.value -
      Math.floor(
        ((Math.floor(frame) - GRANT) * input.lifetime.value) / (EXPIRY - GRANT),
      )
    : 0;
  return {
    holder,
    occupied,
    elapsed: input.lifetime.value - remaining,
    hasExpired,
    docked: hasExpired && progress === 0,
    token: {
      cx: Motion.mix({ t: progress, from: LEASE_POOL.x, to: holder.x }),
      cy: Motion.mix({ t: progress, from: LEASE_POOL.y, to: holder.y }),
      opacity: Number(frame >= LEASE_SETUP),
    },
  };
}
