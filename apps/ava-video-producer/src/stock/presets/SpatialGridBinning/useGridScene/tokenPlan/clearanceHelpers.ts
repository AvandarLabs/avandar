import { getTokenPlace } from "./getTokenPlace";
import type { TokenPlace } from "./getTokenPlace";
import type { PlannedToken } from "./plannedTokenHelpers";

/** Where a token is on every whole frame, or nothing once it is replaced. */
export type TokenTrack = {
  token: PlannedToken;
  places: ReadonlyArray<TokenPlace | undefined>;
};

/** Tokens this far apart do not touch, with the heaviest outline. */
export const CLEAR = 24;

/** Finds the places of a token on the frames of a plan. */
export function getTokenTrack({
  token,
  frames,
}: Readonly<{
  token: PlannedToken;
  frames: readonly number[];
}>): TokenTrack {
  return {
    token,
    places: frames.map((frame) => {
      const isReplaced = frame >= (token.replacedAt ?? Infinity);
      return isReplaced ? undefined : getTokenPlace({ token, frame });
    }),
  };
}

type Point = Pick<TokenPlace, "x" | "y">;

/** Whether two places are closer than a distance. */
function _isWithin({
  places: [one, other],
  distance,
}: Readonly<{ places: readonly [Point, Point]; distance: number }>): boolean {
  const [x, y] = [one.x - other.x, one.y - other.y];
  return x * x + y * y < distance * distance;
}

/**
 * Whether two tokens are closer than a distance on one frame. Tokens that both
 * wait or both sit do not count, and neither do tokens from one spot until
 * one of them has left it.
 */
export function isTooClose({
  places: [place, otherPlace],
  sources: [source, otherSource],
  distance,
}: Readonly<{
  places: readonly [TokenPlace | undefined, TokenPlace | undefined];
  sources: readonly [Point, Point];
  distance: number;
}>): boolean {
  if (!place || !otherPlace) {
    return false;
  }
  const isAtRest = place.state === otherPlace.state && place.state !== "moving";
  return (
    !isAtRest &&
    _isWithin({ places: [place, otherPlace], distance }) &&
    !(
      _isWithin({ places: [source, otherSource], distance: CLEAR }) &&
      (_isWithin({ places: [place, source], distance: CLEAR }) ||
        _isWithin({ places: [otherPlace, otherSource], distance: CLEAR }))
    )
  );
}

/** The closest two tokens come to each other, or `CLEAR`. */
export function getClearance([one, other]: readonly [
  TokenTrack,
  TokenTrack,
]): number {
  const sources = [one.token.source, other.token.source] as const;
  return one.places.reduce((distance, place, step) => {
    const otherPlace = other.places[step];
    return isTooClose({ places: [place, otherPlace], sources, distance })
      ? Math.hypot(place!.x - otherPlace!.x, place!.y - otherPlace!.y)
      : distance;
  }, CLEAR);
}
