import { getIntensityTextFromIntensity } from "./getIntensityTextFromIntensity";
import { getKernelCells } from "./getKernelCells";
import type { Input } from "./KernelDensitySpread.schema";

/** The cell whose value is followed, before and after the radius changes. */
export type MarkedCell = {
  index: number;
  x: number;
  y: number;
  initial: number;
  final: number;
};

/** Between the first two points of the default input, on a grid of ten. */
const USUAL_CENTER = { x: 45, y: 45 } as const;
/** The share of the scale from which two colors can be told apart. */
const VISIBLE_SHARE = 0.05;
/** The usual cell is taken when it changes at least this much of the most. */
const USUAL_SHARE = 0.5;
/** A smaller lead over a cell further up is rounding. */
const ROUNDING = 1e-9;

/**
 * The cell that shows best what the radius does. It is the usual one, or the
 * first of those that change most when the usual one hardly changes. There is
 * none when no cell changes its color or its written value.
 */
export function getMarkedCellFromInput(input: Input): MarkedCell | undefined {
  const [before, after] = [input.radii.initial, input.radii.final].map(
    (radius) => {
      return getKernelCells({ input, radius });
    },
  );
  const cells = before.map(({ x, y, intensity: initial }, index) => {
    return { index, x, y, initial, final: after[index].intensity };
  });
  const getChange = ({ initial, final }: MarkedCell): number => {
    return Math.abs(final - initial);
  };
  const most = cells.reduce((best, cell) => {
    return getChange(cell) > getChange(best) + ROUNDING ? cell : best;
  });
  const usual = cells.find(({ x, y }) => {
    return x === USUAL_CENTER.x && y === USUAL_CENTER.y;
  });
  const isUsual =
    usual !== undefined && getChange(usual) >= getChange(most) * USUAL_SHARE;
  const marked = isUsual ? usual : most;
  const isVisible =
    getChange(marked) >= input.legendMaximum * VISIBLE_SHARE &&
    getIntensityTextFromIntensity(marked.initial) !==
      getIntensityTextFromIntensity(marked.final);
  return isVisible ? marked : undefined;
}
