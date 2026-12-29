import { CargoLabel } from "./CargoLabel";
import { useCargoLabelSlots } from "./useCargoLabelSlots";
import type { CargoLabelRoom } from "./cargoLabel.types";
import type { ReactNode } from "react";

type Props = { text: string };

/**
 * The columns over the person, from the narrowest one. They end at the edge
 * of the picture, so a narrower one has its middle closer to the person.
 */
const COLUMNS = {
  narrow: { x: 908, width: 80 },
  usual: { x: 900, width: 96 },
  /** For a long word, which is painted narrower than Classic counts it. */
  wide: { x: 900, width: 116 },
};

/**
 * Who receives the load, right over the person who does. Long words take more
 * lines there, because next to the person they would name the last carrier. A
 * word that is wider than every column is broken.
 */
export function ReceivingLabel({ text }: Readonly<Props>): ReactNode {
  const { narrow, usual, wide } = COLUMNS;
  const places = [narrow, usual, wide, usual].map((column) => {
    const room: CargoLabelRoom = {
      ...column,
      slotId: "receivingLabel",
      fieldPath: ["receivingLabel"],
      text,
      anchor: "middle",
      maxLines: 8,
      top: 112,
      bottom: 289,
      side: "bottom",
    };
    return [room];
  });
  const [slot] = useCargoLabelSlots({
    size: { step: "xs", usual: 14 },
    places,
    canTighten: true,
  });
  return <CargoLabel slot={slot} />;
}
