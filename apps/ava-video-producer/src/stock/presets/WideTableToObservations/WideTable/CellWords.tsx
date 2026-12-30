import { PlaceNumber } from "../PlaceNumber";
import { ValueWords } from "../ValueWords";
import { getWideRooms, getWordsRoom } from "../wideRoomHelpers";
import type { MeasuredCell } from "../measuredCellHelpers";
import type { ObservationLayout } from "../observationLayout/observationLayout.types";
import type { Input } from "../WideTableToObservations.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  cell: MeasuredCell;
  layout: ObservationLayout;
  accent: string;
};

/** The value of a cell, and its place number in the corner. */
export function CellWords({
  input,
  frame,
  cell,
  layout,
  accent,
}: Readonly<Props>): ReactNode {
  const room = getWideRooms({ layout, cell }).cell;
  const isLeftOut = cell.isOmitted && frame >= cell.turn.from;
  const card = isLeftOut ? undefined : "surface";
  return (
    <>
      <ValueWords
        place="source"
        room={getWordsRoom({ room, layout })}
        {...{ cell, layout, accent, card }}
      />
      {input.showSourceGuides ? (
        <PlaceNumber place="source" {...{ room, cell, layout, card }} />
      ) : undefined}
    </>
  );
}
