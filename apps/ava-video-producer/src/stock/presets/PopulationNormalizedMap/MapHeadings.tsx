import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { ASKED_LINES } from "./getZoneRowsFromInput";
import type { Input } from "./PopulationNormalizedMap.schema";
import type { ReactNode } from "react";

/** The subject above the map and the period below it, on every frame. */
export function MapHeadings({ input }: Readonly<{ input: Input }>): ReactNode {
  const context = {
    text: input.copy.context,
    width: 880,
    maxLines: 2,
    y: 36,
    bottom: 66,
  };
  const period = {
    text: input.periodLabel,
    width: 600,
    maxLines: ASKED_LINES,
    y: 572,
    bottom: 590,
  };
  return (
    <g>
      <RoomyLabel
        {...context}
        x={40}
        type={useRoomyType({ step: "xl", rooms: [context] })}
        fit={{ slotId: "copy.context", fieldPath: ["copy", "context"] }}
      />
      <RoomyLabel
        {...period}
        x={40}
        type={useRoomyType({ step: "3xs", rooms: [period] })}
        fit={{ slotId: "periodLabel", fieldPath: ["periodLabel"] }}
      />
    </g>
  );
}
