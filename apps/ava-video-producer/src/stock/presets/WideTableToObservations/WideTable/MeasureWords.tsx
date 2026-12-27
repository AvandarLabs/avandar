import { RoomLabel } from "../../../primitives/RoomyLabel/RoomLabel";
import { UNIT_GAP } from "../observationLayout/observationLayout.constants";
import { getWideRooms, getWordsRoom } from "../wideRoomHelpers";
import type { ObservationLayout } from "../observationLayout/observationLayout.types";
import type { Input } from "../WideTableToObservations.schema";
import type { ReactNode } from "react";

type Props = {
  measure: Input["measures"][number];
  measureIndex: number;
  layout: ObservationLayout;
};

/** The name of a measure over its column, with its unit under it. */
export function MeasureWords({
  measure: { label, unit },
  measureIndex,
  layout,
}: Readonly<Props>): ReactNode {
  const { type, table } = layout;
  const cell = { subjectIndex: 0, measureIndex };
  const { head } = getWideRooms({ layout, cell });
  const words = getWordsRoom({ room: head, layout });
  const slotId = `source.measures.${measureIndex}`;
  return (
    <g>
      <RoomLabel
        text={label}
        room={{ ...words, bottom: table.unitTop - UNIT_GAP / 2 }}
        fontSize={type.data}
        fit={{
          slotId: `${slotId}.label`,
          fieldPath: ["measures", measureIndex, "label"],
        }}
        card="elevated"
      />
      <RoomLabel
        text={unit}
        room={{ ...words, top: table.unitTop }}
        fontSize={type.side}
        fit={{
          slotId: `${slotId}.unit`,
          fieldPath: ["measures", measureIndex, "unit"],
        }}
        card="elevated"
      />
    </g>
  );
}
