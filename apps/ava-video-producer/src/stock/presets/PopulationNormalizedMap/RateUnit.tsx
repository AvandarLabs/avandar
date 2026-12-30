import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { getUnitLineFromInput } from "./getUnitLineFromInput";
import type { Input } from "./PopulationNormalizedMap.schema";
import type { ReactNode } from "react";

/** What rates are given for, right under the range of their scale. */
export function RateUnit({ input }: Readonly<{ input: Input }>): ReactNode {
  const room = {
    text: getUnitLineFromInput(input),
    width: 620,
    maxLines: 3,
    y: 127,
    bottom: 151,
  };
  return (
    <RoomyLabel
      {...room}
      x={300}
      type={useRoomyType({ step: "3xs", rooms: [room] })}
      fit={{ slotId: "legend.unit", fieldPath: ["copy", "per"] }}
    />
  );
}
