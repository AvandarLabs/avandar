import { SEED_CUES } from "./seedCues.constants";
import { SEED_PLACES } from "./seedPlaces.constants";
import type { getSeedBalancesFromInput } from "./getSeedBalancesFromInput";

/** The places that seed can lie in. */
export type SeedPlace = "used" | "stored" | "lost" | "sown";

/** One part of the harvest on its way from one place to the next. */
export type SeedTransfer = {
  /** The place it lands in. */
  place: Exclude<SeedPlace, "used">;
  /** What the hand does with it. */
  action: "reservation" | "loss" | "sowing";
  /** In hundredths of the unit. */
  amount: number;
  /** The frames of the pick up and of the landing. */
  leaves: number;
  lands: number;
  /** The left end of the seed at both. */
  fromX: number;
  toX: number;
  width: number;
};

const { mat, jar, bed, tray } = SEED_PLACES;
/** When each part is carried, and where to. */
const SCHEDULE = [
  {
    place: "stored",
    action: "reservation",
    leaves: SEED_CUES.split,
    lands: SEED_CUES.stored,
    toX: jar.x,
  },
  {
    place: "lost",
    action: "loss",
    leaves: SEED_CUES.spoiled,
    lands: SEED_CUES.discarded,
    toX: tray.x,
  },
  {
    place: "sown",
    action: "sowing",
    leaves: SEED_CUES.taken,
    lands: SEED_CUES.sown,
    toX: bed.x,
  },
] as const;

/**
 * Every transfer that an input calls for, in the order they happen. The seed,
 * the hand, the lid and the numbers all read this one list, so that they
 * cannot disagree. An amount of zero has no transfer.
 */
export function getSeedTransfersFromBalances({
  reserve,
  loss,
  sown,
  current,
  remaining,
  scale,
}: Readonly<ReturnType<typeof getSeedBalancesFromInput>>): SeedTransfer[] {
  const amounts = { stored: reserve, lost: loss, sown };
  const starts = {
    stored: mat.x + current * scale,
    lost: jar.x + (remaining + sown) * scale,
    sown: jar.x + remaining * scale,
  };
  return SCHEDULE.filter(({ place }) => {
    return amounts[place] > 0;
  }).map((transfer) => {
    const amount = amounts[transfer.place];
    const fromX = starts[transfer.place];
    return { ...transfer, amount, fromX, width: amount * scale };
  });
}
