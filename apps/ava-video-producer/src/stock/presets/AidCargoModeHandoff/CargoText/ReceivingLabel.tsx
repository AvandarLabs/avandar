import { CargoLabel } from "./CargoLabel";
import { useCargoLabelSlots } from "./useCargoLabelSlots";
import type { CargoLabelRoom } from "./cargoLabel.types";
import type { ReactNode } from "react";

type Props = { text: string };

/** Who receives the load, right over the person who does. */
export function ReceivingLabel({ text }: Readonly<Props>): ReactNode {
  const over: CargoLabelRoom = {
    slotId: "receivingLabel",
    fieldPath: ["receivingLabel"],
    text,
    x: 892,
    anchor: "middle",
    width: 104,
    maxLines: 3,
    top: 112,
    bottom: 289,
    side: "bottom",
  };
  // Long words also need the room over the last carrier, and end higher.
  const aside: CargoLabelRoom = {
    ...over,
    x: 944,
    anchor: "end",
    width: 280,
    bottom: 274,
  };
  const [slot] = useCargoLabelSlots({
    size: { step: "xs", usual: 14 },
    places: [[over], [aside]],
  });
  return <CargoLabel slot={slot} />;
}
