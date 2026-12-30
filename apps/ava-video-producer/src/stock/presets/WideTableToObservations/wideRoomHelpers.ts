import {
  CARD_PAD,
  getSidePad,
} from "./observationLayout/observationLayout.constants";
import type { MeasuredCell } from "./measuredCellHelpers";
import type {
  ObservationLayout,
  Room,
} from "./observationLayout/observationLayout.types";

/** The room for words on a card. */
export function getWordsRoom({
  room: { x, width, top, bottom },
  layout,
}: Readonly<{ room: Room; layout: ObservationLayout }>): Room {
  const sidePad = getSidePad(layout.type.data);
  return {
    x: x + sidePad,
    width: width - 2 * sidePad,
    top: top + CARD_PAD - 2,
    bottom: bottom - CARD_PAD + 2,
  };
}

/** The cards of the wide table that belong to one cell. */
export type WideRooms = {
  /** The card of its subject, at the left of its row. */
  name: Room;
  /** The card of its measure, over its column. */
  head: Room;
  cell: Room;
};

/** Where a cell of the wide table stands, with its subject and its measure. */
export function getWideRooms({
  layout: { table },
  cell: { subjectIndex, measureIndex },
}: Readonly<{
  layout: ObservationLayout;
  cell: Pick<MeasuredCell, "subjectIndex" | "measureIndex">;
}>): WideRooms {
  const { columns, head, rowHeight } = table;
  const [nameColumn, ...measureColumns] = columns;
  const top = head.bottom + subjectIndex * rowHeight;
  const row = { top, bottom: top + rowHeight };
  const column = measureColumns[measureIndex];
  return {
    name: { ...nameColumn, ...row },
    head: { ...column, ...head },
    cell: { ...column, ...row },
  };
}
