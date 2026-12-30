import { RoomLabel } from "../../primitives/RoomyLabel/RoomLabel";
import { CARD_PAD } from "./observationLayout/observationLayout.constants";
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
  /** The card in whose corner it stands. */
  room: Room;
  layout: ObservationLayout;
  card?: "surface";
};

/**
 * The small number in the corner of a cell and of the row it became: the
 * place of its subject, then the place of its measure.
 */
export function PlaceNumber({
  cell: { key, place: text, subjectIndex, measureIndex },
  place,
  room: { x, width, top },
  layout: { placeWidth, type },
  card,
}: Readonly<Props>): ReactNode {
  const mark =
    place === "source" ? { "data-place": key } : { "data-row-place": key };
  return (
    <g {...mark}>
      <RoomLabel
        text={text}
        room={{
          x: x + width - placeWidth,
          width: placeWidth,
          top: top + CARD_PAD,
          bottom: top + CARD_PAD + type.place,
        }}
        fontSize={type.place}
        fit={{
          slotId: `${place}.places.${subjectIndex}.${measureIndex}`,
          fieldPath: ["showSourceGuides"],
        }}
        card={card}
      />
    </g>
  );
}
