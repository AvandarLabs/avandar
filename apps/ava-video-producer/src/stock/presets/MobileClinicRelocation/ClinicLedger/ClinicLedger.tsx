import { PeopleTotals } from "./PeopleTotals";
import { SlotTotals } from "./SlotTotals";
import type { Input } from "../MobileClinicRelocation.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  numBooked: number;
  /** 0 until the totals are due. */
  opacity: number;
  accent: string;
};

/** The baseline of all people, and of all slots under them. */
const GROUPS = { people: 370, slots: 511 };

/**
 * The totals under the map. People and slots are counted apart, because
 * either may run out first.
 */
export function ClinicLedger({
  input: { copy, people, slots, showSlotLedger },
  numBooked,
  opacity,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g data-ledger="totals" opacity={opacity}>
      <PeopleTotals
        {...{ copy, numBooked, accent }}
        numPeople={people.length}
        y={GROUPS.people}
      />
      {showSlotLedger ? (
        <SlotTotals
          {...{ copy, numBooked }}
          numSlots={slots.length}
          y={GROUPS.slots}
        />
      ) : undefined}
    </g>
  );
}
