import { PLOT } from "./networkPlaces.constants";

/** The place of a stop on the stage. */
export function getNetworkPointFromNode({
  x,
  y,
}: Readonly<{ x: number; y: number }>): { x: number; y: number } {
  return { x: PLOT.x + x * PLOT.across, y: PLOT.y + y * PLOT.down };
}
