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
/** The free strip beside the map, where the sampler changes rows. */
const LANE = 235;
/** From the sampler's shoulder to the center of the ring, at scale 1. */
const STAND_OFF = 22;
const TOOL_LENGTH = 5;
/** Where a resting hand hangs, seen from the shoulder. */
const REST = { x: 3.3, y: 1.7 };
/** The space between the tip and the ring it leaves. */
const GAP = 0.5;

/** How long the tool stays on a place after the contact. */
const STAY = 3;
/** The sampler stands still this long before the contact. */
const STAND = 1;
/** How long the arm takes to the place and back, while the sampler walks. */
const REACH_FRAMES = 3;

/** The visit that is under way, or the last one. */
function _getVisit({
  contacts,
  frame,
}: Readonly<{
  contacts: readonly ObservationContact[];
  frame: number;
}>): number {
  const visit = Math.floor((frame - contact - STAY) / visitStep) + 1;
  return Math.min(contacts.length - 1, Math.max(0, visit));
}

/** How far the walk to a place and the arm have got. */
function useVisitProgress({
  frame,
  visit,
}: Readonly<{ frame: number; visit: number }>): Record<
  "back" | "walk" | "reach",
  number
> {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { easing } = motion.travel;
  const arrival = contact + visit * visitStep;
  const start = visit === 0 ? team : arrival - visitStep + STAY;
  const walkFrames = arrival - STAND - start;
  const reachFrames = Math.min(motion.scale(REACH_FRAMES), REACH_FRAMES);
  return {
    back: getSteadyProgress({
      ...{ frame, easing, from: start, to: start + reachFrames },
    }),
    walk: getSteadyProgress({
      ...{ frame, easing, from: start },
      to: start + Math.min(motion.scale(walkFrames), walkFrames),
    }),
    // The tool arrives on the contact frame however fast the theme is.
    reach: getSteadyProgress({
      ...{ frame, easing, from: arrival - reachFrames, to: arrival },
    }),
  };
}

function _getStand({ x, y, scale }: ObservationContact): Point {
  return { x: x - STAND_OFF * scale, y };
}

/**
 * The corners of the walk to a place. In one row the sampler goes straight on.
 * To another row it goes along the lane, so that it crosses no words.
 */
function _getWay({
  previous,
  place,
}: Readonly<{
  previous?: ObservationContact;
  place: ObservationContact;
}>): Point[] {
  const lane = { x: LANE, y: place.y };
  if (!previous) {
    return [lane, _getStand(place)];
  }
  const corners =
    previous.y === place.y ? [] : [{ x: LANE, y: previous.y }, lane];
  return [_getStand(previous), ...corners, _getStand(place)];
}

/** The point on a way after a part of its length, from 0 to 1. */
function _getPointFromWay({
  way,
  progress,
}: Readonly<{ way: readonly Point[]; progress: number }>): Point {
  const lengths = way.slice(1).map(({ x, y }, index) => {
    return Math.hypot(x - way[index].x, y - way[index].y);
  });
  const getLength = (legs: readonly number[]): number => {
    return legs.reduce((sum, length) => {
      return sum + length;
    }, 0);
  };
  const walked = progress * getLength(lengths);
  return lengths.reduce((point, length, leg) => {
    const left = walked - getLength(lengths.slice(0, leg));
    const t = length === 0 ? 1 : Math.min(1, left / length);
    const [from, to] = [way[leg], way[leg + 1]];
    return left < 0
      ? point
      : {
          x: Motion.mix({ t, from: from.x, to: to.x }),
          y: Motion.mix({ t, from: from.y, to: to.y }),
        };
  }, way[0]);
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
  const { back, walk, reach } = useVisitProgress({ frame, visit });
  const place: ObservationContact | undefined = contacts[visit];
  if (!place) {
    return undefined;
  }
  const { scale, radius } = place;
  const previous: ObservationContact | undefined = contacts[visit - 1];
  const way = _getWay({ previous, place });
  const body = _getPointFromWay({ way, progress: walk });
  // While leaving, the arm goes back the way it came.
  const stretch = previous ? Math.max(reach, 1 - back) : reach;
  const tool = TOOL_LENGTH * scale;
  const longest = STAND_OFF * scale - radius - GAP - tool;
  const hand = {
    x: body.x + Motion.mix({ t: stretch, from: REST.x * scale, to: longest }),
    y: body.y + Motion.mix({ t: stretch, from: REST.y * scale, to: 0 }),
  };
  return { body, hand, tip: { x: hand.x + tool, y: hand.y }, scale };
}
