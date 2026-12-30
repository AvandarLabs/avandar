import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { DestinationAmount } from "./DestinationAmount";
import { WaterDestinationKey } from "./WaterDestinationKey";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { ComponentProps, ReactNode } from "react";

type Props = ComponentProps<typeof DestinationAmount> & {
  name: string;
  /** The room of the name, the same in every column. */
  nameRoom: {
    width: number;
    y: number;
    bottom: number;
    fontSize: FitTextSize;
    maxLines: number;
  };
  isKnown: boolean;
  color: string;
  quietColor: string;
};

/** From the text to the middle of the key before it. */
const KEY_OFFSET = { x: 15, y: 4 };
/** The key, the name and, once it is known, the amount of a destination. */
export function DestinationCaption({
  name,
  nameRoom,
  isKnown,
  color,
  quietColor,
  ...amount
}: Readonly<Props>): ReactNode {
  const { destination, x } = amount;
  return (
    <g data-destination={destination}>
      <WaterDestinationKey
        location="caption"
        x={x - KEY_OFFSET.x}
        y={nameRoom.y - KEY_OFFSET.y}
        {...{ destination, color, quietColor }}
      />
      <LabelInRoom
        {...nameRoom}
        x={x}
        text={name}
        fit={{
          slotId: `copy.${destination}`,
          fieldPath: ["copy", destination],
        }}
      />
      {isKnown ? <DestinationAmount {...amount} /> : undefined}
    </g>
  );
}
