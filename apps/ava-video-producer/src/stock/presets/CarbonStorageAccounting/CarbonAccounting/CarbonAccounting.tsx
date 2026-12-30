import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { CARBON_PLACES } from "../carbonPlaces.constants";
import { getCarbonAmountsFromInput } from "../getCarbonAmountsFromInput";
import { CarbonNetAccounting } from "./CarbonNetAccounting";
import { OperatingEmissionRows } from "./OperatingEmissionRows";
import type { Input } from "../CarbonStorageAccounting.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

/** The account of the operations, and what they leave of the stored gas. */
export function CarbonAccounting({ input, frame }: Readonly<Props>): ReactNode {
  const { x, width } = CARBON_PLACES.account;
  const heading = {
    text: input.copy.operations,
    width,
    maxLines: 3,
    y: 112,
    bottom: 152,
  };
  return (
    <g data-emissions={getCarbonAmountsFromInput(input).emissions}>
      <RoomyLabel
        {...heading}
        x={x}
        type={useRoomyType({ step: "xs", rooms: [heading] })}
        fit={{ slotId: "copy.operations", fieldPath: ["copy", "operations"] }}
      />
      <OperatingEmissionRows {...{ input, frame }} />
      {input.showNetAccounting ? (
        <CarbonNetAccounting {...{ input, frame }} />
      ) : undefined}
    </g>
  );
}
