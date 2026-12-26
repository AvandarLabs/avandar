import { MATERIAL_WORDS } from "./materialWords.constants";

const NUM_COLUMNS = 3;
/** Fewer rows than this share the room of this many. */
const LEAST_ROWS = 2.5;
/** The capitals of the next row need this much of the room of a row. */
const ROW_GAP = 11;

function _getNumRows(numItems: number): number {
  return Math.ceil(numItems / NUM_COLUMNS);
}

function _getRowHeight(numItems: number): number {
  const numRows = Math.max(LEAST_ROWS, _getNumRows(numItems));
  return MATERIAL_WORDS.legend.height / numRows;
}

/** Where the name of one part stands, and where its room ends. */
export function getLegendPlace({
  index,
  numItems,
}: Readonly<{ index: number; numItems: number }>): {
  x: number;
  y: number;
  bottom: number;
} {
  const { left, legend } = MATERIAL_WORDS;
  const rowHeight = _getRowHeight(numItems);
  const y = legend.y + Math.floor(index / NUM_COLUMNS) * rowHeight;
  return {
    x: left + (index % NUM_COLUMNS) * legend.step,
    y,
    bottom: y + rowHeight - ROW_GAP,
  };
}

/** The baseline of the balance, right below the names of all parts. */
export function getEquationY(numItems: number): number {
  const { equation, legend } = MATERIAL_WORDS;
  return (
    legend.y + _getNumRows(numItems) * _getRowHeight(numItems) + equation.step
  );
}
