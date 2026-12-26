import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import type { Input } from "./PersonLedSupportCalendar.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

/** Paints the time band captions along the calendar's row axis. */
export function PlannerTimeBands({ input }: Readonly<Props>): ReactNode {
  return (
    <>
      {input.timeBands.map((band, row) => {
        return (
          <LabelSlots
            key={band.id}
            fits={[
              {
                slotId: `timeBands.${row}.label`,
                fieldPath: ["timeBands", row, "label"],
              },
            ]}
            labels={[
              [
                band.label,
                62,
                244 + (row * 228) / input.timeBands.length,
                155,
                12,
                3,
              ],
            ]}
          />
        );
      })}
    </>
  );
}
