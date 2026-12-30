import { SEED_CUES } from "./seedCues.constants";
import type { getSeedBalancesFromInput } from "./getSeedBalancesFromInput";
import type { SeedPlace, SeedTransfer } from "./getSeedTransfersFromBalances";

/** What is written on a frame, in hundredths of the unit. */
export type SeedLedger = {
  /** The amount in each place, or nothing while it is not known yet. */
  placed: Partial<Record<SeedPlace, number>>;
  /** The transfer that is under way. Its amount is in no place. */
  carried: SeedTransfer | undefined;
};

/**
 * The amounts of a frame. One leaves its place on the frame of the pick up
 * and joins the next place on the frame of the landing. In between it goes
 * with the hand, so that all amounts of a frame add up to the harvest.
 */
export function getSeedLedger({
  frame,
  balances: { harvest, reserve, loss, sown, current, remaining },
  transfers,
}: Readonly<{
  frame: number;
  balances: ReturnType<typeof getSeedBalancesFromInput>;
  transfers: readonly SeedTransfer[];
}>): SeedLedger {
  const stored =
    frame >= SEED_CUES.taken
      ? remaining
      : frame >= SEED_CUES.spoiled
        ? remaining + sown
        : reserve;
  return {
    placed: {
      used: frame < SEED_CUES.split ? harvest : current,
      ...(frame >= SEED_CUES.stored ? { stored } : {}),
      ...(frame >= SEED_CUES.discarded ? { lost: loss } : {}),
      ...(frame >= SEED_CUES.sown ? { sown } : {}),
    },
    carried: transfers.find(({ leaves, lands }) => {
      return frame >= leaves && frame < lands;
    }),
  };
}
