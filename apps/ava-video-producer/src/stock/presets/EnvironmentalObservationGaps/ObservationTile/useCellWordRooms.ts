import { useLabelStacks } from "../../../primitives/useLabelStacks/useLabelStacks";
import type { LabelStackRoom } from "../../../primitives/useLabelStacks/getLabelStackRooms/getLabelStackRooms";
import type { ObservationLayoutCell } from "../makeObservationLayoutFromInput";

const INSET = 10;
const FIRST_LINE = 14;
/** The band at the bottom of a cell that is kept for its rings. */
const RING_BAND = 20.5;

/** The name and the reading of every cell, with or without its unit. */
function _getStacks({
  cells,
  unit,
}: Readonly<{ cells: readonly ObservationLayoutCell[]; unit: string }>) {
  return cells.map(({ label, value, y, width, height }) => {
    const reading = value === null ? "?" : `${value} ${unit}`.trim();
    return {
      rows: [[label], [reading]],
      width: width - 2 * INSET,
      y: y + FIRST_LINE,
      bottom: y + height - RING_BAND,
    };
  });
}

/**
 * The words of every cell over the band for its rings. A small cell with long
 * words leaves the unit to the header, where it stands as well.
 */
export function useCellWordRooms({
  cells,
  unit,
}: Readonly<{
  cells: readonly ObservationLayoutCell[];
  unit: string;
}>): Array<
  Array<{
    text: string;
    room: LabelStackRoom & Pick<ObservationLayoutCell, "x">;
  }>
> {
  const full = _getStacks({ cells, unit });
  const short = _getStacks({ cells, unit: "" });
  const fullRooms = useLabelStacks(full);
  const shortRooms = useLabelStacks(short);
  const isRoomy = fullRooms.every(([, reading], index) => {
    return reading.bottom <= full[index].bottom + 1e-6;
  });
  const [stacks, rooms] = isRoomy ? [full, fullRooms] : [short, shortRooms];
  return stacks.map(({ rows }, index) => {
    return rows.map(([text], row) => {
      return {
        text,
        room: { ...rooms[index][row], x: cells[index].x + INSET },
      };
    });
  });
}
