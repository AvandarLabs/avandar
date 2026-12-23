import { HILL } from "./sedimentScene.constants";

/** How far the hill drops for each unit to the right. */
export const HILL_GRADIENT =
  (HILL.toe.y - HILL.crest.y) / (HILL.toe.x - HILL.crest.x);

/** How much more a line along the slope inks straight up than across. */
export const HILL_SLANT = Math.hypot(1, HILL_GRADIENT);

/**
 * Height of the hill's edge at one spot. Everything that stands or moves on
 * the hill is placed from it, for example the steward's feet or the load.
 */
export function getHillYFromX(x: number): number {
  return Math.min(
    HILL.toe.y,
    HILL.crest.y + (x - HILL.crest.x) * HILL_GRADIENT,
  );
}
