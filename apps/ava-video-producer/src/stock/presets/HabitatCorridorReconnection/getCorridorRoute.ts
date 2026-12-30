import type { RoutePoint } from "../../primitives/RoutePath/getRoutePointFromProgress";
import type { Input } from "./HabitatCorridorReconnection.schema";

/** The level of the ground, and of the deck once it stands over the road. */
const GROUND_Y = 300;
const RISE = 50;

/**
 * The middle of the strip from its first patch to its second, in the order
 * the input names them. The strip, the deck and whatever travels along it all
 * follow these points.
 */
export function getCorridorRoute({
  input: { corridor, patches },
  raised,
}: Readonly<{
  input: Input;
  /** How far the deck has risen, from 0 to 1. */
  raised: number;
}>): RoutePoint[] {
  const deckY = GROUND_Y - RISE * raised;
  const points = [
    { x: 240, y: GROUND_Y },
    { x: 410, y: GROUND_Y },
    { x: 440, y: deckY },
    { x: 520, y: deckY },
    { x: 550, y: GROUND_Y },
    { x: 720, y: GROUND_Y },
  ];
  return corridor.fromPatchId === patches[0].id ? points : points.reverse();
}
