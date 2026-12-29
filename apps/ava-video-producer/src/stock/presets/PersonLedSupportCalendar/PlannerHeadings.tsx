import { getHeadingRooms } from "./getHeadingRooms";
import { PlannerLabel } from "./PlannerLabel";
import type { Input } from "./PersonLedSupportCalendar.schema";
import type { ReactNode } from "react";

/** The days over the lane, and the bands beside their cells. */
export function PlannerHeadings({
  input,
}: Readonly<{ input: Input }>): ReactNode {
  const rooms = getHeadingRooms(input);
  return (
    <g>
      {(["days", "timeBands"] as const).flatMap((field) => {
        return input[field].map(({ id }, index) => {
          return (
            <PlannerLabel
              key={JSON.stringify([field, id])}
              {...rooms[field][index]}
              step="3xs"
              group={rooms[field]}
              card="surface"
              fit={{
                slotId: `${field}.${index}.label`,
                fieldPath: [field, index, "label"],
              }}
            />
          );
        });
      })}
    </g>
  );
}
