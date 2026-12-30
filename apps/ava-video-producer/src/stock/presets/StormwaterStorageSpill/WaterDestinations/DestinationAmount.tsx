import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { STORMWATER_PLACES } from "../stormwaterPlaces.constants";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { WaterDestination } from "../WaterBalance/waterDestinations.constants";
import type { ReactNode } from "react";

type Props = {
  destination: WaterDestination;
  x: number;
  amount: number;
  unit: string;
  amountY: number;
  amountSize: FitTextSize;
};

/** The input field that each amount comes from or is worked out from. */
const FIELDS = {
  infiltration: "infiltratedM3",
  discharge: "dischargedM3",
  detained: "incomingM3",
  overflow: "incomingM3",
} as const;

/** How much water a destination got, under its name. */
export function DestinationAmount({
  destination,
  x,
  amount,
  unit,
  amountY,
  amountSize,
}: Readonly<Props>): ReactNode {
  const { width, bottom } = STORMWATER_PLACES.rail;
  return (
    <g data-quantity={amount} {...{ [`data-${destination}`]: "quantity" }}>
      <LabelInRoom
        {...{ x, width, bottom }}
        y={amountY}
        text={`${amount} ${unit}`}
        fontSize={amountSize}
        maxLines={3}
        fit={{
          slotId: `destinations.${destination}.amount`,
          fieldPath: ["event", FIELDS[destination]],
        }}
      />
    </g>
  );
}
