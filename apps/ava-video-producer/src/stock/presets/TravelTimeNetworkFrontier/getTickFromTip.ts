import { TICK_REACH } from "./networkPlaces.constants";
import type { NetworkRoad } from "./getNetworkStateFromInput";

type Point = { x: number; y: number };

/** The short line across a road that shows how far the budget came on it. */
export function getTickFromTip({
  road: { from, to },
  tip,
}: Readonly<{
  road: Pick<NetworkRoad, "from" | "to">;
  tip: number;
}>): [Point, Point] {
  const [across, down] = [to.x - from.x, to.y - from.y];
  // A road between two stops on one place has no direction of its own.
  const length = Math.hypot(across, down) || 1;
  const middle = { x: from.x + tip * across, y: from.y + tip * down };
  const reach = {
    x: (-down / length) * TICK_REACH,
    y: (across / length) * TICK_REACH,
  };
  return [
    { x: middle.x - reach.x, y: middle.y - reach.y },
    { x: middle.x + reach.x, y: middle.y + reach.y },
  ];
}
