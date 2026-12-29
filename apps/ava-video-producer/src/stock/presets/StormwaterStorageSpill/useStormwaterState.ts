import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { STORMWATER_CUES } from "./stormwaterCues.constants";
import { STORMWATER_PLACES } from "./stormwaterPlaces.constants";
import type { WaterBalance } from "./WaterBalance/getWaterBalance";

/** Everything that moves in the scene, each from 0 to 1 unless noted. */
export type StormwaterState = {
  /** How far the wheel is turned. */
  turning: number;
  /** How far the inflow has fallen from its label to the basin. */
  inflow: number;
  /** The y of the water's surface, or of the floor while there is none. */
  surfaceY: number;
  /** How far the lines of both outlets have come to their places. */
  outlets: number;
  /** How much of the infiltrated and discharged water is in its place. */
  drained: number;
  /** How far the excess has come over the crest to the outfall. */
  spill: number;
  /** How much of it has gathered at the outfall. */
  spilled: number;
};

/** How long before its cue a move sets out, so that the cue frame shows it. */
const LEAD = 0.25;
/** How close the surface comes to the crest before water can cross it. */
const CONTACT = 1;

type Move = {
  /** The first frame that shows it, and the last one it may end on. */
  cue: number;
  last: number;
  /**
   * How long it takes at the usual tempo. A theme makes it faster or slower,
   * but it never ends after its last frame. Without it the move always ends on
   * its last frame, because the next step starts from there.
   */
  frames?: number;
};

const { basin } = STORMWATER_PLACES;
const cues = STORMWATER_CUES;
const MOVES = {
  turning: { cue: cues.turn, last: cues.inflow, frames: 7 },
  inflow: { cue: cues.inflow, last: cues.landed },
  rise: { cue: cues.rise, last: cues.held, frames: cues.held - cues.rise },
  outlets: { cue: cues.rise, last: cues.delivered },
  drained: { cue: cues.delivered, last: cues.drained, frames: 12 },
  spill: { cue: cues.spill, last: cues.outfall },
  spilled: { cue: cues.outfall, last: cues.spilled, frames: 5 },
} satisfies Record<string, Move>;

/** How far a move is on a frame, at the theme's easing. */
function useMoveProgress(frame: number): (move: Readonly<Move>) => number {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const easing = getLandingEasingFromCurve(motion.travel.easing);
  return ({ cue, last, frames }) => {
    const to =
      frames === undefined ? last : Math.min(last, cue + motion.scale(frames));
    return getSteadyProgress({ frame, easing, to, from: cue - LEAD });
  };
}

/** The state of a frame, which every part of the scene is drawn from. */
export function useStormwaterState({
  frame,
  balance: { amounts, crestY, heldHeight },
}: Readonly<{ frame: number; balance: WaterBalance }>): StormwaterState {
  const getProgress = useMoveProgress(frame);
  const surfaceY = basin.floor - getProgress(MOVES.rise) * heldHeight;
  const isAtCrest = surfaceY - crestY <= CONTACT;
  const isSpilling = isAtCrest && amounts.overflow > 0;
  return {
    surfaceY,
    turning: getProgress(MOVES.turning),
    inflow: getProgress(MOVES.inflow),
    outlets: getProgress(MOVES.outlets),
    drained: getProgress(MOVES.drained),
    spill: isSpilling ? getProgress(MOVES.spill) : 0,
    spilled: isSpilling ? getProgress(MOVES.spilled) : 0,
  };
}
