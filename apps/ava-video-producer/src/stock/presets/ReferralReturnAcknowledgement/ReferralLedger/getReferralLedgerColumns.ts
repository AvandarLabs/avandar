import type { ReferralState } from "../getReferralLaneStateFromFrame";
import type { Input } from "../ReferralReturnAcknowledgement.schema";

/** One quantity of the ledger with the slot of its label. */
export type ReferralLedgerColumn = {
  category: keyof Input["copy"];
  /** The state it counts, for a quantity that counts one. */
  state: ReferralState | undefined;
  value: string;
  /** Every value it can show over the loop. */
  envelopeTexts: string[];
  x: number;
  width: number;
};

/** Both groups of the ledger, from the first column's edge to the last's. */
export const REFERRAL_LEDGER_GROUPS = [
  { name: "states", left: 45, right: 619 },
  { name: "fractions", left: 644, right: 949 },
] as const;

const PLACES: Array<
  Pick<ReferralLedgerColumn, "category" | "state" | "x" | "width">
> = [
  { category: "waiting", state: "waiting", x: 45, width: 136 },
  { category: "attendedOpen", state: "attendedOpen", x: 191, width: 136 },
  { category: "closed", state: "closed", x: 337, width: 136 },
  { category: "referrals", state: undefined, x: 483, width: 136 },
  { category: "attendance", state: undefined, x: 644, width: 135 },
  { category: "returned", state: undefined, x: 795, width: 154 },
];

/**
 * The ledger's quantities, counted from the states the lanes show on the same
 * frame. The three states exclude each other and add up to the referrals. The
 * two fractions overlap, so they stand in a group of their own. Read by
 * `ReferralLedger`.
 */
export function getReferralLedgerColumns(
  states: readonly ReferralState[],
): ReferralLedgerColumn[] {
  const total = states.length;
  const getCount = (state: ReferralState) => {
    return states.filter((candidate) => {
      return candidate === state;
    }).length;
  };
  const [waiting, attendedOpen, closed] = [
    getCount("waiting"),
    getCount("attendedOpen"),
    getCount("closed"),
  ];
  const counts = Array.from({ length: total + 1 }, (_, count) => {
    return String(count);
  });
  const fractions = counts.map((count) => {
    return `${count} / ${total}`;
  });
  const values = {
    waiting: [counts[waiting], counts],
    attendedOpen: [counts[attendedOpen], counts],
    closed: [counts[closed], counts],
    referrals: [counts[total], [counts[total]]],
    attendance: [fractions[attendedOpen + closed], fractions],
    returned: [fractions[closed], fractions],
  } satisfies Record<keyof Input["copy"], [string, string[]]>;
  return PLACES.map((place) => {
    const [value, envelopeTexts] = values[place.category];
    return { ...place, value, envelopeTexts };
  });
}
