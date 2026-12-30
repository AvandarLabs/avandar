import { getMapBoxFromRect, type Box } from "./getMapBoxFromRect";
import type { Input } from "./ParcelSetbackInset.schema";

/** A plot with its place on the map and what is left of it. */
export type Plot = {
  id: string;
  label: string;
  /** Its own size, in units of the input. */
  size: { width: number; height: number };
  /** The size of what is left, in units of the input. */
  rest: { width: number; height: number };
  /** Whether nothing is left. */
  isEmpty: boolean;
  /** Its place on the canvas. */
  box: Box;
};

/** Digits that a difference of two authored numbers really has. */
const NUM_DIGITS = 12;

/** One side less the distance at both of its ends, and never below zero. */
function _getRestFromSide({
  side,
  setback,
}: Readonly<{ side: number; setback: number }>): number {
  return Number(Math.max(0, side - 2 * setback).toPrecision(NUM_DIGITS));
}

/** All plots in the order of the input. */
export function getPlotsFromInput({
  parcels,
  setback,
}: Readonly<Pick<Input, "parcels" | "setback">>): Plot[] {
  return parcels.map(({ id, label, x, y, width, height }) => {
    const rest = {
      width: _getRestFromSide({ side: width, setback }),
      height: _getRestFromSide({ side: height, setback }),
    };
    return {
      id,
      label,
      size: { width, height },
      rest,
      isEmpty: rest.width === 0 || rest.height === 0,
      box: getMapBoxFromRect({ x, y, width, height }),
    };
  });
}
