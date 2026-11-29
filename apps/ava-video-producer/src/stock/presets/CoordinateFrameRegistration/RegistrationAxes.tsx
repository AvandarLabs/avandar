import { Text } from "../../graphics-common/Text";
import { getRegistrationTextSlot } from "./getCoordinateFrameRegistrationTextSlots";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = { index: number; textSlots: readonly TextSlot[] };
/** Source circle and target diamond also key their coordinate-pair rows. */
export function RegistrationAxes({
  index,
  textSlots,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {["minimum", "maximum", "symbol"].map((name) => {
        const slot = getRegistrationTextSlot(
          textSlots,
          `axes.${index ? "target" : "source"}.${name}`,
        );
        if (slot.policy !== "single-line") {
          throw new Error(`Expected raw registration slot ${slot.slotId}`);
        }
        return (
          <Text
            key={name}
            role="data"
            x={slot.x}
            y={slot.y}
            anchor={slot.anchor}
            slotContext={slot}
          >
            {slot.text}
          </Text>
        );
      })}
    </g>
  );
}
