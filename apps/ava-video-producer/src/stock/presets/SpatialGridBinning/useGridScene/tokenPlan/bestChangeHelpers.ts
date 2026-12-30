import { GRID_CUES } from "../../gridCues.constants";
import { PLOT } from "../../gridPlaces.constants";
import {
  CLEAR,
  getClearance,
  getTokenTrack,
  isTooClose,
} from "./clearanceHelpers";
import { getTokenPlace } from "./getTokenPlace";
import { makePlannedToken } from "./plannedTokenHelpers";
import type { TokenTrack } from "./clearanceHelpers";
import type { TokenWay } from "./getTokenWays";
import type { Approach } from "./makeApproach";
import type { Detour, PlannedToken } from "./plannedTokenHelpers";

/** One token on the way that was found for it. */
export type TokenChange = {
  track: TokenTrack;
  /** How close it comes to each of the others. */
  clearances: readonly number[];
  least: number;
};

type ChangeOptions = {
  way: TokenWay;
  approach: Approach;
  /** All tokens on the ways they have so far. */
  tracks: readonly TokenTrack[];
  frames: readonly number[];
  /** What the token has to beat. */
  clearance: number;
};

/** How fast a token goes, next to the others, to get out of the way. */
const PACES = [1, 1.15, 0.85, 1.3, 1.5, 0.7];
/** The straight line first, then to one side of it or the other. */
const DETOURS: ReadonlyArray<Detour | undefined> = [
  undefined,
  ...[0.2, 0.4, 0.65].flatMap((at) => {
    return [28, -28, 50, -50].map((side) => {
      return { at, side };
    });
  }),
];
/** Every pace on the straight line and on every detour. */
const TRIES = PACES.flatMap((pace) => {
  return DETOURS.map((detour) => {
    return { pace, detour };
  });
});
/** Less than this is no gain. */
const LEAST_GAIN = 0.5;
/** How much farther a token may still have to go than the others on f48. */
const LATE = 12;

/** Whether a token keeps to the height of the plot and can be in time. */
function _isPossible({
  route,
  distances,
  landing,
  pace,
  approach,
}: PlannedToken): boolean {
  const left = approach((landing - GRID_CUES.leaving) * pace);
  return (
    distances[distances.length - 1] <= left + LATE &&
    route.every(({ x, y }) => {
      return x >= PLOT.x && y >= PLOT.y && y <= PLOT.y + PLOT.size;
    })
  );
}

/** How close a token comes to each of the others. */
export function getClearances({
  track,
  tracks,
}: Readonly<{
  track: TokenTrack;
  tracks: readonly TokenTrack[];
}>): number[] {
  return tracks.map((other) => {
    const isOwn = other.token.index === track.token.index;
    return isOwn ? CLEAR : getClearance([track, other]);
  });
}

/** Whether a token keeps a distance to all others, on every frame. */
function _isApart({
  token,
  tracks,
  frames,
  distance,
}: Readonly<{
  token: PlannedToken;
  tracks: readonly TokenTrack[];
  frames: readonly number[];
  distance: number;
}>): boolean {
  return frames.every((frame, step) => {
    const place = getTokenPlace({ token, frame });
    return tracks.every(({ token: { index, source }, places }) => {
      const other = places[step];
      // Most tokens are far off to one side, which is quick to see.
      return (
        index === token.index ||
        !other ||
        Math.abs(place.x - other.x) >= distance ||
        !isTooClose({
          places: [place, other],
          sources: [token.source, source],
          distance,
        })
      );
    });
  });
}

/**
 * The way that takes a token farthest from all others, if there is one that
 * keeps more than the clearance it has.
 */
export function getBestChange({
  way,
  approach,
  tracks,
  frames,
  clearance,
}: Readonly<ChangeOptions>): TokenChange | undefined {
  return TRIES.reduce<TokenChange | undefined>((best, { pace, detour }) => {
    const least = best?.least ?? clearance;
    const distance = Math.min(CLEAR, least + LEAST_GAIN);
    if (least >= CLEAR) {
      return best;
    }
    const token = makePlannedToken({ way, approach, pace, detour });
    if (!_isPossible(token) || !_isApart({ token, tracks, frames, distance })) {
      return best;
    }
    const track = getTokenTrack({ token, frames });
    const clearances = getClearances({ track, tracks });
    return { ...{ track, clearances }, least: Math.min(...clearances) };
  }, undefined);
}
