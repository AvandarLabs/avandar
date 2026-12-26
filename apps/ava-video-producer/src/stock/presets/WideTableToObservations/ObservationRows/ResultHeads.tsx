import { RoomLabel } from "../../../primitives/RoomyLabel/RoomLabel";
import { TableCard } from "../TableCard";
import { getWordsRoom } from "../wideRoomHelpers";
import { headingMessages } from "../WideTableToObservations.controls";
import type { ObservationLayout } from "../observationLayout/observationLayout.types";
import type { ReactNode } from "react";

type Props = { layout: ObservationLayout; accent: string };

/** The four heads of the result, each over the column that shares it. */
export function ResultHeads({ layout, accent }: Readonly<Props>): ReactNode {
  const { columns, head } = layout.result;
  return (
    <g data-result-heads="">
      {Object.entries(headingMessages).map(([key, { message }], index) => {
        const column = columns[index];
        // The place numbers of the rows have no head of their own.
        const free = index === columns.length - 1 ? layout.placeWidth : 0;
        const room = { ...column, ...head };
        return (
          <g key={key} data-result-head={key}>
            <TableCard
              room={{ ...room, width: room.width + free }}
              tone="elevated"
              accent={accent}
            />
            <RoomLabel
              text={message}
              room={getWordsRoom({ room, layout })}
              fontSize={layout.type.side}
              fit={{ slotId: `heading.${key}`, fieldPath: ["measures"] }}
              card="elevated"
            />
          </g>
        );
      })}
    </g>
  );
}
