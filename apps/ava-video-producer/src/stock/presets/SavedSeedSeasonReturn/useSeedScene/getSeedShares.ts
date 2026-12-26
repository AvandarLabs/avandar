import { SEED_CUES } from "../seedCues.constants";
import { SEED_PLACES } from "../seedPlaces.constants";
import { getCarryPoint, type Point } from "./getCarryPoint";
import type { getSeedBalancesFromInput } from "../getSeedBalancesFromInput";
import type { SeedPlace, SeedTransfer } from "../getSeedTransfersFromBalances";
import type { GetProgress } from "./useSeedScene";

/** A part of the harvest as it is drawn: its upper left corner and width. */
export type SeedShare = Point & { place: SeedPlace; width: number };

const { band, bed, jar, mat, tray, carryTop } = SEED_PLACES;
/** The seed is over a wall before it turns, and past it when it sinks. */
const TURN = 20;

/** The upper left corner of the seed of a transfer, before, on or after it. */
export function getTransferPoint({
  transfer: { fromX, toX, leaves, lands },
  getProgress,
}: Readonly<{ transfer: SeedTransfer; getProgress: GetProgress }>): Point {
  return getCarryPoint({
    from: { x: fromX, y: band.y },
    to: { x: toX, y: band.y },
    top: carryTop,
    largestTurn: TURN,
    progress: getProgress({ from: leaves, to: lands }),
  });
}

/**
 * The drawn parts of the harvest. It is one part until the kept seed is picked
 * up, and what is lost or sown stays part of the kept seed until its own pick
 * up. The widths always add up to that of the whole harvest.
 */
export function getSeedShares({
  frame,
  balances: { harvest, reserve, loss, sown, current, scale },
  transfers,
  getProgress,
}: Readonly<{
  frame: number;
  balances: ReturnType<typeof getSeedBalancesFromInput>;
  transfers: readonly SeedTransfer[];
  getProgress: GetProgress;
}>): SeedShare[] {
  const isSplit = frame >= SEED_CUES.split;
  const lost = frame >= SEED_CUES.spoiled ? loss : 0;
  const taken = frame >= SEED_CUES.taken ? sown : 0;
  const kept = [
    { place: "stored" as const, amount: reserve - lost - taken, from: "split" },
    { place: "lost" as const, amount: loss, from: "spoiled" },
    { place: "sown" as const, amount: sown, from: "taken" },
  ] as const;
  const restX = { stored: jar.x, lost: tray.x, sown: bed.x };
  return [
    {
      place: "used",
      x: mat.x,
      y: band.y,
      width: (isSplit ? current : harvest) * scale,
    },
    ...kept
      .filter(({ from }) => {
        return frame >= SEED_CUES[from];
      })
      .map(({ place, amount }) => {
        const transfer = transfers.find((candidate) => {
          return candidate.place === place;
        });
        const point = transfer
          ? getTransferPoint({ transfer, getProgress })
          : { x: restX[place], y: band.y };
        return { ...point, place, width: amount * scale };
      }),
  ];
}
