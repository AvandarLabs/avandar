import { useClinicTextSize } from "../ClinicText/useClinicTextSize";
import { getTotalRoom, TOTAL_WORDS_SIZE } from "./getTotalRoom";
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
/** Every total, and whether it is a part of the one before it. */
const TOTALS = [
  { name: "people", isPart: false },
  { name: "booked", isPart: true },
  { name: "unbooked", isPart: true },
  { name: "slots", isPart: false },
  { name: "open", isPart: true },
] as const;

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
  const wordsSize = useClinicTextSize({
    usualSize: TOTAL_WORDS_SIZE,
    getRooms: (fontSize) => {
      return TOTALS.map(({ name, isPart }) => {
        const [label, y] = [copy[name], GROUPS.people];
        return getTotalRoom({ name, label, y, isPart, fontSize });
      });
    },
  });
  return (
    <g data-ledger="totals" opacity={opacity}>
      <PeopleTotals
        {...{ copy, numBooked, wordsSize, accent }}
        numPeople={people.length}
        y={GROUPS.people}
      />
      {showSlotLedger ? (
        <SlotTotals
          {...{ copy, numBooked, wordsSize }}
          numSlots={slots.length}
          y={GROUPS.slots}
        />
      ) : undefined}
    </g>
  );
}
