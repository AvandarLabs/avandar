import { SlotBox } from "../ClinicRoster/SlotBox";
import { LedgerGroup } from "./LedgerGroup";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../MobileClinicRelocation.schema";
import type { ReactNode } from "react";

type Props = {
  copy: Input["copy"];
  numSlots: number;
  numBooked: number;
  /** The first baseline. */
  y: number;
  /** The size of the words of all totals. */
  wordsSize: FitTextSize;
};

/** Smaller than in the roster, to stand between two lines of the ledger. */
const SLOT_SIZE = 14;

/** How many of all slots are taken, and how many are still open. */
export function SlotTotals({
  copy,
  numSlots,
  numBooked,
  y,
  wordsSize,
}: Readonly<Props>): ReactNode {
  return (
    <LedgerGroup
      counts="slots"
      {...{ y, wordsSize }}
      total={{
        name: "slots",
        label: copy.slots,
        value: `${numBooked} / ${numSlots}`,
      }}
      parts={[
        {
          name: "open",
          label: copy.open,
          value: String(numSlots - numBooked),
          renderMark: (place) => {
            return <SlotBox {...place} size={SLOT_SIZE} />;
          },
        },
      ]}
    />
  );
}
