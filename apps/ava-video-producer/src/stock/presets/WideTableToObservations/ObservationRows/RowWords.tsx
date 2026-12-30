import { RoomLabel } from "../../../primitives/RoomyLabel/RoomLabel";
import { PlaceNumber } from "../PlaceNumber";
import { ValueWords } from "../ValueWords";
import { getWordsRoom } from "../wideRoomHelpers";
import type { MeasuredCell } from "../measuredCellHelpers";
import type {
  ObservationLayout,
  Room,
} from "../observationLayout/observationLayout.types";
import type { Input } from "../WideTableToObservations.schema";
import type { ComponentProps, ReactNode } from "react";

type RoomLabelProps = ComponentProps<typeof RoomLabel>;

type Props = {
  input: Input;
  cell: MeasuredCell;
  layout: ObservationLayout;
  accent: string;
  /** The card of the row. */
  room: Room;
};

/** The labels of a row that are words, each in the room of its column. */
function _getRowLabels({
  input: { subjects, measures },
  cell: { subjectIndex, measureIndex },
  layout,
  rooms: [subjectRoom, measureRoom, , unitRoom],
}: Readonly<
  Pick<Props, "input" | "cell" | "layout"> & { rooms: readonly Room[] }
>): Record<"subject" | "measure" | "unit", RoomLabelProps> {
  const { label: subject } = subjects[subjectIndex];
  const { label: measure, unit } = measures[measureIndex];
  const slotId = `rows.${subjectIndex}.${measureIndex}`;
  const look = { fontSize: layout.type.data, card: "surface" as const };
  const measurePath = ["measures", measureIndex];
  return {
    subject: {
      ...{ ...look, text: subject, room: subjectRoom },
      fit: {
        slotId: `${slotId}.subject`,
        fieldPath: ["subjects", subjectIndex, "label"],
      },
    },
    measure: {
      ...{ ...look, text: measure, room: measureRoom },
      fit: {
        slotId: `${slotId}.measure`,
        fieldPath: [...measurePath, "label"],
      },
    },
    unit: {
      ...{ ...look, text: unit, room: unitRoom },
      fit: { slotId: `${slotId}.unit`, fieldPath: [...measurePath, "unit"] },
    },
  };
}

/** What a row says: its subject, its measure, its value and its unit. */
export function RowWords({
  input,
  cell,
  layout,
  accent,
  room,
}: Readonly<Props>): ReactNode {
  const rooms = layout.result.columns.map((column) => {
    return getWordsRoom({ room: { ...room, ...column }, layout });
  });
  const labels = _getRowLabels({ input, cell, layout, rooms });
  return (
    <>
      <RoomLabel {...labels.subject} />
      <RoomLabel {...labels.measure} />
      <ValueWords
        place="row"
        room={rooms[2]}
        card="surface"
        {...{ cell, layout, accent }}
      />
      <RoomLabel {...labels.unit} />
      {input.showSourceGuides ? (
        <PlaceNumber place="row" card="surface" {...{ cell, layout, room }} />
      ) : undefined}
    </>
  );
}
