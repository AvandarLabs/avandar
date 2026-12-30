import { CARRIER_REACH } from "../cargoStage.constants";
import { CargoLabel } from "./CargoLabel";
import { useCargoLabelSlots } from "./useCargoLabelSlots";
import type { Input } from "../AidCargoModeHandoff.schema";
import type { CargoLabelRoom } from "./cargoLabel.types";
import type { ReactNode } from "react";

type Props = {
  carriers: Input["carriers"];
  /** The middle of each carrier's deck. */
  xs: readonly number[];
  bottom: number;
};

/** What each carrier is or where it stands, right under it. */
export function HandoffLabels({
  carriers,
  xs,
  bottom,
}: Readonly<Props>): ReactNode {
  const rooms = carriers.map((carrier, index): CargoLabelRoom => {
    const { left, right } = CARRIER_REACH[carrier.mode];
    return {
      slotId: `carriers.${index}.handoffLabel`,
      fieldPath: ["carriers", index, "handoffLabel"],
      text: carrier.handoffLabel,
      x: xs[index] + (right - left) / 2,
      anchor: "middle",
      width: 250,
      maxLines: 3,
      top: 403,
      bottom,
    };
  });
  const slots = useCargoLabelSlots({
    size: { step: "xs", usual: 14 },
    places: [rooms],
  });
  return slots.map((slot) => {
    return <CargoLabel key={slot.slotId} slot={slot} />;
  });
}
