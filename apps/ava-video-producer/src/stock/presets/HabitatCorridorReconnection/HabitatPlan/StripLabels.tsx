import { LowLabel } from "../../../primitives/LabelInRoom/LowLabel";
import { LandAmount } from "../LandAmount";
import type { Input } from "../HabitatCorridorReconnection.schema";
import type { HabitatType } from "../useHabitatType";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  /** Whether the strip starts at the patch on the left. */
  isAtLeft: boolean;
  type: HabitatType;
};

const NAME = { y: 208, width: 134, bottom: 280 };
const SIZE = { y: 336, width: 176 };
const LEFT = { nameX: 264, sizeX: 264 };
const RIGHT = { nameX: 564, sizeX: 522 };

/** The name of the strip over its first leg, and its size under it. */
export function StripLabels({
  input: { copy, corridor },
  isAtLeft,
  type,
}: Readonly<Props>): ReactNode {
  const { nameX, sizeX } = isAtLeft ? LEFT : RIGHT;
  return (
    <>
      <LowLabel
        {...NAME}
        x={nameX}
        text={corridor.label}
        type={type.label}
        fit={{ slotId: "corridor.label", fieldPath: ["corridor", "label"] }}
      />
      <LandAmount
        {...SIZE}
        owner="corridor"
        fieldPath={["corridor"]}
        amount={`${corridor.lengthM} × ${corridor.widthM}`}
        unit={copy.lengthUnit}
        unitField="lengthUnit"
        x={sizeX}
        type={type.amount}
      />
    </>
  );
}
