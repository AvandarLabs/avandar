import { GRID_COLUMNS } from "./DotMatrix.constants";

type Cell = Readonly<{ index: number; column: number; row: number }>;
/** A cell, and how far it is from everything already placed. */
type Candidate = Readonly<{ cell: Cell; distance: number }>;

function _getSquaredDistance(
  options: Readonly<{ cell: Cell; from: Pick<Cell, "column" | "row"> }>,
): number {
  const { cell, from } = options;
  return (cell.column - from.column) ** 2 + (cell.row - from.row) ** 2;
}

/** The first of the best, as cells are read row by row. */
function _getFarthest(candidates: readonly Candidate[]): Cell {
  return candidates.reduce((best, candidate) => {
    return candidate.distance > best.distance ? candidate : best;
  }).cell;
}

/** The dots placed so far, and every dot that could be next. */
type Placement = Readonly<{
  order: readonly number[];
  candidates: readonly Candidate[];
}>;

function _placeCell({
  placement,
  cell: placed,
}: Readonly<{ placement: Placement; cell: Cell }>): Placement {
  return {
    order: [...placement.order, placed.index],
    candidates: placement.candidates
      .filter(({ cell }) => {
        return cell.index !== placed.index;
      })
      .map(({ cell, distance }) => {
        const reach = _getSquaredDistance({ cell, from: placed });
        return { cell, distance: Math.min(distance, reach) };
      }),
  };
}

/**
 * The order in which the dots of a cohort may fill, as dot indices. It starts
 * nearest the middle of the occupied grid, and every next dot is the farthest
 * from all before it, so any share of it is spread over the whole cohort.
 *
 * It depends on the size of the cohort alone. Reordering the groups never moves
 * a filled dot, and the order says nothing about how anyone was selected.
 */
export function getCohortFillOrder(cohortTotal: number): readonly number[] {
  const cells = Array.from({ length: cohortTotal }, (_, index) => {
    return {
      index,
      column: index % GRID_COLUMNS,
      row: Math.floor(index / GRID_COLUMNS),
    };
  });
  const middle = {
    column: (Math.min(cohortTotal, GRID_COLUMNS) - 1) / 2,
    row: Math.floor((cohortTotal - 1) / GRID_COLUMNS) / 2,
  };
  const nearestMiddle = _getFarthest(
    cells.map((cell) => {
      return { cell, distance: -_getSquaredDistance({ cell, from: middle }) };
    }),
  );
  const start = _placeCell({
    placement: {
      order: [],
      candidates: cells.map((cell) => {
        return { cell, distance: Infinity };
      }),
    },
    cell: nearestMiddle,
  });
  return cells.slice(1).reduce<Placement>((placement) => {
    const cell = _getFarthest(placement.candidates);
    return _placeCell({ placement, cell });
  }, start).order;
}
