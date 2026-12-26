import { RoomLabel } from "../../primitives/RoomyLabel/RoomLabel";
import { MissingBox } from "./MissingBox";
import { BOX_PAD } from "./observationLayout/observationLayout.constants";
import type { MeasuredCell } from "./measuredCellHelpers";
import type {
  ObservationLayout,
  Room,
} from "./observationLayout/observationLayout.types";
import type { ReactNode } from "react";

type Props = {
  cell: MeasuredCell;
  /** Whether it stands in the wide table or in its row. */
  place: "source" | "row";
  room: Room;
  layout: ObservationLayout;
  accent: string;
  /** The card it stands on, or none when that card is hollow. */
  card?: "surface";
};

/** A measured value, or the word for a missing one in its dashed box. */
export function ValueWords({
  cell: { key, value, text, fieldPath, subjectIndex, measureIndex },
  place,
  room,
  layout,
  accent,
  card,
}: Readonly<Props>): ReactNode {
  const isMissing = value === undefined;
  const mark =
    place === "source"
      ? { "data-missing-cell": key }
      : { "data-missing-value": key };
  const inset = isMissing ? BOX_PAD : 0;
  return (
    <>
      {isMissing ? (
        <MissingBox
          {...mark}
          {...{ room, layout, accent }}
          on={card ?? "ground"}
        />
      ) : undefined}
      <RoomLabel
        text={text}
        room={{ ...room, x: room.x + inset, width: room.width - inset }}
        fontSize={layout.type.data}
        fit={{
          slotId: `${place}.values.${subjectIndex}.${measureIndex}`,
          fieldPath,
        }}
        card={card}
      />
    </>
  );
}
