import { TableCard } from "../TableCard";
import { getWideRooms } from "../wideRoomHelpers";
import type { MeasuredCell } from "../measuredCellHelpers";
import type { ObservationLayout } from "../observationLayout/observationLayout.types";
import type { Input } from "../WideTableToObservations.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  cells: readonly MeasuredCell[];
  layout: ObservationLayout;
  accent: string;
};

/** The cards of the names: a head for each measure, one beside each row. */
function _getNameCards({
  input: { subjects, measures },
  layout,
  accent,
}: Readonly<Pick<Props, "input" | "layout" | "accent">>): ReactNode[] {
  const heads = measures.map((_measure, measureIndex) => {
    const cell = { subjectIndex: 0, measureIndex };
    return {
      mark: { "data-measure-head": String(measureIndex) },
      room: getWideRooms({ layout, cell }).head,
    };
  });
  const names = subjects.map((_subject, subjectIndex) => {
    const cell = { subjectIndex, measureIndex: 0 };
    return {
      mark: { "data-subject-name": String(subjectIndex) },
      room: getWideRooms({ layout, cell }).name,
    };
  });
  return [...heads, ...names].map(({ mark, room }) => {
    return (
      <TableCard
        key={JSON.stringify(mark)}
        {...mark}
        room={room}
        tone="elevated"
        accent={accent}
      />
    );
  });
}

/** The cards of the wide table. A left out cell is hollow from its turn on. */
export function WideCards({
  input,
  frame,
  cells,
  layout,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {_getNameCards({ input, layout, accent })}
      {cells.map((cell) => {
        const isLeftOut = cell.isOmitted && frame >= cell.turn.from;
        return (
          <TableCard
            key={cell.key}
            data-source-cell={cell.key}
            room={getWideRooms({ layout, cell }).cell}
            tone={isLeftOut ? "empty" : "surface"}
            accent={accent}
          />
        );
      })}
    </>
  );
}
