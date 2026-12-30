import { prop } from "@avandar/utils";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./ReferralReturnAcknowledgement.schema";

/** A trip from one service to the other, in frames. */
export type ReferralTrip = {
  /** The first frame the traveler is on its way. */
  start: number;
  /** The frame it arrives, on which everything that answers it changes. */
  contact: number;
};

/** The trips one referral makes. A trip its facts rule out is undefined. */
export type ReferralLaneTimeline = {
  outbound: ReferralTrip | undefined;
  message: ReferralTrip | undefined;
};

type Motion = Pick<VideoMotion, "scale" | "scaleStagger">;

/**
 * How long a trip takes, how far apart two departures are before the theme
 * scales it, and how far apart the first and the last may be.
 */
const OUTBOUND = {
  start: 40,
  frames: 26,
  mostFrames: 32,
  spread: 12,
  gap: 3,
  end: 78,
};
const MESSAGE = {
  start: 80,
  frames: 24,
  leastFrames: 19,
  spread: 8,
  gap: 2,
  end: 111,
};
/** The least frames between two contacts of a phase. */
const LEAST_STEP = 1;
/** Everybody has arrived this long before the first message leaves. */
const READING_FRAMES = 6;

type GetStepOptions = {
  numTrips: number;
  start: number;
  /** The least a trip of this phase takes. */
  frames: number;
  phase: Readonly<{ spread: number; gap: number; end: number }>;
  motion: Motion;
};

/**
 * The frames between two contacts of a phase. They are never the same frame,
 * and the last one is never later than the phase's end.
 */
function _getStep({
  numTrips,
  start,
  frames,
  phase: { spread, gap, end },
  motion,
}: Readonly<GetStepOptions>): number {
  const widest =
    Math.min(spread, end - start - frames) / Math.max(1, numTrips - 1);
  // A theme with neither tempo nor stagger gives no number at all here.
  return Math.min(Math.max(motion.scaleStagger(gap) || 0, LEAST_STEP), widest);
}

/** Trips of one phase in lane order, each contact on a frame of its own. */
function _getTrips({
  numTrips,
  start,
  step,
  frames,
}: Readonly<{
  numTrips: number;
  start: number;
  step: number;
  frames: number;
}>): ReferralTrip[] {
  return Array.from({ length: numTrips }, (_, index) => {
    const departure = start + index * step;
    return { start: departure, contact: departure + frames };
  });
}

/** Hands the trips of a phase to the lanes that take part, in lane order. */
function _getTripByLane({
  takesPart,
  trips,
}: Readonly<{
  takesPart: readonly boolean[];
  trips: readonly ReferralTrip[];
}>): Array<ReferralTrip | undefined> {
  return takesPart.map((isTraveling, lane) => {
    return isTraveling
      ? trips[takesPart.slice(0, lane).filter(Boolean).length]
      : undefined;
  });
}

/** Everybody's way to the receiving service, over by the end of its phase. */
function _getOutboundTrips({
  numTrips,
  motion,
}: Readonly<{ numTrips: number; motion: Motion }>): ReferralTrip[] {
  const { start, mostFrames } = OUTBOUND;
  const frames = Math.min(motion.scale(OUTBOUND.frames), mostFrames);
  const trips = { numTrips, start, frames };
  const step = _getStep({ ...trips, phase: OUTBOUND, motion });
  return _getTrips({ ...trips, step });
}

/** The way back of all messages, once everybody has arrived and been read. */
function _getMessageTrips({
  numTrips,
  lastArrival,
  motion,
}: Readonly<{
  numTrips: number;
  lastArrival: number;
  motion: Motion;
}>): ReferralTrip[] {
  const { leastFrames, end } = MESSAGE;
  const start = Math.max(MESSAGE.start, lastArrival + READING_FRAMES);
  const usual = motion.scale(MESSAGE.frames);
  const step = _getStep({
    numTrips,
    start,
    frames: Math.min(usual, leastFrames),
    phase: MESSAGE,
    motion,
  });
  const room = end - start - Math.max(0, numTrips - 1) * step;
  const frames = Math.min(usual, Math.max(leastFrames, room));
  return _getTrips({ numTrips, start, step, frames });
}

/**
 * When each referral's person arrives at the receiving service and when its
 * acknowledgement gets back. The messages wait until everybody has arrived
 * and has been read, so the two directions never mix under any theme. The
 * lanes and the ledger of `ReferralReturnAcknowledgement` both read their
 * states from these contacts.
 */
export function getReferralTimeline({
  referrals,
  motion,
}: Readonly<{
  referrals: Input["referrals"];
  motion: Motion;
}>): ReferralLaneTimeline[] {
  const attended = referrals.map(prop("attended"));
  const acknowledged = referrals.map(prop("acknowledged"));
  const outbound = _getOutboundTrips({
    numTrips: attended.filter(Boolean).length,
    motion,
  });
  const messages = _getMessageTrips({
    numTrips: acknowledged.filter(Boolean).length,
    lastArrival: outbound[outbound.length - 1]?.contact ?? 0,
    motion,
  });
  const outboundByLane = _getTripByLane({
    takesPart: attended,
    trips: outbound,
  });
  const messageByLane = _getTripByLane({
    takesPart: acknowledged,
    trips: messages,
  });
  return referrals.map((_referral, lane) => {
    return { outbound: outboundByLane[lane], message: messageByLane[lane] };
  });
}
