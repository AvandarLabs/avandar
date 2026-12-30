import { PlacedLabel } from "../../primitives/RoomyLabel/PlacedLabel";
import { useFittingType } from "../../primitives/RoomyLabel/useFittingType";
import { getByteLabelFromBytes } from "./getByteLabelFromBytes";
import { SCALE } from "./volumePlaceHelpers";
import type { Input } from "./EqualCountUnequalVolume.schema";
import type { ReactNode } from "react";

/** The zero and the maximum of the scale, at its two ends. */
export function ScaleNumbers({
  measure: { displayUnit, scaleMaximumBytes },
}: Readonly<{ measure: Input["measure"] }>): ReactNode {
  const room = {
    y: SCALE.numbersY,
    bottom: SCALE.y - 5,
    width: SCALE.width / 2 - 10,
    maxLines: 1,
  };
  const zero = { ...room, text: `0 ${displayUnit}` };
  const maximum = {
    ...room,
    text: getByteLabelFromBytes({ bytes: scaleMaximumBytes, displayUnit }),
  };
  const type = useFittingType({ step: "3xs", rooms: [zero, maximum] });
  return (
    <g>
      <PlacedLabel
        {...{ ...zero, x: SCALE.x, type }}
        fit={{ slotId: "scale.zero", fieldPath: ["measure", "displayUnit"] }}
      />
      <PlacedLabel
        {...{ ...maximum, x: SCALE.x + SCALE.width, type }}
        anchor="end"
        fit={{
          slotId: "scale.maximum",
          fieldPath: ["measure", "scaleMaximumBytes"],
        }}
      />
    </g>
  );
}
