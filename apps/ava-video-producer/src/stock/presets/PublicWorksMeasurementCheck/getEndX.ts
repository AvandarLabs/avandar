import { ZERO_X, UNIT_WIDTH } from "./measurementLayout.constants";

/** Where a length ends on the stage. */
export function getEndX(length: number): number {
  return ZERO_X + UNIT_WIDTH * length;
}
