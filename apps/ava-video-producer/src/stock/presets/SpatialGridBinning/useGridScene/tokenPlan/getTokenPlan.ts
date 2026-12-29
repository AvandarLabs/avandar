import { prop } from "@avandar/utils";
import { GRID_CUES } from "../../gridCues.constants";
import { getBestChange, getClearances } from "./bestChangeHelpers";
import { CLEAR, getTokenTrack } from "./clearanceHelpers";
import { getTokenWays } from "./getTokenWays";
import { makeApproach } from "./makeApproach";
import { getRouteFromWay, makePlannedToken } from "./plannedTokenHelpers";
import type { Input } from "../../SpatialGridBinning.schema";
import type { TokenTrack } from "./clearanceHelpers";
import type { TokenWay } from "./getTokenWays";
import type { PlannedToken } from "./plannedTokenHelpers";

type Draft = {
  tracks: readonly TokenTrack[];
  /** How close each token comes to each other one. */
  clearances: ReadonlyArray<readonly number[]>;
  /** Pairs that no other way takes farther apart. */
  stuck: readonly string[];
};
type Pair = { one: number; other: number; clearance: number };
type Easing = (progress: number) => number;
type PlanOptions = {
  ways: readonly TokenWay[];
  frames: readonly number[];
};

/** How fast all tokens go, next to the slowest that is in time. */
const SPEEDS = [1, 1.1, 1.25];
/** Tokens that change their way before a draft is taken as it is. */
const MOST_CHANGES = 30;

function _getLeastClearance({ clearances }: Draft): number {
  return Math.min(CLEAR, ...clearances.flat());
}

/** The pair that comes closest, unless every pair is clear or stuck. */
function _getClosestPair({ clearances, stuck }: Draft): Pair | undefined {
  return clearances
    .flatMap((row, one) => {
      return row.flatMap((clearance, other) => {
        const isOpen = one < other && !stuck.includes(`${one} ${other}`);
        return isOpen && clearance < CLEAR ? [{ one, other, clearance }] : [];
      });
    })
    .sort((one, other) => {
      return one.clearance - other.clearance;
    })[0];
}

/** Takes the two tokens that come closest to each other farther apart. */
function _improveDraft({
  draft,
  options: { ways, frames },
}: Readonly<{ draft: Draft; options: PlanOptions }>): Draft {
  const pair = _getClosestPair(draft);
  if (!pair) {
    return draft;
  }
  const { tracks, clearances, stuck } = draft;
  const { one, other, clearance } = pair;
  const [change] = [one, other]
    .flatMap((index) => {
      const { approach } = tracks[index].token;
      const way = ways[index];
      return getBestChange({ way, approach, tracks, frames, clearance }) ?? [];
    })
    .sort((first, second) => {
      return second.least - first.least;
    });
  if (!change) {
    return { ...draft, stuck: [...stuck, `${one} ${other}`] };
  }
  const changed = change.track.token.index;
  return {
    stuck,
    tracks: tracks.map((track, index) => {
      return index === changed ? change.track : track;
    }),
    clearances: clearances.map((row, index) => {
      return index === changed
        ? change.clearances
        : row.map((kept, column) => {
            return column === changed ? change.clearances[index] : kept;
          });
    }),
  };
}

/** Every token on the straight line, at one speed, and then out of the way. */
function _getDraft({
  speed,
  easing,
  options,
}: Readonly<{
  speed: number;
  easing: Easing;
  options: PlanOptions;
}>): Draft {
  const { ways, frames } = options;
  const [hurried] = ways
    .map((way) => {
      const length = getRouteFromWay({ way }).distances.at(-1)!;
      return { length, numFrames: way.landing - GRID_CUES.leaving };
    })
    .sort((one, other) => {
      return other.length / other.numFrames - one.length / one.numFrames;
    });
  const { length, numFrames } = hurried;
  const approach = makeApproach({
    ...{ length, easing },
    numFrames: numFrames / speed,
  });
  const tracks = ways.map((way) => {
    return getTokenTrack({
      token: makePlannedToken({ way, approach }),
      frames,
    });
  });
  const start: Draft = {
    tracks,
    clearances: tracks.map((track) => {
      return getClearances({ track, tracks });
    }),
    stuck: [],
  };
  return Array.from({ length: MOST_CHANGES }).reduce<Draft>((draft) => {
    return _improveDraft({ draft, options });
  }, start);
}

/**
 * The ways of all tokens. They come in one behind the other, and a token that
 * would pass over another one goes around it, or a little faster or slower.
 * Where points stand too close for that, tokens stay as far apart as they can.
 */
export function getTokenPlan({
  input,
  easing,
}: Readonly<{ input: Input; easing: Easing }>): PlannedToken[] {
  const ways = getTokenWays(input);
  const { leaving } = GRID_CUES;
  const last = ways[ways.length - 1].landing;
  const frames = Array.from({ length: last - leaving + 1 }, (_, step) => {
    return leaving + step;
  });
  const options = { ways, frames };
  const best = SPEEDS.reduce<Draft | undefined>((draft, speed) => {
    if (draft && _getLeastClearance(draft) >= CLEAR) {
      return draft;
    }
    const other = _getDraft({ speed, easing, options });
    return draft && _getLeastClearance(draft) >= _getLeastClearance(other)
      ? draft
      : other;
  }, undefined);
  return best!.tracks.map(prop("token"));
}
