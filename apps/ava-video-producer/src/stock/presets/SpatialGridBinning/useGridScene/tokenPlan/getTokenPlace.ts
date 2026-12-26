import { LANDING_STEP } from "../../gridCues.constants";
import { SEAT_PUSH } from "../../gridPlaces.constants";
import type { RoutePoint } from "../../../../primitives/RoutePath/getRoutePointFromProgress";
import type { PlannedToken } from "./plannedTokenHelpers";

/** Where a token is on a frame, and whether it is under way or counted. */
export type TokenPlace = RoutePoint & {
  state: "waiting" | "moving" | "counted";
};

/** The cue frame itself already shows a token on its way. */
const LEAD = 0.25;
/** How far a token edges out of its place in a frame, before it sets off. */
const EDGING = 0.2;
/** How gently it goes from edging into its full speed. */
const SOFTNESS = 8;

/** How far along its route a token is. */
function _getDistance({
  token: { approach, pace, leaving, landing, distances },
  frame,
}: Readonly<{ token: PlannedToken; frame: number }>): number {
  const length = distances[distances.length - 1];
  const edged = EDGING * (frame - leaving + LEAD);
  const wanted = length - approach((landing - frame) * pace);
  const ahead = (wanted - edged) / SOFTNESS;
  // Far beyond the bend the soft curve is the wanted distance itself.
  const soft = ahead > 30 ? ahead : Math.log1p(Math.exp(ahead));
  return Math.min(length, edged + soft * SOFTNESS);
}

/** The point of a route at a distance from its start. */
function _getPointOnRoute({
  token: { route, distances },
  distance,
}: Readonly<{ token: PlannedToken; distance: number }>): RoutePoint {
  const reachedEnd = distances.findIndex((reached) => {
    return reached >= distance && reached > 0;
  });
  const end = reachedEnd < 0 ? route.length - 1 : reachedEnd;
  const [from, to] = [route[end - 1], route[end]];
  const length = distances[end] - distances[end - 1];
  const share = length > 0 ? (distance - distances[end - 1]) / length : 1;
  return {
    x: from.x + (to.x - from.x) * share,
    y: from.y + (to.y - from.y) * share,
  };
}

/**
 * Where a token is on a frame. It waits at its true place, goes its way, and
 * sits. Right before another token takes the one seat of a full box, it makes
 * room upwards.
 */
export function getTokenPlace({
  token,
  frame,
}: Readonly<{ token: PlannedToken; frame: number }>): TokenPlace {
  const { source, seat, leaving, landing, replacedAt = Infinity } = token;
  if (frame < leaving) {
    return { ...source, state: "waiting" };
  }
  if (frame < landing) {
    const distance = _getDistance({ token, frame });
    return { ..._getPointOnRoute({ token, distance }), state: "moving" };
  }
  const pushed = 1 - (replacedAt - frame) / LANDING_STEP;
  const up = SEAT_PUSH * Math.min(1, Math.max(0, pushed));
  return { x: seat.x, y: seat.y - up, state: "counted" };
}
