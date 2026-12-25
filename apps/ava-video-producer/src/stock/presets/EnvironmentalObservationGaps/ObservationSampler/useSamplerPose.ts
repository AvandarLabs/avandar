import { Motion } from "../../../../motion";
import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { OBSERVATION_CUES } from "../observationCues.constants";
import type { ObservationContact } from "../makeObservationLayoutFromInput";

type Point = { x: number; y: number };

/** Where the sampler is, with the hand and the tip of the tool. */
export type SamplerPose = {
  body: Point;
  hand: Point;
  tip: Point;
  scale: number;
};

const { contact, team, visitStep } = OBSERVATION_CUES;
/** From the first step towards a place to the contact with it. */
const VISIT_FRAMES = contact - team;
/** The free strip beside the map, where the sampler changes rows. */
const LANE = 235;
/** From the sampler's shoulder to the center of the ring, at scale 1. */
const STAND_OFF = 22;
const TOOL_LENGTH = 5;
/** Where a resting hand hangs, seen from the shoulder. */
const REST = { x: 3.3, y: 1.7 };
/** The space between the tip and the ring it leaves. */
const GAP = 0.5;

/** The parts of a visit in frames after its start. */
const PARTS = {
  /** The arm comes back and the sampler returns to the lane. */
  leave: [0, 4],
  /** Along the lane to the next row. */
  climb: [4, 7],
  /** Along the bottom of the row to the next place. */
  approach: [7, 11],
} as const;
const REACH_FRAMES = 3;

/** The visit that is under way, or the last one. */
function _getVisit({
  contacts,
  frame,
}: Readonly<{
  contacts: readonly ObservationContact[];
  frame: number;
}>): number {
  const visit = Math.floor((frame - team) / visitStep);
  return Math.min(contacts.length - 1, Math.max(0, visit));
}

/** How far each part of a visit has got. */
function useVisitProgress({
  frame,
  start,
}: Readonly<{ frame: number; start: number }>): Record<
  keyof typeof PARTS | "reach",
  number
> {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { easing } = motion.travel;
  const getProgress = ([from, to]: readonly [number, number]) => {
    const frames = Math.min(motion.scale(to - from), to - from);
    return getSteadyProgress({
      frame,
      from: start + from,
      to: start + from + frames,
      easing,
    });
  };
  const reachFrames = Math.min(motion.scale(REACH_FRAMES), REACH_FRAMES);
  return {
    leave: getProgress(PARTS.leave),
    climb: getProgress(PARTS.climb),
    approach: getProgress(PARTS.approach),
    // The tool arrives on the contact frame however fast the theme is.
    reach: getSteadyProgress({
      frame,
      from: start + VISIT_FRAMES - reachFrames,
      to: start + VISIT_FRAMES,
      easing,
    }),
  };
}

/** Where the sampler stands on a frame, or undefined without any visit. */
export function useSamplerPose({
  contacts,
  frame,
}: Readonly<{
  contacts: readonly ObservationContact[];
  frame: number;
}>): SamplerPose | undefined {
  const visit = _getVisit({ contacts, frame });
  const start = team + visit * visitStep;
  const progress = useVisitProgress({ frame, start });
  const place: ObservationContact | undefined = contacts[visit];
  if (!place) {
    return undefined;
  }
  const { scale, radius } = place;
  const previous: ObservationContact | undefined = contacts[visit - 1];
  const getStandX = ({ x }: ObservationContact) => {
    return x - STAND_OFF * scale;
  };
  const { leave, climb, approach, reach } = progress;
  const laneX = previous
    ? Motion.mix({ t: leave, from: getStandX(previous), to: LANE })
    : LANE;
  const body = {
    x: Motion.mix({ t: approach, from: laneX, to: getStandX(place) }),
    y: Motion.mix({ t: climb, from: (previous ?? place).y, to: place.y }),
  };
  // While leaving, the arm goes back the way it came.
  const stretch = previous ? Math.max(reach, 1 - leave) : reach;
  const tool = TOOL_LENGTH * scale;
  const longest = STAND_OFF * scale - radius - GAP - tool;
  const hand = {
    x: body.x + Motion.mix({ t: stretch, from: REST.x * scale, to: longest }),
    y: body.y + Motion.mix({ t: stretch, from: REST.y * scale, to: 0 }),
  };
  return { body, hand, tip: { x: hand.x + tool, y: hand.y }, scale };
}
