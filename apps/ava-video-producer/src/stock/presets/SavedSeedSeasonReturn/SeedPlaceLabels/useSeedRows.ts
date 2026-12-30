import { getAmountText } from "../SeedLabel/getAmountText";
import { useLabelRow, type LabelRow } from "../SeedLabel/useLabelRow";
import { useRisingType, type RisingType } from "../SeedLabel/useRisingType";
import type { getSeedBalancesFromInput } from "../getSeedBalancesFromInput";
import type { Input } from "../SavedSeedSeasonReturn.schema";

/** The rows under the places: the amounts, their names, and the small print. */
export type SeedRows = {
  /** The amounts, right under the places. */
  amount: LabelRow;
  /** The names, under the amounts or in their place. */
  name: LabelRow;
  /** The small print at the lower edge of the stage. */
  print: RisingType;
};

/** Where the rows stand, and how much room each has. */
export const SEED_ROWS = {
  /** The first baseline, with or without amounts. */
  y: 388,
  /** The room of an amount. */
  amount: { bottom: 424, width: 200, maxLines: 3 },
  /** The room of a name, beside its key. */
  name: { bottom: 484, width: 180, maxLines: 5 },
  /** The room of the small print, which grows upward from its baseline. */
  print: { baseline: 584, width: 880, maxLines: 2, height: 24 },
} as const;
/** From the end of an amount to the baseline of the name under it. */
const NAME_STEP = 18;

/**
 * The sizes and the places of the words under the figure. They follow from
 * every amount and name of the input, also those of later frames, so that
 * nothing moves when a new one comes.
 */
export function useSeedRows({
  input: { balanceLabels, crop, evidenceLabel, showQuantities },
  balances: { harvest, reserve, loss, sown, current, remaining },
}: Readonly<{
  input: Input;
  balances: ReturnType<typeof getSeedBalancesFromInput>;
}>): SeedRows {
  const kept = [reserve, remaining + sown, remaining];
  const amount = useLabelRow({
    step: "2xl",
    texts: [harvest, current, ...kept, loss, sown].map((hundredths) => {
      return getAmountText({ hundredths, unit: crop.unitLabel });
    }),
    y: SEED_ROWS.y,
    room: SEED_ROWS.amount,
    linesForLarger: 2,
  });
  const name = useLabelRow({
    step: "xs",
    texts: Object.values(balanceLabels),
    y: showQuantities ? amount.bottom + NAME_STEP : SEED_ROWS.y,
    room: SEED_ROWS.name,
    linesForLarger: 3,
  });
  const print = useRisingType({
    step: "xs",
    text: evidenceLabel,
    room: SEED_ROWS.print,
  });
  return { amount, name, print };
}
