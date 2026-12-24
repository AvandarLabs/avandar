import { prop } from "@avandar/utils";
import { FILL_CUE, FILL_LENGTH, GRID_COLUMNS } from "./DotMatrix.constants";
import { getCohortFillOrder } from "./getCohortFillOrder";
import type { DotMatrixInput } from "../../presets/DotMatrix/DotMatrix.schema";

const GRID_ORIGIN = { x: 78, y: 222 } as const;
const COLUMN_SPACING = 30;
const ROW_SPACING = 48;

/** One example of the cohort. */
export type CohortDot = Readonly<{
  x: number;
  y: number;
  /** Frame a selected dot fills on. Unselected dots never fill. */
  fillsAt: number | undefined;
}>;

/** The cohort of an input on its grid, with the frames its dots fill on. */
export type Cohort = Readonly<{
  selectedTotal: number;
  cohortTotal: number;
  dots: readonly CohortDot[];
}>;

function _getTotal(groups: DotMatrixInput["groups"]): number {
  return groups.reduce((total, group) => {
    return total + group.value;
  }, 0);
}

/**
 * Lays out the cohort of `DotMatrix`. Selected dots fill one after another over
 * a fixed stretch of frames, spread over the grid in a fixed order.
 */
export function getCohortGeometryFromInput(
  input: Readonly<DotMatrixInput>,
): Cohort {
  const selectedTotal = _getTotal(input.groups.filter(prop("selected")));
  const cohortTotal = _getTotal(input.groups);
  const filling = getCohortFillOrder(cohortTotal).slice(0, selectedTotal);
  const dots = Array.from({ length: cohortTotal }, (_, index) => {
    const rank = filling.indexOf(index);
    return {
      x: GRID_ORIGIN.x + (index % GRID_COLUMNS) * COLUMN_SPACING,
      y: GRID_ORIGIN.y + Math.floor(index / GRID_COLUMNS) * ROW_SPACING,
      fillsAt:
        rank < 0 ? undefined : FILL_CUE + (rank * FILL_LENGTH) / selectedTotal,
    };
  });
  return { selectedTotal, cohortTotal, dots };
}

/**
 * Whether a dot is filled on a frame. The dots and the count both ask this, so
 * the number is always the number of filled dots.
 */
export function isDotFilled({
  dot,
  frame,
}: Readonly<{ dot: CohortDot; frame: number }>): boolean {
  return dot.fillsAt !== undefined && frame >= dot.fillsAt;
}
