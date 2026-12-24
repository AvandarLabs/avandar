import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { getConvoyPath, getStagePoint } from "./getConvoyPath";
import { getConvoyRouteFromRole } from "./getConvoyRouteFromRole";
import { getSafeApproach } from "./getSafeApproach";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./ConvoyRouteDetour.schema";
import type { ConvoyPose } from "./getConvoyPath";

/** The journey at one frame, for everything that answers to it. */
export type ConvoyJourney = {
  x: number;
  y: number;
  pose: ConvoyPose;
  phase: "approach" | "decision" | "detour" | "parked";
  /** How far the alternate road is lit since the junction was reached. */
  alternate: number;
  /** How far the receiving gate is open. */
  gate: number;
};

type JourneyMotion = Pick<VideoMotion, "scale" | "travel" | "chip" | "reveal">;

/**
 * Each leg by the last frame before it moves, its length and the most frames
 * a slow theme may give it.
 */
const LEGS = {
  approach: { rest: 28, frames: 26, mostFrames: 34 },
  decision: { rest: 67, frames: 18, mostFrames: 22 },
  detour: { rest: 85, frames: 43, mostFrames: 48 },
};
/** The gate opens over the last part of the alternate road. */
const GATE_SHARE = 0.9;
const LONGEST_LIGHTING = 8;

/** The frame on which a leg ends. */
function _getLanding({
  leg: { rest, frames, mostFrames },
  after = 0,
  motion,
}: Readonly<{
  leg: (typeof LEGS)[keyof typeof LEGS];
  /** The end of the leg before, which a leg waits for. */
  after?: number;
  motion: JourneyMotion;
}>): number {
  return (
    Math.max(rest, after) +
    Math.ceil(Math.min(motion.scale(frames), mostFrames))
  );
}

/** How far each leg is driven at one frame, and the frames they end on. */
function _getProgress({
  frame,
  motion,
}: Readonly<{ frame: number; motion: JourneyMotion }>) {
  const contact = _getLanding({ leg: LEGS.decision, motion });
  const arrival = _getLanding({ leg: LEGS.detour, after: contact, motion });
  const getShare = (span: Readonly<{ from: number; to: number }>) => {
    return getSteadyProgress({ ...span, frame, easing: motion.travel.easing });
  };
  return {
    contact,
    arrival,
    toStop: getShare({
      from: LEGS.approach.rest,
      to: _getLanding({ leg: LEGS.approach, motion }),
    }),
    toJunction: getShare({ from: LEGS.decision.rest, to: contact }),
    toReception: getShare({
      from: Math.max(LEGS.detour.rest, contact),
      to: arrival,
    }),
  };
}

/** What the vehicle is doing at one frame. */
function _getPhase({
  frame,
  arrival,
  isOnDetour,
}: Readonly<{
  frame: number;
  arrival: number;
  isOnDetour: boolean;
}>): ConvoyJourney["phase"] {
  if (frame >= arrival) {
    return "parked";
  }
  if (isOnDetour) {
    return "detour";
  }
  return frame > LEGS.decision.rest ? "decision" : "approach";
}

/** The two ways of a journey, measured on the stage. */
function _getWays(input: Input) {
  const safe = getSafeApproach(input).map(getStagePoint);
  const [depot, junction] = getConvoyRouteFromRole({
    input,
    role: "blocked",
  }).points.map(getStagePoint);
  // A stop on the first road is on the way to the junction. Any other one is
  // past it, and the vehicle comes back.
  const isBeforeJunction = safe.length === 2;
  const approach = getConvoyPath({
    points: isBeforeJunction ? [depot, junction] : safe,
  });
  const junctionAt = approach.arcs[1];
  const stop = safe[1];
  const detour = getConvoyRouteFromRole({ input, role: "detour" });
  return {
    approach,
    junctionAt,
    stopAt: isBeforeJunction
      ? Math.hypot(stop.x - depot.x, stop.y - depot.y)
      : approach.length,
    detour: getConvoyPath({
      points: detour.points.slice(1).map(getStagePoint),
      initial: approach.getPose(junctionAt),
      isParking: true,
    }),
  };
}

/**
 * Drives to a safe stop before the closure, waits, goes on or backs up to the
 * junction, and takes the alternate road to the reception. The vehicle, the
 * roads and the gate of `ConvoyRouteDetour` all read their cues from here, so
 * nothing lights up or opens before the vehicle gets there.
 */
export function getConvoyJourneyFromInputAndFrame({
  frame,
  input,
  motion,
}: Readonly<{
  frame: number;
  input: Input;
  motion: JourneyMotion;
}>): ConvoyJourney {
  const { approach, junctionAt, stopAt, detour } = _getWays(input);
  const { contact, arrival, toStop, toJunction, toReception } = _getProgress({
    frame,
    motion,
  });
  const isOnDetour = toReception > 0;
  const path = isOnDetour ? detour : approach;
  const distance = isOnDetour
    ? toReception * detour.length
    : Motion.mix({ t: toJunction, from: toStop * stopAt, to: junctionAt });
  return {
    ...path.getPoint(distance),
    pose: path.getPose(distance),
    phase: _getPhase({ frame, arrival, isOnDetour }),
    alternate: getSteadyProgress({
      frame,
      from: contact - 1,
      to: contact - 1 + Math.min(motion.chip, LONGEST_LIGHTING),
      easing: motion.reveal.easing,
    }),
    gate:
      detour.length > 0
        ? Math.max(0, (toReception - GATE_SHARE) / (1 - GATE_SHARE))
        : 0,
  };
}
