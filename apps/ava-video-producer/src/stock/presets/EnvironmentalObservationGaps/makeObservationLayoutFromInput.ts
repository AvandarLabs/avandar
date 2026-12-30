import { prop, propEq } from "@avandar/utils";
import { OBSERVATION_CUES } from "./observationCues.constants";
import type { Input } from "./EnvironmentalObservationGaps.schema";

/** One cell of the map and its place on the stage. */
export type ObservationLayoutCell = Input["cells"][number] & {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** One visit: what was measured, where, and the frame it is known on. */
export type ObservationContact = Input["fieldChecks"][number] & {
  /** The place of the check in the input. */
  index: number;
  /** The frame on which the tool is on the place. */
  frame: number;
  cell: ObservationLayoutCell;
  /** The center of the ring that is left on the map. */
  x: number;
  y: number;
  radius: number;
  /** How large the sampler and the ring are drawn. */
  scale: number;
};

/** The map, whatever cells it has. */
export const OBSERVATION_MAP = {
  /** Its left edge. */
  x: 270,
  /** Its upper edge. */
  y: 105,
  /** All columns together. */
  width: 650,
  /** All rows together. */
  height: 300,
} as const;

/** A cell from this height on has room for a larger sampler and ring. */
const TALL_CELL = 140;
const RADIUS = 7.5;
/** The space between a ring and the edge of its cell. */
const RING_INSET = 4;
/** Where the last ring of a cell stands, and how far apart its rings are. */
const FIRST_RING = 55;
const RING_STEP = 36;

function _getCellsFromInput({
  cells,
}: Readonly<Input>): ObservationLayoutCell[] {
  const [rows, columns] = [cells.map(prop("row")), cells.map(prop("column"))];
  const [firstRow, firstColumn] = [Math.min(...rows), Math.min(...columns)];
  const { x, y, ...map } = OBSERVATION_MAP;
  const width = map.width / (Math.max(...columns) - firstColumn + 1);
  const height = map.height / (Math.max(...rows) - firstRow + 1);
  return cells.map((cell) => {
    return {
      ...cell,
      x: x + (cell.column - firstColumn) * width,
      y: y + (cell.row - firstRow) * height,
      width,
      height,
    };
  });
}

/**
 * The cells of the map, and the visits in the order they are made: row by row,
 * and in each row from right to left, so that the sampler never walks over a
 * ring.
 */
export function makeObservationLayoutFromInput(input: Readonly<Input>): {
  cells: ObservationLayoutCell[];
  contacts: ObservationContact[];
} {
  const cells = _getCellsFromInput(input);
  const contacts = input.fieldChecks
    .map((check, index) => {
      const cell = cells.find(propEq("id", check.cellId))!;
      const numRingsAfter = input.fieldChecks
        .slice(index + 1)
        .filter(propEq("cellId", check.cellId)).length;
      const scale = cell.height >= TALL_CELL ? 1.5 : 1;
      const radius = RADIUS * scale;
      return {
        ...check,
        ...{ index, cell, scale, radius },
        x: cell.x + FIRST_RING + numRingsAfter * RING_STEP,
        y: cell.y + cell.height - radius - RING_INSET,
      };
    })
    .sort((first, second) => {
      return first.y - second.y || second.x - first.x;
    })
    .map((check, visit): ObservationContact => {
      const { contact, visitStep } = OBSERVATION_CUES;
      return { ...check, frame: contact + visit * visitStep };
    });
  return { cells, contacts };
}
