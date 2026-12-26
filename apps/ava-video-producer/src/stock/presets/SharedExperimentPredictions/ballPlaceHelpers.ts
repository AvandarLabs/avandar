import { Motion } from "../../../motion";
import { EXPERIMENT_PLACES } from "./experimentPlaces.constants";

const { ballRadius, ramp, ruler } = EXPERIMENT_PLACES;
const SLOPE = Math.atan2(ruler.y - ramp.y, ruler.x - ramp.x);
/** How far up the ramp the ball is parked, as a share of the ramp. */
const PARKED = 0.86;

/**
 * Where the ramp meets the ruler. A ball that touches both rests a little
 * after that corner, so the corner is as much before zero.
 */
export function getRampFootX(lineWidth: number): number {
  return ruler.x - (ballRadius + lineWidth / 2) * Math.tan(SLOPE / 2);
}

/** The middle of the ball, which always touches the line it rolls on. */
export function getBallPlace({
  descent,
  lineWidth,
  rolledX,
}: Readonly<{
  /** How far down the ramp it is, from 0 to 1. */
  descent: number;
  lineWidth: number;
  /** Where it is on the ruler once it is down. */
  rolledX: number;
}>): { x: number; y: number } {
  const height = ballRadius + lineWidth / 2;
  const rest = { x: ruler.x, y: ruler.y - height };
  if (descent === 1) {
    return { x: rolledX, y: rest.y };
  }
  // The way along the ramp starts and ends in the same slope as the ramp.
  const along = PARKED * (ruler.x - ramp.x);
  return {
    x: Motion.mix({ t: descent, from: rest.x - along, to: rest.x }),
    y: Motion.mix({
      t: descent,
      from: rest.y - along * Math.tan(SLOPE),
      to: rest.y,
    }),
  };
}
