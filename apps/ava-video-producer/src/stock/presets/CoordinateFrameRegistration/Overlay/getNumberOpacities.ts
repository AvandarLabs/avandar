import { GRID } from "../registrationPlaces.constants";
import {
  hasNamedEdges,
  isInGrid,
  type OverlayTick,
} from "./overlayAxisHelpers";

/** The least space between two numbers. */
const SPACE = 4;
/** The way on which a number fades before the edge takes its line. */
const FADE = 8;
/** How many lines share a number, if not each one has room for its own. */
const RHYTHMS = [1, 2, 5] as const;

/** How far a place is from the closest edge of the grid, on the stage. */
function _getWayToEdge(at: number): number {
  return Math.min(at, GRID.most - at) * GRID.unit;
}

/** The lines that have a number, so that no two numbers can touch. */
function _getNumberedTicks({
  ticks,
  sizes,
}: Readonly<{
  ticks: readonly OverlayTick[];
  sizes: readonly number[];
}>): readonly OverlayTick[] {
  const rhythm = RHYTHMS.find((every) => {
    return ticks.every((tick, index) => {
      const neighbor = ticks[index + every];
      if (index % every !== 0 || !neighbor) {
        return true;
      }
      // They start as far apart as their values, and rest at their places.
      const apart = Math.min(
        neighbor.value - tick.value,
        neighbor.rest - tick.rest,
      );
      const need = (sizes[index] + sizes[index + every]) / 2 + SPACE;
      return apart * GRID.unit >= need;
    });
  });
  return ticks.filter((_tick, index) => {
    return index % (rhythm ?? RHYTHMS[RHYTHMS.length - 1]) === 0;
  });
}

/**
 * How much of each line's number is there, from 0 to 1. A number goes with
 * its line and is gone when the line reaches the edge that cuts it. Where the
 * edges have numbers of their own, it keeps clear of those.
 */
export function getNumberOpacities({
  ticks,
  sizes,
  edgeSize,
}: Readonly<{
  ticks: readonly OverlayTick[];
  /** The room each number takes along its axis. */
  sizes: readonly number[];
  /** The same for the numbers of the edges. */
  edgeSize: number;
}>): number[] {
  const numbered = _getNumberedTicks({ ticks, sizes });
  const areEdgesNamed = hasNamedEdges(ticks);
  return ticks.map((tick, index) => {
    const { at, rest } = tick;
    if (!numbered.includes(tick) || !isInGrid(at)) {
      return 0;
    }
    const clearance = areEdgesNamed ? (sizes[index] + edgeSize) / 2 + SPACE : 0;
    const isStaying = isInGrid(rest);
    if (!areEdgesNamed && isStaying) {
      return 1;
    }
    if (isStaying && _getWayToEdge(rest) < clearance + FADE) {
      return 0;
    }
    const share = (_getWayToEdge(at) - clearance) / FADE;
    return Math.min(1, Math.max(0, share));
  });
}
